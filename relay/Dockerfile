# Build from the repo root:  docker build -f relay/Dockerfile -t vcrm-relay .
# The build stage runs on the builder's own platform: the production dependencies are plain JavaScript (no native
# modules), so the node_modules it leaves work on every architecture, and only the last stage is per-architecture.
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY relay/package.json relay/
COPY web/package.json web/
RUN npm ci --workspace shared --workspace relay --include-workspace-root=false --no-audit --no-fund
# The SharePoint address checks come from shared/ (@vcrm-sync/shared/graph), one copy with the web app (DEC-097).
COPY shared/tsconfig.json shared/
COPY shared/src shared/src
COPY relay/tsconfig.json relay/
COPY relay/src relay/src
RUN npm run build -w shared && npm run build -w relay && npm prune --omit=dev --workspace shared --workspace relay

FROM node:22-alpine
# Security updates released since the base image was built
RUN apk upgrade --no-cache
# npm is only needed while building, and the copy in the base image carries known vulnerabilities
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/shared/package.json ./shared/package.json
COPY --from=build /app/shared/dist ./shared/dist
COPY --from=build /app/relay/package.json ./relay/package.json
COPY --from=build /app/relay/dist ./relay/dist
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8787/health || exit 1
CMD ["node", "relay/dist/server.js"]
