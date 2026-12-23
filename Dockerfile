FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY index.html tsconfig.json vite.config.ts ./
COPY client/ client/
COPY public/ public/
COPY shared/ shared/
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=2567 TRANSPORT=colyseus
COPY --from=build /app/node_modules node_modules/
COPY --from=build /app/dist dist/
COPY --from=build /app/package.json ./
COPY shared/ shared/
COPY server/ server/
USER node
EXPOSE 2567
CMD ["node","server/index.ts"]
