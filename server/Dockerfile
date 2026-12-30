# Built in this folder (.github/workflows/server.yml builds it for linux/arm64): docker build -t farwing-server .
FROM rust:1.94-alpine AS builder
RUN apk add --no-cache musl-dev
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY src/ ./src/
RUN cargo build --release --locked

FROM alpine:3.22
COPY --from=builder /app/target/release/farwing-server /usr/local/bin/farwing-server
LABEL org.opencontainers.image.source="https://github.com/Saavuori/skyrunner"
USER nobody
ENV PORT=8080
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- "http://127.0.0.1:$PORT/health" || exit 1
ENTRYPOINT ["farwing-server"]
