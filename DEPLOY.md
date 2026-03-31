# Runbox Production Deployment Guide

## Prerequisites
- A fresh Ubuntu VM (20.04/22.04 LTS recommended)
- At least 4GB of RAM and 2 vCPUs
- SSH access to the VM
- Ports `80` (HTTP) and `443` (HTTPS) open on your firewall

## Step 1: Install Docker & Docker Compose
Connect to your VM and run the official Docker installation script:

```bash
# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Install Docker Compose plugin
sudo apt-get update
sudo apt-get install docker-compose-plugin -y

# Verify installation
docker compose version
```

## Step 2: Upload the Source Code
Clone this repository or securely transfer the project folder (including all Dockerfiles, `docker-compose.yml`, and source code) to your Ubuntu VM. For example, upload to `/opt/runbox`.

```bash
cd /opt/runbox
```

## Step 3: Configure Environment Variables
We have provided a `.env.production` template. Rename it to `.env` so Docker Compose automatically loads it.

```bash
mv .env.production .env
```

*Optional:* Edit the `.env` file to set your own secure Vault Key, JWT Secret, and Database credentials:
```bash
nano .env
```

## Step 4: Build and Deploy the Microservices
Run the following command to pull the official Postgres/RabbitMQ images, compile all four Spring Boot microservices, build the React frontend via Vite, construct the Python execution worker, and launch the Nginx reverse proxy.

```bash
sudo docker compose up -d --build
```

*(Note: The initial `--build` process may take 5-10 minutes as Maven downloads dependencies and Node compiles the frontend).*

## Step 5: Verify Deployment
Check the status of all rolling containers:
```bash
sudo docker compose ps
```

You can view the real-time logs of any service (e.g., the API Gateway):
```bash
sudo docker compose logs -f api-gateway
```

## Step 6: Access the Platform
Once `api-gateway` and `frontend` report as healthy/running, open your browser and navigate to your VM's public IP address:

```
http://YOUR_VM_IP_ADDRESS/
```

The Nginx Reverse Proxy automatically routes the static frontend assets and forwards all `/api/*` requests to the internal API Gateway.
