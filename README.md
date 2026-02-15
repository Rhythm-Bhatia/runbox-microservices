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
