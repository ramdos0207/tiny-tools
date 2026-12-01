FROM --platform=$BUILDPLATFORM node:24-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build && chmod -R a+rX /app/dist && chmod 0644 /app/sws.toml

FROM joseluisq/static-web-server:2
# --chmod は自動作成される親ディレクトリ (/etc) にも効いてしまうので、権限はビルドステージで付ける
COPY --from=build /app/sws.toml /etc/sws.toml
COPY --from=build /app/dist /public

ENV SERVER_CONFIG_FILE=/etc/sws.toml
USER 10001:10001
EXPOSE 8080
