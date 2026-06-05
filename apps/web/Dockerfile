FROM node:22-slim AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY apps/web/package.json apps/web/
RUN npm install

FROM deps AS builder
COPY packages/ packages/
COPY apps/web/ apps/web/
COPY tsconfig.base.json ./
RUN cd apps/web && npm run build

FROM base AS runner
ENV NODE_ENV=production
COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static apps/web/.next/static
COPY --from=builder /app/apps/web/public apps/web/public 2>/dev/null || true

EXPOSE 8080
ENV PORT=8080
CMD ["node", "apps/web/server.js"]
