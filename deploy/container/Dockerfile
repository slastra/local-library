# syntax=docker/dockerfile:1

FROM oven/bun:1 AS build
WORKDIR /src

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
ENV NUXT_TELEMETRY_DISABLED=1
RUN bun run build

# Node 26+ provides built-in node:sqlite without experimental flags.
FROM node:26-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    LIBRARY_DB=/data/library.db

COPY --from=build --chown=node:node /src/.output ./.output
RUN mkdir -p /data && chown node:node /data

USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
