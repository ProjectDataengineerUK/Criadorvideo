FROM node:22-slim AS base
WORKDIR /app
ENV NODE_ENV=production

FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/agents/package.json packages/agents/
COPY packages/media/package.json packages/media/
COPY packages/prompts/package.json packages/prompts/
COPY packages/storage/package.json packages/storage/
COPY services/worker/package.json services/worker/
RUN npm ci --workspaces=false --include-workspace-root 2>/dev/null || npm install

FROM deps AS runner
COPY packages/ packages/
COPY services/worker/ services/worker/
COPY tsconfig.base.json ./

EXPOSE 8080
ENV PORT=8080

CMD ["node", "--import", "tsx/esm", "services/worker/src/server.ts"]
