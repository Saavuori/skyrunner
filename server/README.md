# Fly together: the server

Lets players of Farwing see each other (docs/MULTIPLAYER.md). A small Rust program. It stores nothing and logs nothing
about who connects.

## Try it on your own computer

    cargo run --release          # ws://localhost:8080, health at http://localhost:8080/health
    cargo test
    cargo build --release && node sim.js 100 30 0     # 100 simulated players for 30 s (the last number: spread in km)

Then open the game served from localhost with `?fly=ws://localhost:8080` added to the address.

## Settings (environment)

| Name | Default | What |
| --- | --- | --- |
| `PORT` | 8080 | the port it listens on |
| `MAX_PLAYERS` | 100 | more are told it is full (at most 250) |
| `ORIGINS` | (localhost only) | the pages allowed to connect, comma separated, as `https://host` |
| `PER_ADDRESS` | 4 | connections from one address. A private one (10/8, 172.16/12, 192.168/16, 127/8, fc00::/7) is not a visitor's and is not counted: a rootless host may show everybody to the proxy under one such |
| `NEW_PER_S` | 10 | new connections a second, all together (four times as many at once) |
| `TRUST_PROXY` | off | `1` behind a reverse proxy: the address is read from `X-Forwarded-For` |
| `OUT_KB_PER_S` | 2000 | the most ever sent, all players together (2000 is at most 5.2 TB in 30 days) |

## The image

`.github/workflows/server.yml` builds `server/Dockerfile` for linux/arm64 when `server/` changes on main (or by hand:
*Run workflow*) and pushes `ghcr.io/saavuori/farwing-server`, tagged `latest` and with the commit. The host must be able
to pull it: the package is public, or the host is signed in to ghcr.io.

## Install behind a reverse proxy (rootless podman)

1. Copy `deploy/docker-compose.yml` and `deploy/update.sh` into a folder of their own on the server.
2. `podman-compose up -d` there. The `web-proxy` network must exist and the proxy be on it.
3. In the proxy, pass a host name of its own to `farwing-server:8080` (Caddy: `reverse_proxy farwing-server:8080`). The
   game then takes `wss://that-name` in `src/data/net.js`.
4. For updates by themselves: `chmod +x update.sh`, and a cron line `*/5 * * * * /that/folder/update.sh`.

There is no processor limit in the compose file: a rootless account that has not been given the cpu controller cannot
start a container with one. Where it has, `cpus: 0.5` is plenty.

## Take it off again

Remove the cron line and the host name from the proxy, then in the folder `podman-compose down`, and
`podman rmi ghcr.io/saavuori/farwing-server:latest`. Nothing else is touched.
