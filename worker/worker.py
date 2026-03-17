import os
import time

import docker
import pika
import psycopg2

# --- CONFIGURATION ---
DB_HOST = "localhost"
DB_NAME = "runbox_db"
DB_USER = "postgres"
DB_PASS = "password"

RABBIT_HOST = "localhost"
QUEUE_NAME = "job_queue"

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


# --- DATABASE HELPERS ---

def get_job_details(job_id):
    """Fetches the script and RAM requirement from the database."""
    try:
        conn = psycopg2.connect(
            host=DB_HOST,
            database=DB_NAME,
            user=DB_USER,
            password=DB_PASS,
        )
        cur = conn.cursor()
        # Fetching script and ram_required
        cur.execute("SELECT script, ram_required FROM job WHERE id = %s", (job_id,))
        result = cur.fetchone()
        conn.close()
        return result
    except Exception as e:
        print(f" [!] DB Connection Error: {e}")
        return None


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


# --- MAIN WORKER LOGIC ---

def process_job(ch, method, properties, body):
    global current_ram_usage

    job_id = body.decode()
    print(f"\n [x] Received Job ID: {job_id}")

    data = get_job_details(job_id)
    if not data:
        print(" [!] Job not found in DB. Removing from queue.")
        ch.basic_ack(delivery_tag=method.delivery_tag)
        return

    script, ram_limit_mb = data
    
    # Default to 512MB if not provided, else convert to MB (assumes ram_required is in MB in DB, or bytes)
    # The frontend currently sends it in bytes (e.g. 2048 * 1024), let's ensure it's translated correctly.
    # If the value is huge (bytes), convert to MB.
    if not ram_limit_mb:
        ram_limit_mb = 512
    elif ram_limit_mb > 100000: # It's in bytes
        ram_limit_mb = int(ram_limit_mb / 1024 / 1024)

    # Simple Resource Management
    while (current_ram_usage + ram_limit_mb) > TOTAL_SYSTEM_RAM_MB:
        print(
            f"     [WAIT] System Full ({current_ram_usage}/{TOTAL_SYSTEM_RAM_MB}MB). Waiting for space..."
        )
        time.sleep(3)

    current_ram_usage += ram_limit_mb
    print(f"     [ALLOCATE] Reserved {ram_limit_mb}MB. Total Used: {current_ram_usage}MB")

    # 1. State Change: Update to RUNNING immediately
    update_job_status(job_id, "RUNNING", "> Worker node assigned. Spinning up Docker sandbox...\n> Executing script...\n")

    logs = ""
    status = "COMPLETED"
    
    # Prepend dynamic dependency installer to the user's script
    # It instills an algorithm trading environment before executing the logic.
    sandbox_payload = f"""
import subprocess
import sys
import time

print('     [SANDBOX] Auto-installing required packages (pandas, numpy, yfinance)...')
start_pip = time.time()
subprocess.check_call([sys.executable, '-m', 'pip', 'install', '-q', 'pandas', 'numpy', 'yfinance'])
print(f'     [SANDBOX] Dependencies ready in {{time.time() - start_pip:.1f}}s.')
print('── Output ──────────────────────────')

# --- USER ALGORITHM ---
{script}
"""

    try:
        print("     [DOCKER] Starting Container...")
        
        # 2. Docker Sandbox Execution
        # We use Python 3.9-slim. We wait for it to finish and grab the logs.
        # remove=True ensures it is automatically destroyed after execution.
        
        start_time = time.time()
        
        container_output = client.containers.run(
            image="python:3.9-slim",
            command=["python", "-c", sandbox_payload],
            mem_limit=f"{ram_limit_mb}m",
            remove=True, # Auto-destroy the container, leaving no trace
            network_disabled=False,
            stderr=True, # Capture both stdout and stderr
            stdout=True
        )
        
        execution_time = time.time() - start_time
        
        # Output is returned as bytes, decode to string
        logs = container_output.decode("utf-8")
        logs += f"\n\n✓ Execution completed successfully in {execution_time:.2f}s"

    except docker.errors.ContainerError as e:
        # The container exited with a non-zero exit code (e.g., syntax error, exception)
        logs = f"Execution failed with Exit Code: {e.exit_status}\n\n--- Error Trace ---\n"
        logs += e.stderr.decode("utf-8") if isinstance(e.stderr, bytes) else str(e.stderr)
        status = "FAILED"
        print(f"     [ERROR] Container Error: Exit {e.exit_status}")
        
    except Exception as e:
        # Catch-all for other errors (e.g., Docker daemon offline, memory limit hit OOMKill)
        logs = f"[SYSTEM ERROR] Sandbox execution failed: {str(e)}"
        status = "FAILED"
        print(f"     [ERROR] {e}")

    finally:
        # 3. State Resolution: Update DB with final state and logs
        update_job_status(job_id, status, logs)

        # Release RAM resource
        current_ram_usage -= ram_limit_mb
        print(f"     [FREE] Released resources. Total Used: {current_ram_usage}MB")

        # 4. ACK the message so RabbitMQ removes it from the queue
        ch.basic_ack(delivery_tag=method.delivery_tag)
        print("     [ACK] Job removed from queue.")


# --- STARTUP LOOP ---

def start():
    print("==================================================")
    print(" [*] RunBox Execution Engine (Worker Node) Starting")
    print(f" [*] System RAM Limit: {TOTAL_SYSTEM_RAM_MB} MB")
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
