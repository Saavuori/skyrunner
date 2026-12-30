# Fly together: the server

Lets players of Farwing see each other (docs/MULTIPLAYER.md). One file, `server.js`, and the `ws` package. It stores
nothing and logs nothing about who connects.

## Try it on your own computer

    npm ci && npm start          # ws://localhost:8080, health at http://localhost:8080/health
    node sim.js 100 30 0         # 100 simulated players for 30 s, bunched (the last number: spread in km)

Then open the game served from localhost with `?fly=ws://localhost:8080` added to the address.

## Settings (environment)

| Name | Default | What |
| --- | --- | --- |
| `PORT` | 8080 | the port it listens on |
| `MAX_PLAYERS` | 100 | more are told it is full (at most 250) |
| `ORIGINS` | (localhost only) | the pages allowed to connect, comma separated, as `https://host` |
| `PER_ADDRESS` | 4 | connections from one address |
| `TRUST_PROXY` | off | `1` behind a reverse proxy: the address is read from `X-Forwarded-For` |
| `OUT_KB_PER_S` | 2000 | the most ever sent, all players together (2000 is at most 5.2 TB in 30 days) |

## Install behind a reverse proxy (rootless podman)

1. Copy this folder to the server and run `podman build -t fly-together .` in it.
2. Copy `fly-together.container` to `~/.config/containers/systemd/`, and set `Network` in it (`ORIGINS` has the two
   addresses the game is served from: change them for a game served elsewhere).
3. `systemctl --user daemon-reload && systemctl --user start fly-together` (`loginctl enable-linger` once, if the
   account has no user services running after a restart yet).
4. In the proxy, pass a host name of its own to `fly-together:8080` (Caddy: `reverse_proxy fly-together:8080`). The
   game then takes `wss://that-name` in `src/data/net.js`.

If podman refuses `--cpus`, the account has not been given the cpu controller: leave that option out.

## Take it off again

    systemctl --user stop fly-together
    rm ~/.config/containers/systemd/fly-together.container
    systemctl --user daemon-reload
    podman rmi localhost/fly-together

and remove the host name from the proxy. Nothing else is touched.
