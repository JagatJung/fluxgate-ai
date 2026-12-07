FROM node:22-alpine AS builder
RUN corepack enable && corepack prepare pnpm@10.15.1 --activate
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/console apps/console
RUN pnpm install --frozen-lockfile --filter @fluxgate/shared --filter console... \
  && pnpm --filter @fluxgate/shared build \
  && pnpm --filter console build

FROM nginx:1.27-alpine AS runner
COPY --from=builder /app/apps/console/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
