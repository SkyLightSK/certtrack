# One image: the API serves the built client, so the app runs on a single origin.
FROM node:22-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/client/package.json apps/client/

FROM base AS build
RUN npm ci
COPY packages packages
COPY apps apps
# prisma generate reads the config, which needs DATABASE_URL set; it doesn't connect.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build

FROM base AS prod-deps
RUN npm ci --omit=dev -w @certtrack/server && mkdir -p apps/server/node_modules

FROM node:22-alpine
ENV NODE_ENV=production \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    PORT=4300 \
    CLIENT_DIST=/app/client \
    UPLOAD_DIR=/data/uploads
WORKDIR /app
COPY --from=prod-deps /app/node_modules node_modules
COPY --from=prod-deps /app/apps/server/node_modules apps/server/node_modules
COPY --from=build /app/apps/server/dist apps/server/dist
COPY --from=build /app/apps/client/dist client
COPY apps/server/package.json apps/server/prisma.config.ts apps/server/
COPY apps/server/prisma apps/server/prisma
RUN mkdir -p /data/uploads && chown node:node /data/uploads
WORKDIR /app/apps/server
USER node
EXPOSE 4300
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/seed.mjs --if-empty && node dist/index.mjs"]
