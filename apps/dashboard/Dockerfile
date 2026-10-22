# syntax=docker/dockerfile:1
# Build context: repository root (see infra/docker-compose.yml).
# Vite builds a static SPA; an unprivileged nginx serves it with security headers.

FROM node:24.22.1-alpine AS build
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/
COPY apps/dashboard/package.json apps/dashboard/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter dashboard...
COPY packages/contracts/src packages/contracts/src
COPY apps/dashboard apps/dashboard

# Public service URLs, inlined into the bundle (never secrets).
ARG VITE_GATEWAY_URL=http://localhost:4000
ARG VITE_CATALOG_URL=http://localhost:8000
ARG VITE_ENGINE_URL=http://localhost:8080
ARG VITE_WEB_URL=http://localhost:3000
ENV VITE_GATEWAY_URL=$VITE_GATEWAY_URL \
    VITE_CATALOG_URL=$VITE_CATALOG_URL \
    VITE_ENGINE_URL=$VITE_ENGINE_URL \
    VITE_WEB_URL=$VITE_WEB_URL
RUN pnpm --filter dashboard build

FROM nginxinc/nginx-unprivileged:1.30.6-alpine AS runtime
# Alpine security fixes released after the base image (needs root; dropped again below).
USER root
RUN apk upgrade --no-cache
# The API origins the CSP allows (override at runtime if the URLs change).
ENV CSP_CONNECT_SRC="http://localhost:4000 http://localhost:8000 http://localhost:8080"
COPY apps/dashboard/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/apps/dashboard/dist /usr/share/nginx/html
USER 101
EXPOSE 5173
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:5173/healthz"]
