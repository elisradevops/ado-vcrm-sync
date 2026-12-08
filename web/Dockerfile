# Standalone variant of the web app (requirement DEP-2), as DocGen does it:
# the same build the VSIX ships, served by nginx, with runtime settings in
# config.js written at container start.
# Build from the repo root:  docker build -f web/Dockerfile -t vcrm-web .
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY relay/package.json relay/
COPY web/package.json web/
RUN npm ci --workspace shared --workspace web --include-workspace-root=false --no-audit --no-fund
COPY shared/tsconfig.json shared/
COPY shared/src shared/src
COPY web/ web/
RUN npm run build -w shared && npm run build -w web

FROM nginx:1.27-alpine
RUN rm -rf /usr/share/nginx/html/*
COPY --from=build /app/web/ado-extension/dist /usr/share/nginx/html
COPY web/deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY web/deploy/write-config.sh /usr/local/bin/vcrm-write-config.sh
COPY web/deploy/env-uri-init.sh /docker-entrypoint.d/40-vcrm-config.sh
RUN chmod +x /docker-entrypoint.d/40-vcrm-config.sh
EXPOSE 8080
