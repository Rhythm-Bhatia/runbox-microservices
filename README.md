# Runbox Microservices

This repository contains multiple independent services.

## Services

- `discovery-server` (Eureka Server)
- `api-gateway` (Spring Cloud Gateway)
- `job-service` (Spring Boot REST + JPA + RabbitMQ)
- `worker` (Python worker placeholder)

## Quick Start

Start the services in this order:

1. `discovery-server`
2. `api-gateway`
3. `job-service`

Each service is a standalone Spring Boot application with its own Maven build.

## Environment Variables

Do not store secrets in source code or committed config files. Copy `.env.example` and set local values before running services.

Required variables:

- `JWT_SECRET` (base64-encoded key used to sign JWTs)
- `JWT_EXPIRATION` (optional, defaults to `86400000`)
- `GOOGLE_CLIENT_ID` (Google OAuth client ID used by backend verification)
- `SPRING_DATASOURCE_PASSWORD` (database password)
- `SPRING_DATASOURCE_URL` and `SPRING_DATASOURCE_USERNAME` (optional overrides)
- `VITE_GOOGLE_CLIENT_ID` (frontend Google OAuth client ID)

Example local setup (PowerShell):

```powershell
Copy-Item .env.example .env
# Then edit .env with your local values
```

Spring services load values from environment variables (for example: `${JWT_SECRET}`), so keep real secrets out of Git.

`job-service` now fails fast at startup if required secret variables are missing (`JWT_SECRET` and `GOOGLE_CLIENT_ID`).
