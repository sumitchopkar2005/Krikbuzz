# Krikbuzz Live demo simulator image.
# The simulator uses a PostgreSQL session advisory lock to elect a single leader,
# so several replicas can run without producing duplicate deliveries.
FROM node:22-alpine

ENV PNPM_HOME=/pnpm
ENV PATH=/pnpm:$PATH

RUN apk add --no-cache openssl libc6-compat && npm install -g pnpm@12.30.1

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/
COPY packages/contracts/package.json packages/contracts/
COPY packages/cricket-engine/package.json packages/cricket-engine/
COPY packages/database/package.json packages/database/
COPY apps/api/package.json apps/api/
COPY apps/simulator/package.json apps/simulator/
COPY apps/web/package.json apps/web/
COPY packages/database/prisma packages/database/prisma

RUN pnpm install --frozen-lockfile

COPY . .

RUN pnpm build:packages && pnpm --filter @krikbuzz/simulator build

ENV NODE_ENV=production
CMD ["node", "apps/simulator/dist/index.js"]
