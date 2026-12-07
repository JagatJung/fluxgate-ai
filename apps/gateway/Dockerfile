FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.15.1 --activate
WORKDIR /app

FROM base AS deps
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/gateway/package.json apps/gateway/
RUN pnpm install --frozen-lockfile --filter @fluxgate/shared --filter gateway...

FROM deps AS builder
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/gateway apps/gateway
RUN pnpm --filter @fluxgate/shared build \
  && pnpm --filter gateway prisma:generate \
  && pnpm --filter gateway build

FROM node:22-alpine AS runner
RUN corepack enable && corepack prepare pnpm@10.15.1 --activate
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package.json /app/pnpm-workspace.yaml /app/pnpm-lock.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=builder /app/apps/gateway/package.json ./apps/gateway/package.json
COPY --from=builder /app/apps/gateway/dist ./apps/gateway/dist
COPY --from=builder /app/apps/gateway/prisma ./apps/gateway/prisma
COPY --from=builder /app/apps/gateway/node_modules ./apps/gateway/node_modules
EXPOSE 3000
CMD ["node", "apps/gateway/dist/main.js"]
