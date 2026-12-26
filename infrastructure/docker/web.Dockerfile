# Krikbuzz Live Next.js web image.
# NEXT_PUBLIC_* values are inlined at build time, so they are passed as build args.
FROM node:22-alpine

ENV PNPM_HOME=/pnpm
ENV PATH=/pnpm:$PATH
ENV NEXT_TELEMETRY_DISABLED=1

RUN apk add --no-cache libc6-compat && npm install -g pnpm@12.30.1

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

# The web build does not need the Prisma engines, but the workspace postinstall runs `prisma generate`.
RUN pnpm install --frozen-lockfile

COPY . .

ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ARG NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS=true
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS=$NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS

RUN pnpm build:packages && pnpm --filter @krikbuzz/web build

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
EXPOSE 3000

CMD ["pnpm", "--filter", "@krikbuzz/web", "start"]
