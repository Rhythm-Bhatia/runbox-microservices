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
        cur.execute("SELECT script, ram_required FROM job WHERE id = %s", (job_id,))
        result = cur.fetchone()
        conn.close()
        return result
    except Exception as e:
        print(f" [!] DB Connection Error: {e}")
        return None


def update_job_status(job_id, status, output_logs):
    """Updates the job status and saves the output logs to Postgres."""
    try:
        conn = psycopg2.connect(
            host=DB_HOST,
            database=DB_NAME,
            user=DB_USER,
            password=DB_PASS,
        )
        cur = conn.cursor()
        cur.execute(
            "UPDATE job SET status = %s, output = %s WHERE id = %s",
            (status, output_logs, job_id),
        )
        conn.commit()
        conn.close()

        if status in ["COMPLETED", "FAILED"]:
            print(f"     [DB] Job {job_id} Updated: {status}")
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

    script, ram_limit = data
    if not ram_limit:
        ram_limit = 512

    while (current_ram_usage + ram_limit) > TOTAL_SYSTEM_RAM_MB:
        print(
            f"     [WAIT] System Full ({current_ram_usage}/{TOTAL_SYSTEM_RAM_MB}MB). Waiting for space..."
        )
        time.sleep(3)

    current_ram_usage += ram_limit
    print(f"     [ALLOCATE] Reserved {ram_limit}MB. Total Used: {current_ram_usage}MB")

    update_job_status(job_id, "RUNNING", "")

    logs = ""
    status = "COMPLETED"

    try:
        print("     [DOCKER] Starting Container...")
        container = client.containers.run(
            "python:3.9-slim",
            command=["python", "-c", script],
            mem_limit=f"{ram_limit}m",
            detach=True,
            network_disabled=False,
            shm_size="1g",
        )

        log_stream = container.logs(stream=True, follow=True)
        for line in log_stream:
            decoded_line = line.decode("utf-8")
            logs += decoded_line

            if "PROGRESS:" in decoded_line:
                try:
                    prog_val = decoded_line.split("PROGRESS:")[1].strip()
                    print(f"     [UPDATE] Job Progress: {prog_val}")
                    update_job_status(job_id, f"RUNNING ({prog_val})", logs)
                except Exception:
                    pass

        container.wait()
        container.remove()

    except Exception as e:
        logs += f"\n[SYSTEM ERROR] Execution failed: {str(e)}"
        status = "FAILED"
        print(f"     [ERROR] {e}")

    finally:
        update_job_status(job_id, status, logs)

        current_ram_usage -= ram_limit
        print(f"     [FREE] Released resources. Total Used: {current_ram_usage}MB")

        ch.basic_ack(delivery_tag=method.delivery_tag)


# --- STARTUP LOOP ---

def start():
    print(" [*] RunBox Worker Starting...")
    print(f" [*] RAM Limit: {TOTAL_SYSTEM_RAM_MB} MB")

    while True:
        try:
            connection = pika.BlockingConnection(
                pika.ConnectionParameters(host=RABBIT_HOST)
            )
            channel = connection.channel()
            channel.queue_declare(queue=QUEUE_NAME, durable=True)

            channel.basic_qos(prefetch_count=1)
            channel.basic_consume(queue=QUEUE_NAME, on_message_callback=process_job)

            print(" [*] Connected to Queue. Waiting for jobs...")
            channel.start_consuming()
        except Exception:
            print(" [!] Waiting for RabbitMQ to be ready...")
            time.sleep(5)


if __name__ == "__main__":
    start()
