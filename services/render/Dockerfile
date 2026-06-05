FROM node:22-slim AS base
RUN apt-get update && apt-get install -y \
    chromium \
    ffmpeg \
    fonts-noto \
    --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/media/package.json packages/media/
COPY packages/storage/package.json packages/storage/
COPY services/render/package.json services/render/
RUN npm install

FROM deps AS runner
COPY packages/ packages/
COPY services/render/ services/render/
COPY tsconfig.base.json ./

ENV NODE_ENV=production

CMD ["node", "--import", "tsx/esm", "services/render/src/job.ts"]
