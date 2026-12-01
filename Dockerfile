FROM node:24-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build && chmod -R a+rX /app/dist

FROM joseluisq/static-web-server:2
COPY --chmod=0644 ./sws.toml /etc/sws.toml
COPY --from=build /app/dist /public

ENV SERVER_CONFIG_FILE=/etc/sws.toml
USER 10001:10001
EXPOSE 8080
