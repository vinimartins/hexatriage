FROM node:22-bookworm-slim AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine

RUN npm install --global --no-audit --no-fund tsx@4.23.15 \
  && mkdir -p /data \
  && chown node:node /data \
  && chmod 700 /data

WORKDIR /app
COPY --from=build /app/dist ./dist
COPY src/engine/incidentStore.ts src/engine/server.ts src/engine/session.ts src/engine/sentryWebhook.ts src/engine/sentryWebhookServer.ts ./src/engine/
COPY src/oss/piiRedactor.ts ./src/oss/piiRedactor.ts

ENV NODE_ENV=production \
  HEXATRIAGE_HOST=0.0.0.0 \
  HEXATRIAGE_PORT=8787 \
  HEXATRIAGE_INCIDENTS_FILE=/data/incidents.jsonl

VOLUME ["/data"]
EXPOSE 8787
USER node

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8787/api/healthz').then((response) => { if (!response.ok) process.exit(1); }).catch(() => process.exit(1))"

ENTRYPOINT ["tsx", "src/engine/server.ts"]
