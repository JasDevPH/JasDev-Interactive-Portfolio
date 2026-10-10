# syntax=docker/dockerfile:1
# Build context: repository root (see infra/docker-compose.yml).
# Node 24 runs the TypeScript sources directly (type stripping), so there is no build step.

FROM node:26.10-alpine AS deps
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY packages/contracts/package.json packages/contracts/
COPY services/gateway/package.json services/gateway/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --filter @jasdev/gateway...

FROM node:26.10-alpine AS runtime
# The runtime never uses npm/corepack: drop them (and their bundled deps) to shrink the attack
# surface, and pick up Alpine security fixes released after the base image.
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
ENV NODE_ENV=production
WORKDIR /app
# Code and dependencies stay root-owned and read-only for the runtime user.
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/packages/contracts/node_modules ./packages/contracts/node_modules
COPY --from=deps /app/services/gateway/node_modules ./services/gateway/node_modules
COPY package.json ./
COPY packages/contracts/package.json packages/contracts/
COPY packages/contracts/src packages/contracts/src
COPY services/gateway/package.json services/gateway/
COPY services/gateway/src services/gateway/src
COPY services/gateway/drizzle services/gateway/drizzle

USER node
WORKDIR /app/services/gateway
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4000/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "src/server.ts"]
