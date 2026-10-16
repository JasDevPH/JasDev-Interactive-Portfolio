# JasDev portfolio — developer entry points.
# Recipes are POSIX sh (on Windows run make from Git Bash).

SHELL := /bin/sh
COMPOSE_FILE := infra/docker-compose.yml
# Compose project name (override to run an isolated copy, e.g. `make full PROJECT=jasdev-fresh`).
PROJECT ?= jasdev
COMPOSE := docker compose -p $(PROJECT) -f $(COMPOSE_FILE) --env-file .env
UV ?= uv
CATALOG := cd services/catalog &&
ENGINE := cd services/engine &&

.DEFAULT_GOAL := help
.PHONY: help env up gateway catalog engine stack polyglot full web e2e dashboard e2e-dashboard lighthouse migrate seed seed-admin smoke-prod down logs ps check-infra \
	test test-catalog test-engine lint lint-catalog lint-engine \
	typecheck typecheck-catalog typecheck-engine fmt

help: ## Show available targets
	@grep -E '^[a-z0-9-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-18s %s\n", $$1, $$2}'

env: ## Create .env from .env.example if missing, with random secrets
	@bash scripts/gen-env.sh

up: env ## Start local infrastructure (Postgres, Mongo, Redis) and wait until healthy
	$(COMPOSE) up -d --wait

gateway: env ## Build and start the gateway container (runs migrations first)
	$(COMPOSE) --profile gateway up -d --build --wait gateway

catalog: env ## Build and start the catalog container
	$(COMPOSE) --profile catalog up -d --build --wait catalog

engine: env ## Build and start the engine container (runs migrations first)
	$(COMPOSE) --profile engine up -d --build --wait engine

full: env ## Build and start EVERYTHING: databases, 3 services, web (:3000) and dashboard (:5173)
	WEB_REVALIDATE_URL_DOCKER=http://web:3000/api/revalidate $(COMPOSE) --profile full up -d --build --wait --wait-timeout 300
	@echo "Site: http://localhost:3000  Dashboard: http://localhost:5173"
	@echo "Dashboard admin: $$(sed -n 's/^ADMIN_EMAIL=//p' .env) (password: ADMIN_PASSWORD in .env)"

stack: env ## Build and start gateway, catalog and engine together
	$(COMPOSE) --profile full up -d --build --wait gateway catalog engine

polyglot: ## Check all three services agree on /bench/primes (run `make stack` first)
	bash scripts/polyglot-check.sh

web: ## Production build of the Next.js site (apps/web)
	pnpm --filter @jasdev/web build

e2e: ## Playwright smoke tests + screenshots (run `make catalog seed web` first)
	pnpm --filter @jasdev/web test:e2e

dashboard: ## Production build of the admin dashboard (apps/dashboard)
	pnpm --filter dashboard build

e2e-dashboard: ## Dashboard Playwright tests (run `make stack seed seed-admin web dashboard` first)
	pnpm --filter dashboard test:e2e

lighthouse: ## Lighthouse budgets: performance >= 90, accessibility >= 95 (run `make web` first)
	pnpm --filter @jasdev/web lighthouse

migrate: env ## Apply gateway DB migrations locally (as the migrator role)
	pnpm --filter gateway db:migrate

seed: env ## Load seed projects into MongoDB (upsert by slug)
	$(CATALOG) $(UV) run --env-file ../../.env python scripts/seed.py

seed-admin: env ## Create/update the dashboard admin from ADMIN_EMAIL / ADMIN_PASSWORD in .env
	pnpm --filter gateway seed:admin

smoke-prod: ## Smoke-test production (URLs from deploy/prod-urls.env; see docs/DEPLOY.md)
	bash scripts/smoke-prod.sh

down: env ## Stop everything, incl. app services (data volumes are kept)
	$(COMPOSE) --profile full --profile test down

logs: env ## Tail infrastructure logs
	$(COMPOSE) logs -f --tail=100

ps: env ## Show container status (infra + app services)
	$(COMPOSE) --profile full ps -a

check-infra: ## Verify infra is healthy, reachable, and least-privilege
	bash scripts/check-infra.sh

test: test-catalog test-engine ## Run all tests (JS, catalog, engine), then infra checks (run `make up` first)
	pnpm test
	bash scripts/check-infra.sh

test-catalog: ## Catalog (FastAPI) tests against the compose Mongo/Redis
	$(CATALOG) $(UV) run --env-file ../../.env pytest -q

test-engine: env ## Engine: go test -race ./... in a Linux container (race needs cgo) against compose PG/Redis
	$(COMPOSE) --profile test run --rm -T engine-test

lint: lint-catalog lint-engine ## Lint everything
	pnpm lint

lint-catalog: ## Ruff lint + format check for the catalog
	$(CATALOG) $(UV) run ruff check . && $(UV) run ruff format --check .

lint-engine: ## gofmt check + go vet + staticcheck for the engine
	$(ENGINE) test -z "$$(gofmt -l .)" || { gofmt -l .; echo "gofmt: files need formatting"; exit 1; }
	$(ENGINE) go vet ./... && go tool staticcheck ./...

typecheck: typecheck-catalog typecheck-engine ## Type-check everything
	pnpm typecheck

typecheck-catalog: ## mypy --strict for the catalog
	$(CATALOG) $(UV) run mypy

typecheck-engine: ## go build (type-checks) the engine
	$(ENGINE) go build ./...

fmt: ## Format everything (Prettier + ruff + gofmt)
	pnpm fmt
	$(CATALOG) $(UV) run ruff format .
	$(ENGINE) gofmt -w .
