FROM node:26-slim AS frontend
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend ./
RUN npm run build

FROM node:26-slim
ENV NODE_ENV=production
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY backend ./
COPY schema.sql /app/schema.sql
COPY --from=frontend /frontend/dist /app/public
CMD ["sh", "-c", "node scripts/init-db.js && exec node index.js"]
