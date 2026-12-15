FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run typecheck && npm run build

FROM node:22-bookworm-slim
ENV GEMPIRE_HOST=0.0.0.0 GEMPIRE_DATA=/data
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY --from=build /app/server.mjs /app/engine.mjs /app/turn-clock.mjs ./
COPY --from=build /app/legacy-engine.mjs /app/splendor-data.json ./
COPY --from=build /app/src/assets.ts ./src/assets.ts
COPY --from=build /app/public ./public
USER node
EXPOSE 3000
CMD ["node","server.mjs"]
