# Krikbuzz Live API image.
# Also used by the one-shot `migrate` service in docker-compose.yml, so it keeps
# the pnpm workspace, dev dependencies (Prisma CLI, tsx) and the built seed.
FROM node:22-alpine

ENV PNPM_HOME=/pnpm
ENV PATH=/pnpm:$PATH
ENV NEXT_TELEMETRY_DISABLED=1

# openssl is required by the Prisma query engine on Alpine.
RUN apk add --no-cache openssl libc6-compat && npm install -g pnpm@12.30.1

WORKDIR /app

# Workspace manifests first so dependency installation is cached independently of source edits.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/
COPY packages/contracts/package.json packages/contracts/
COPY packages/cricket-engine/package.json packages/cricket-engine/
COPY packages/database/package.json packages/database/
COPY apps/api/package.json apps/api/
COPY apps/simulator/package.json apps/simulator/
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/database/prisma packages/database/prisma

RUN pnpm install --frozen-lockfile

COPY . .

RUN pnpm build:packages && pnpm --filter @krikbuzz/api build && pnpm --filter @krikbuzz/worker build

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV API_PORT=4000
EXPOSE 4000

CMD ["node", "apps/api/dist/server.js"]
