# AdEngine demo: one container with Node, ffmpeg and the built app.
# Build from the repository root (the app reads ../prompts):  docker build -t adengine .
FROM node:22-bookworm-slim AS build
WORKDIR /app/adengine
COPY adengine/package.json adengine/package-lock.json ./
RUN npm ci
COPY adengine/ ./
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data \
    NEXT_TELEMETRY_DISABLED=1
WORKDIR /app/adengine
COPY --from=build /app/adengine ./
COPY prompts /app/prompts
RUN mkdir -p /data
# Products, generated media and settings live here: mount a persistent disk to keep them.
VOLUME /data
EXPOSE 3000
CMD ["node_modules/.bin/next", "start"]
