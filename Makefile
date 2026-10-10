# JasDev portfolio — developer entry points.
# Recipes are POSIX sh (on Windows run make from Git Bash).

SHELL := /bin/sh
COMPOSE_FILE := infra/docker-compose.yml
COMPOSE := docker compose -f $(COMPOSE_FILE) $(if $(wildcard .env),--env-file .env,)

.DEFAULT_GOAL := help
.PHONY: help up down logs test lint typecheck fmt

help: ## Show available targets
	@grep -E '^[a-z]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-10s %s\n", $$1, $$2}'

up: ## Start local infrastructure (Docker)
	@if [ -f $(COMPOSE_FILE) ]; then $(COMPOSE) up -d --wait; \
	else echo "no infra yet ($(COMPOSE_FILE) arrives in Phase 1)"; fi

down: ## Stop local infrastructure
	@if [ -f $(COMPOSE_FILE) ]; then $(COMPOSE) down; \
	else echo "no infra yet ($(COMPOSE_FILE) arrives in Phase 1)"; fi

logs: ## Tail infrastructure logs
	@if [ -f $(COMPOSE_FILE) ]; then $(COMPOSE) logs -f --tail=100; \
	else echo "no infra yet ($(COMPOSE_FILE) arrives in Phase 1)"; fi

test: ## Run all workspace tests
	pnpm test

lint: ## Lint everything
	pnpm lint

typecheck: ## Type-check everything
	pnpm typecheck

fmt: ## Format everything with Prettier
	pnpm fmt
