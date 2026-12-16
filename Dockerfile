# Journal: builds the sheet (FE) and runs the backend, which also serves it.
# Data (SQLite file, uploaded images) lives in volumes, see deploy/vps/compose.yaml.

FROM node:22-bookworm-slim AS sheet
WORKDIR /app/FE
COPY FE/package.json FE/package-lock.json ./
RUN npm ci
COPY shared/ /app/shared/
COPY FE/ ./
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY shared/ shared/
COPY BE_dnd/ BE_dnd/
COPY --from=sheet /app/FE/dist FE/dist
ENV NODE_ENV=production \
    PORT=3000 \
    DB_FILE=/data/database.db \
    RULES_DIR=/data/rules \
    FRONTEND_DIR=/app/FE/dist
EXPOSE 3000
CMD ["node", "BE_dnd/server.js"]
