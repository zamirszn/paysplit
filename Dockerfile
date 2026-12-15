# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# PaySplit production image.
#
# Multi-stage so the runtime layer carries only the built app and its
# production dependencies. Next.js is built with `output: "standalone"` (set in
# next.config.ts when BUILD_STANDALONE=1), which bundles the server and the
# exact node_modules the app imports.
# ---------------------------------------------------------------------------

ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-alpine AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app

# --- dependencies ----------------------------------------------------------
FROM base AS deps
RUN apk add --no-cache libc6-compat
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile

# --- build -----------------------------------------------------------------
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Standalone output keeps the runtime image small. Secrets are never baked in:
# every env var is read at runtime.
ENV NEXT_TELEMETRY_DISABLED=1
ENV BUILD_STANDALONE=1
# A build-time DATABASE_URL is required only so importing the Drizzle config or
# env validator during compilation cannot fail. It is not used to connect.
ENV DATABASE_URL=postgres://build:build@localhost:5432/build
ENV BETTER_AUTH_SECRET=build-time-placeholder-not-used-at-runtime
ENV HMAC_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=
ENV ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=
RUN pnpm build

# --- migrations ------------------------------------------------------------
# Carries drizzle-kit + migration SQL so a one-shot container can run
# `pnpm db:migrate` against the real database before the app is released.
FROM build AS migrator
CMD ["pnpm", "db:migrate"]

# --- runtime ---------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS runtime
RUN apk add --no-cache libc6-compat \
    && addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Standalone server + static assets. Everything runs as a non-root user.
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nodejs /app/public ./public

USER nextjs
EXPOSE 3000

# Docker's healthcheck uses the app's own probe so a broken database connection
# marks the container unhealthy instead of silently serving errors.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
