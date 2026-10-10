# JasDev portfolio — developer entry points.
# Recipes are POSIX sh (on Windows run make from Git Bash).

SHELL := /bin/sh
COMPOSE_FILE := infra/docker-compose.yml
COMPOSE := docker compose -f $(COMPOSE_FILE) --env-file .env

.DEFAULT_GOAL := help
.PHONY: help env up down logs ps check-infra test lint typecheck fmt

help: ## Show available targets
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-12s %s\n", $$1, $$2}'

env: ## Create .env from .env.example if missing (placeholder dev secrets)
	@[ -f .env ] || { cp .env.example .env && echo "created .env from .env.example (edit secrets as needed)"; }

up: env ## Start local infrastructure (Postgres, Mongo, Redis) and wait until healthy
	$(COMPOSE) up -d --wait

down: env ## Stop local infrastructure (data volumes are kept)
	$(COMPOSE) down

logs: env ## Tail infrastructure logs
	$(COMPOSE) logs -f --tail=100

ps: env ## Show infrastructure container status
	$(COMPOSE) ps

check-infra: ## Verify infra is healthy, reachable, and least-privilege
	bash scripts/check-infra.sh

test: ## Run all workspace tests, then infra checks (run `make up` first)
	pnpm test
	bash scripts/check-infra.sh

lint: ## Lint everything
	pnpm lint

typecheck: ## Type-check everything
	pnpm typecheck

fmt: ## Format everything with Prettier
	pnpm fmt
