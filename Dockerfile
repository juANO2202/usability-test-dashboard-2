# Etapa 1: compila la interfaz (React + Vite)
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY client ./client
COPY shared ./shared
RUN npm run build

# Etapa 2: imagen final solo con lo necesario para ejecutar
FROM node:22-alpine
ENV NODE_ENV=production PORT=3001 UTD_DB_FILE=/app/data/db.json
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY shared ./shared
COPY scripts ./scripts
COPY --from=build /app/client/dist ./client/dist
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 3001
VOLUME ["/app/data"]
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:3001/api/health || exit 1
CMD ["node", "server/index.js"]
