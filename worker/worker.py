import os
import json
import time
import base64
import zipfile
import shutil

import docker
import pika
import psycopg2

from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.hazmat.backends import default_backend
from cryptography.hazmat.primitives import padding

# --- CONFIGURATION (Environment Variables for Docker) ---
DB_HOST = os.environ.get("DB_HOST", "localhost")
DB_NAME = os.environ.get("DB_NAME", "runbox_db")
DB_USER = os.environ.get("DB_USER", "postgres")
DB_PASS = os.environ.get("DB_PASSWORD", "password")

RABBIT_HOST = os.environ.get("RABBITMQ_HOST", "localhost")
QUEUE_NAME = "job_queue"

# Load Vault Secret statically (In production, use secure ENV injection or HashiCorp Vault)
VAULT_SECRET = os.environ.get("VAULT_SECRET", "SuperSecretKeyForVaultAes2561234")

# Artifacts base directory (relative to worker/)
ARTIFACTS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "artifacts")
os.makedirs(ARTIFACTS_DIR, exist_ok=True)

# --- RESOURCE LIMITS ---
TOTAL_SYSTEM_RAM_MB = 6000
current_ram_usage = 0

# Connect to Docker Engine
try:
    client = docker.from_env()
    print(" [*] Docker Client Connected!")
except Exception as e:
    print(f" [!] Error connecting to Docker: {e}")
    print("     Make sure Docker Desktop is running!")
    raise SystemExit(1)


# --- SECURITY HELPERS ---

def decrypt_secret(encrypted_base64):
    """Decrypts an AES-256 encrypted base64 string using the Vault secret key."""
    try:
        key_bytes = VAULT_SECRET.encode('utf-8')
        encrypted_bytes = base64.b64decode(encrypted_base64)
        
        # Java's Cipher.getInstance("AES") defaults to AES/ECB/PKCS5Padding
        cipher = Cipher(algorithms.AES(key_bytes), modes.ECB(), backend=default_backend())
        decryptor = cipher.decryptor()
        
        # Decrypt the ciphertext
        padded_text = decryptor.update(encrypted_bytes) + decryptor.finalize()
        
        # Unpad the PKCS7 (PKCS5 is a subset) padding
        unpadder = padding.PKCS7(algorithms.AES.block_size).unpadder()
        plain_text = unpadder.update(padded_text) + unpadder.finalize()
        
        return plain_text.decode('utf-8')
    except Exception as e:
        print(f" [!] Decryption error: {e}")
        return ""


# --- DATABASE HELPERS ---

def get_job_details(job_id):
    """Fetches the script, RAM requirement, and user linking from the database."""
    try:
        conn = psycopg2.connect(
            host=DB_HOST,
            database=DB_NAME,
            user=DB_USER,
            password=DB_PASS,
        )
        cur = conn.cursor()
        # Fetching script, ram_required and user_email for Secrets binding
        cur.execute("SELECT script, ram_required, user_email FROM job WHERE id = %s", (job_id,))
        result = cur.fetchone()
        conn.close()
        return result
    except Exception as e:
        print(f" [!] DB Connection Error: {e}")
        return None

def get_user_secrets(user_email):
    """Fetches and decrypts all vault secrets associated with the user."""
    try:
        conn = psycopg2.connect(
            host=DB_HOST,
            database=DB_NAME,
            user=DB_USER,
            password=DB_PASS,
        )
        cur = conn.cursor()
        cur.execute("SELECT key_name, encrypted_value FROM vault_secret WHERE user_email = %s", (user_email,))
        results = cur.fetchall()
        conn.close()
        
        secrets_env = {}
        for key_name, encrypted_val in results:
            decrypted_val = decrypt_secret(encrypted_val)
            if decrypted_val:
                secrets_env[key_name] = decrypted_val
                
        return secrets_env
    except Exception as e:
        print(f" [!] DB Secret Fetch Error: {e}")
        return {}

def update_job_status(job_id, status, output_logs=""):
    """Updates the job status and saves the output logs to Postgres."""
    try:
        conn = psycopg2.connect(
            host=DB_HOST,
            database=DB_NAME,
            user=DB_USER,
            password=DB_PASS,
        )
        cur = conn.cursor()
        
        # If it's a terminal state, set finished_at
        if status in ["COMPLETED", "FAILED"]:
            cur.execute(
                "UPDATE job SET status = %s, output = %s, finished_at = CURRENT_TIMESTAMP WHERE id = %s",
                (status, output_logs, job_id),
            )
            print(f"     [DB] Job {job_id} Updated: {status}")
        else:
            cur.execute(
                "UPDATE job SET status = %s, output = %s WHERE id = %s",
                (status, output_logs, job_id),
            )
            
        conn.commit()
        conn.close()
    except Exception as e:
        print(f" [!] DB Save Error: {e}")

def update_artifact_url(job_id, artifact_path):
    """Stores the artifact zip path in the job table."""
    try:
        conn = psycopg2.connect(
            host=DB_HOST,
            database=DB_NAME,
            user=DB_USER,
            password=DB_PASS,
        )
        cur = conn.cursor()
        cur.execute(
            "UPDATE job SET artifact_url = %s WHERE id = %s",
            (artifact_path, job_id),
        )
        conn.commit()
        conn.close()
        print(f"     [ARTIFACT] Saved artifact path for Job {job_id}")
    except Exception as e:
        print(f" [!] DB Artifact Save Error: {e}")


# --- ARTIFACT HELPERS ---

def zip_artifacts(job_id, output_dir):
    """Zips all files in the output directory and returns the zip path, or None if empty."""
    # List all files in the output directory
    files = []
    for root, dirs, filenames in os.walk(output_dir):
        for fname in filenames:
            files.append(os.path.join(root, fname))
    
    if not files:
        print(f"     [ARTIFACT] No output files found for Job {job_id}")
        return None
    
    zip_path = os.path.join(ARTIFACTS_DIR, f"job_{job_id}_artifacts.zip")
    
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        for fpath in files:
            # Store with relative name inside zip
            arcname = os.path.relpath(fpath, output_dir)
            zf.write(fpath, arcname)
    
    print(f"     [ARTIFACT] Zipped {len(files)} file(s) → {zip_path}")
    return zip_path


# --- MAIN WORKER LOGIC ---

def process_job(ch, method, properties, body):
    global current_ram_usage

    # ── Parse RabbitMQ Message (JSON DTO or plain ID) ──
    raw_body = body.decode()
    mem_limit_str = None
    dataset_name = None
    try:
        msg = json.loads(raw_body)
        job_id = msg.get('jobId', raw_body)
        mem_limit_str = msg.get('memLimit')  # e.g. "2g"
        dataset_name = msg.get('datasetName')  # e.g. "apple_historical.csv"
        print(f"\n [x] Received Job ID: {job_id} (memLimit={mem_limit_str}, dataset={dataset_name})")
    except (json.JSONDecodeError, TypeError):
        # Backward compatibility: plain job ID string
        job_id = raw_body
        print(f"\n [x] Received Job ID: {job_id} (legacy plain format)")

    data = get_job_details(job_id)
    if not data:
        print(" [!] Job not found in DB. Removing from queue.")
        ch.basic_ack(delivery_tag=method.delivery_tag)
        return

    script, ram_limit_mb, user_email = data
    
    # 1. Fetch User Secrets (The Vault Pipeline)
    print(f"     [VAULT] Querying encrypted secrets for {user_email}...")
    user_secrets_dict = get_user_secrets(user_email)
    print(f"     [VAULT] Successfully decrypted and injected {len(user_secrets_dict)} secrets.")
    
    # ── Memory Limit Resolution ──
    # Priority: RabbitMQ message memLimit > DB ramRequired > default 512m
    if mem_limit_str:
        # mem_limit_str comes from Java (e.g. "2g"), pass directly to Docker
        docker_mem_limit = mem_limit_str
        # Also compute MB value for the resource manager
        if mem_limit_str.endswith('g'):
            ram_limit_mb = int(mem_limit_str[:-1]) * 1024
        elif mem_limit_str.endswith('m'):
            ram_limit_mb = int(mem_limit_str[:-1])
        else:
            ram_limit_mb = 512
        print(f"     [RAM] Using message memLimit: {docker_mem_limit} ({ram_limit_mb} MB)")
    else:
        # Fallback to DB value
        if not ram_limit_mb:
            ram_limit_mb = 512
        elif ram_limit_mb > 100000:  # It's in bytes
            ram_limit_mb = int(ram_limit_mb / 1024 / 1024)
        docker_mem_limit = f"{ram_limit_mb}m"
        print(f"     [RAM] Using DB memLimit: {docker_mem_limit}")

    # Simple Resource Management
    while (current_ram_usage + ram_limit_mb) > TOTAL_SYSTEM_RAM_MB:
        print(
            f"     [WAIT] System Full ({current_ram_usage}/{TOTAL_SYSTEM_RAM_MB}MB). Waiting for space..."
        )
        time.sleep(3)

    current_ram_usage += ram_limit_mb
    print(f"     [ALLOCATE] Reserved {ram_limit_mb}MB. Total Used: {current_ram_usage}MB")

    # --- Artifact Pipeline: Create a unique output directory for this job ---
    job_output_dir = os.path.join(ARTIFACTS_DIR, f"job_{job_id}")
    os.makedirs(job_output_dir, exist_ok=True)
    
    # Convert to absolute path for Docker bind mount
    job_output_dir_abs = os.path.abspath(job_output_dir)

    # --- Custom Data Pipeline Mount ---
    # job-service saves datasets to job-service/storage/datasets/{user_email}
    datasets_base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "job-service", "storage", "datasets"))
    user_dataset_dir = os.path.join(datasets_base_dir, user_email)
    
    # ── DooD (Docker-out-of-Docker) Volume Resolution ──
    # If worker is running in a container, the Docker Daemon expects HOST paths, not container paths.
    HOST_STORAGE_PATH = os.environ.get("HOST_STORAGE_PATH")
    if HOST_STORAGE_PATH:
        host_output_dir_abs = os.path.join(HOST_STORAGE_PATH, "artifacts", f"job_{job_id}")
        host_user_dataset_dir = os.path.join(HOST_STORAGE_PATH, "datasets", user_email)
    else:
        host_output_dir_abs = job_output_dir_abs
        host_user_dataset_dir = user_dataset_dir

    volumes_config = {
        host_output_dir_abs: {
            'bind': '/app/output',
            'mode': 'rw'
        }
    }
    
    # If the user has uploaded datasets, bind mount their specific folder as read-only
    if os.path.isdir(user_dataset_dir):
        print(f"     [DATA] Mounting custom dataset volume for {user_email} → /app/data (ro)")
        volumes_config[host_user_dataset_dir] = {
            'bind': '/app/data',
            'mode': 'ro'
        }
        user_secrets_dict["CUSTOM_DATA_DIR"] = "/app/data" # Expose env var

    # Inject TARGET_CSV if a dataset was selected in the Studio
    if dataset_name:
        user_secrets_dict["TARGET_CSV"] = f"/app/data/{dataset_name}"
        print(f"     [DATA] TARGET_CSV set to /app/data/{dataset_name}")

    # Cache volume for blazing-fast container spins
    volumes_config['runbox-pip-cache'] = {
        'bind': '/root/.cache/pip',
        'mode': 'rw'
    }

    # 1. State Change: Update to RUNNING immediately
    update_job_status(job_id, "RUNNING", "> Worker node assigned. Spinning up Docker sandbox...\n> Executing script...\n")

    logs = ""
    status = "COMPLETED"
    
    # Prepend dynamic dependency installer to the user's script
    # The script can save files to /app/output/ and they will be captured
    sandbox_payload = f"""
import subprocess
import sys
import time
import os
import json

# Create the output directory inside the container
os.makedirs('/app/output', exist_ok=True)

print('     [SANDBOX] Auto-installing required packages (pandas, numpy, yfinance, backtrader)...')
start_pip = time.time()
subprocess.check_call([sys.executable, '-m', 'pip', 'install', '--default-timeout=100', '-q', 'pandas', 'numpy', 'yfinance', 'backtrader'])
print(f'     [SANDBOX] Dependencies ready in {{time.time() - start_pip:.1f}}s.')
print('── Output ──────────────────────────')

# ═══════════════════════════════════════════════════════════
# RUNBOX ANALYTICS ENGINE — Monkey-patch bt.Cerebro.run()
# Automatically injects analyzers and saves result.json
# ═══════════════════════════════════════════════════════════
try:
    import backtrader as bt
    import datetime as _dt

    _original_cerebro_run = bt.Cerebro.run

    def _patched_cerebro_run(self, *args, **kwargs):
        # ── Inject Analyzers ──
        self.addanalyzer(bt.analyzers.SharpeRatio, _name='_rb_sharpe', riskfreerate=0.0)
        self.addanalyzer(bt.analyzers.DrawDown, _name='_rb_drawdown')
        self.addanalyzer(bt.analyzers.TradeAnalyzer, _name='_rb_trades')
        print('[RunBox Analytics] Injected SharpeRatio, DrawDown, TradeAnalyzer')

        # ── Run the strategy ──
        results = _original_cerebro_run(self, *args, **kwargs)

        # ── Post-Run Extraction ──
        try:
            strat = results[0] if results else None
            ohlc_data = []
            trades = []
            metrics = {{}}

            # 1) Extract OHLC from the first data feed
            if self.datas and len(self.datas) > 0:
                data_feed = self.datas[0]
                buf_len = data_feed.buflen()
                if buf_len > 0:
                    for i in range(buf_len):
                        ago = -(buf_len - 1 - i)
                        try:
                            dt_val = data_feed.datetime.date(ago)
                            ohlc_data.append({{
                                'time': dt_val.strftime('%Y-%m-%d'),
                                'open': round(float(data_feed.open[ago]), 4),
                                'high': round(float(data_feed.high[ago]), 4),
                                'low': round(float(data_feed.low[ago]), 4),
                                'close': round(float(data_feed.close[ago]), 4),
                            }})
                        except Exception:
                            continue

            # 2) Extract Trade markers from filled orders
            if strat is not None and hasattr(strat, '_orders'):
                for order in strat._orders:
                    try:
                        if order.status == order.Completed:
                            exec_dt = bt.num2date(order.executed.dt)
                            trades.append({{
                                'time': exec_dt.strftime('%Y-%m-%d'),
                                'price': round(float(order.executed.price), 4),
                                'size': float(order.executed.size),
                                'direction': 'Buy' if order.isbuy() else 'Sell',
                            }})
                    except Exception:
                        continue

            # 3) Extract Analyzer Metrics
            if strat is not None:
                try:
                    sharpe_analysis = strat.analyzers._rb_sharpe.get_analysis()
                    sharpe_val = sharpe_analysis.get('sharperatio', None)
                except Exception:
                    sharpe_val = None

                try:
                    dd_analysis = strat.analyzers._rb_drawdown.get_analysis()
                    max_dd = dd_analysis.get('max', {{}})
                    max_dd_pct = max_dd.get('drawdown', 0.0)
                except Exception:
                    max_dd_pct = 0.0

                try:
                    trade_analysis = strat.analyzers._rb_trades.get_analysis()
                    total_closed = trade_analysis.get('total', {{}}).get('closed', 0)
                    won = trade_analysis.get('won', {{}}).get('total', 0)
                    lost = trade_analysis.get('lost', {{}}).get('total', 0)
                    win_rate = round((won / total_closed) * 100, 1) if total_closed > 0 else 0.0
                except Exception:
                    total_closed = 0
                    won = 0
                    lost = 0
                    win_rate = 0.0

                metrics = {{
                    'sharpe_ratio': round(sharpe_val, 4) if sharpe_val is not None else None,
                    'max_drawdown_pct': round(float(max_dd_pct), 2),
                    'win_rate_pct': win_rate,
                    'total_trades': total_closed,
                    'won_trades': won,
                    'lost_trades': lost,
                    'final_value': round(self.broker.getvalue(), 2),
                    'starting_value': round(self.broker.startingcash, 2),
                }}

            result_payload = {{
                'ohlc': ohlc_data,
                'trades': trades,
                'metrics': metrics,
            }}

            result_path = '/app/output/result.json'
            with open(result_path, 'w') as f:
                json.dump(result_payload, f, indent=2)

            print(f'[RunBox Analytics] Saved result.json ({{len(ohlc_data)}} candles, {{len(trades)}} trades)')
            if metrics:
                print(f'[RunBox Analytics] Sharpe: {{metrics.get("sharpe_ratio")}}, MaxDD: {{metrics.get("max_drawdown_pct")}}%, WinRate: {{metrics.get("win_rate_pct")}}%')

        except Exception as _ex:
            print(f'[RunBox Analytics] Warning: Could not extract analytics — {{_ex}}')
            # Still try to save a minimal result.json
            try:
                with open('/app/output/result.json', 'w') as f:
                    json.dump({{'ohlc': [], 'trades': [], 'metrics': {{'final_value': round(self.broker.getvalue(), 2), 'starting_value': round(self.broker.startingcash, 2)}}}}, f)
                print('[RunBox Analytics] Saved minimal result.json (metrics only)')
            except Exception:
                pass

        return results

    bt.Cerebro.run = _patched_cerebro_run
    print('[RunBox Analytics] Engine armed. Analyzers will auto-inject on cerebro.run().')

except ImportError:
    pass  # Not a Backtrader script — skip analytics injection

# --- USER ALGORITHM ---
{script}
"""

    try:
        print("     [DOCKER] Starting Container...")
        print(f"     [DOCKER] Output volume: {job_output_dir_abs} → /app/output")
        
        # 2. Docker Sandbox Execution with Volume Mount
        start_time = time.time()
        
        container_output = client.containers.run(
            image="python:3.9-slim",
            command=["python", "-c", sandbox_payload],
            mem_limit=docker_mem_limit,
            remove=True,
            network_disabled=False,
            stderr=True,
            stdout=True,
            environment=user_secrets_dict,
            volumes=volumes_config,
            working_dir="/app"
        )
        
        execution_time = time.time() - start_time
        
        # Output is returned as bytes, decode to string
        logs = container_output.decode("utf-8")
        logs += f"\n\n✓ Execution completed successfully in {execution_time:.2f}s"

    except docker.errors.ContainerError as e:
        logs = f"Execution failed with Exit Code: {e.exit_status}\n\n--- Error Trace ---\n"
        logs += e.stderr.decode("utf-8") if isinstance(e.stderr, bytes) else str(e.stderr)
        status = "FAILED"
        print(f"     [ERROR] Container Error: Exit {e.exit_status}")
        
    except Exception as e:
        logs = f"[SYSTEM ERROR] Sandbox execution failed: {str(e)}"
        status = "FAILED"
        print(f"     [ERROR] {e}")

    finally:
        # 3. Artifact Pipeline: Zip any output files and update DB
        zip_path = zip_artifacts(job_id, job_output_dir)
        if zip_path:
            update_artifact_url(job_id, zip_path)
            artifact_count = len(os.listdir(job_output_dir))
            logs += f"\n\n📦 {artifact_count} artifact(s) saved. Download from Command Center."
        
        # Clean up the raw output directory (we have the zip now)
        try:
            shutil.rmtree(job_output_dir, ignore_errors=True)
        except Exception:
            pass

        # 4. State Resolution: Update DB with final state and logs
        update_job_status(job_id, status, logs)

        # Release RAM resource
        current_ram_usage -= ram_limit_mb
        print(f"     [FREE] Released resources. Total Used: {current_ram_usage}MB")

        # 5. ACK the message so RabbitMQ removes it from the queue
        ch.basic_ack(delivery_tag=method.delivery_tag)
        print("     [ACK] Job removed from queue.")


# --- STARTUP LOOP ---

def start():
    print("==================================================")
    print(" [*] RunBox Execution Engine (Worker Node) Starting")
    print(f" [*] System RAM Limit: {TOTAL_SYSTEM_RAM_MB} MB")
    print(f" [*] Artifacts Dir: {ARTIFACTS_DIR}")
    print("==================================================")

    while True:
        try:
            # Connect to RabbitMQ
            connection = pika.BlockingConnection(
                pika.ConnectionParameters(host=RABBIT_HOST)
            )
            channel = connection.channel()
            
            # Ensure the queue exists
            channel.queue_declare(queue=QUEUE_NAME, durable=True)

            # Prefetch 1 message at a time (don't overwhelm the worker)
            channel.basic_qos(prefetch_count=1)
            
            # Listen to the queue
            channel.basic_consume(queue=QUEUE_NAME, on_message_callback=process_job)

            print(" [*] Connected to Queue. Waiting for jobs...")
            channel.start_consuming()
            
        except pika.exceptions.AMQPConnectionError:
            print(" [!] Waiting for RabbitMQ to be ready... (retrying in 5s)")
            time.sleep(5)
        except KeyboardInterrupt:
            print("\n [*] Worker shutting down.")
            break
        except Exception as e:
            print(f" [!] Unexpected error: {e}")
            time.sleep(5)

if __name__ == "__main__":
    start()
