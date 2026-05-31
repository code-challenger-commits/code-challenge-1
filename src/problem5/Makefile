.PHONY: help install dev build test test-unit test-int test-coverage lint format \
	format-check docker-check docker-deps docker-build docker-up docker-down docker-logs \
	docker-ps docker-restart docker-redis-cli docker-redis-keys audit clean ci up down

# Docker images required by docker-compose and TestContainers integration tests
DOCKER_IMAGES := postgres:18-alpine dpage/pgadmin4:latest

help:
	@echo "Available targets:"
	@echo "  make install        - Install npm dependencies"
	@echo "  make dev            - Start development server"
	@echo "  make build          - Build TypeScript"
	@echo "  make test           - Run all tests (requires Docker)"
	@echo "  make test-unit      - Run unit tests only"
	@echo "  make test-int       - Run integration tests (requires Docker)"
	@echo "  make test-coverage  - Run tests with coverage (requires Docker)"
	@echo "  make lint           - Run ESLint"
	@echo "  make format         - Format code with Prettier"
	@echo "  make format-check   - Check code formatting"
	@echo "  make docker-check   - Verify Docker daemon is running"
	@echo "  make docker-deps    - Pull required Docker images"
	@echo "  make docker-build   - Build application Docker image"
	@echo "  make docker-up      - Start Docker Compose services"
	@echo "  make docker-down    - Stop Docker Compose services"
	@echo "  make docker-logs    - Tail application logs"
	@echo "  make docker-ps      - Show Compose service status"
	@echo "  make docker-restart - Restart application container"
	@echo "  make docker-redis-cli  - Open Redis CLI (interactive)"
	@echo "  make docker-redis-keys - List all Redis keys"
	@echo "  make audit          - Run npm security audit"
	@echo "  make ci             - Lint, format check, tests, audit"
	@echo "  make up             - Install deps, pull images, start services"
	@echo "  make down           - Stop Docker Compose services"

install:
	npm ci

dev: docker-check docker-up-postgres
	npm run dev

build:
	npm run build

docker-check:
	@docker info >/dev/null 2>&1 || (echo "Error: Docker is not running. Start Docker and try again." && exit 1)

docker-deps: docker-check
	@echo "Pulling required Docker images..."
	@for image in $(DOCKER_IMAGES); do \
		echo "Pulling $$image..."; \
		docker pull $$image; \
	done
	@echo "Docker images ready."

docker-build: docker-check docker-deps
	docker build -t product-crud-api:latest .

docker-up-postgres: docker-check docker-deps
	docker compose up -d postgres

docker-up: docker-check docker-deps
	docker compose up -d --build

docker-down:
	docker compose down

docker-logs:
	docker compose logs -f app

docker-ps:
	docker compose ps

docker-restart: docker-check
	docker compose restart app

docker-redis-cli: docker-check
	docker compose exec -it redis redis-cli

docker-redis-keys: docker-check
	docker compose exec redis redis-cli KEYS '*'

test-unit:
	npm run test:unit

test-int: docker-check docker-deps
	npm run test:integration

test: docker-check docker-deps
	npm test

test-coverage: docker-check docker-deps
	npm run test:coverage

lint:
	npm run lint

format:
	npm run format

format-check:
	npm run format:check

audit:
	npm audit --audit-level=high

clean:
	rm -rf node_modules dist coverage

ci: lint format-check test audit

up: install docker-up
	@echo "Services starting. API: http://localhost:3000/api-docs"

down: docker-down
