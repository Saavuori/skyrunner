//! Fly together: the server. One world. Players send where they are; several times a second each is sent one packet
//! with the others that matter to them. Nothing is stored, nothing is logged about anybody, and no address is kept
//! beyond the open connection. Nothing a player sends is trusted. Settings: README.md beside this file.

mod protocol;
mod world;

use std::net::SocketAddr;
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use axum::extract::ws::rejection::WebSocketUpgradeRejection;
use axum::extract::ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade};
use axum::extract::{ConnectInfo, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use futures_util::{SinkExt, StreamExt};
use tokio::sync::{mpsc, Notify};
use tokio::time::{interval, timeout, MissedTickBehavior};

use crate::protocol::{close, Sky, HELLO, HELLO_BYTES, PROTO, STATE, STATE_BYTES};
use crate::world::{Link, Out, World, TICK_HZ};

struct Server {
    world: Mutex<World>,
    began: Instant,
    origins: Vec<String>,
    /// behind a reverse proxy the address is the last one it added to X-Forwarded-For
    trust_proxy: bool,
}

impl Server {
    fn world(&self) -> MutexGuard<'_, World> {
        self.world.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
    }
    /// ms since the start
    fn now(&self) -> i64 {
        self.began.elapsed().as_millis() as i64
    }
}

/// seconds since 1970
fn seconds() -> f64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0.0, |d| d.as_secs_f64())
}

fn setting(name: &str, otherwise: f64) -> f64 {
    std::env::var(name).ok().and_then(|v| v.trim().parse().ok()).filter(|v: &f64| v.is_finite()).unwrap_or(otherwise)
}

/// With no list set, only pages served from this computer (and what is not a page).
fn allowed(origins: &[String], origin: &str) -> bool {
    if !origins.is_empty() {
        return origins.iter().any(|o| o == origin);
    }
    if origin.is_empty() {
        return true;
    }
    let Some(host) = origin.strip_prefix("http://").or_else(|| origin.strip_prefix("https://")) else {
        return false;
    };
    ["localhost", "127.0.0.1", "[::1]"].iter().any(|name| match host.strip_prefix(name) {
        Some("") => true,
        Some(rest) => rest.strip_prefix(':').is_some_and(|port| !port.is_empty() && port.bytes().all(|b| b.is_ascii_digit())),
        None => false,
    })
}

fn address(headers: &HeaderMap, peer: SocketAddr, trust_proxy: bool) -> String {
    let forwarded = headers
        .get_all("x-forwarded-for")
        .iter()
        .next_back()
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.rsplit(',').next())
        .map(str::trim)
        .filter(|v| !v.is_empty());
    match forwarded {
        Some(f) if trust_proxy => f.to_string(),
        _ => peer.ip().to_string(),
    }
}

async fn health(State(server): State<Arc<Server>>) -> Response {
    let w = server.world();
    let body = format!("{{\"ok\":true,\"players\":{},\"max\":{},\"sent\":{},\"held\":{}}}", w.count(), w.max, w.sent, w.held);
    ([(header::CONTENT_TYPE, "application/json"), (header::CACHE_CONTROL, "no-store")], body).into_response()
}

async fn connect(
    upgrade: Result<WebSocketUpgrade, WebSocketUpgradeRejection>,
    State(server): State<Arc<Server>>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Response {
    let Ok(upgrade) = upgrade else { return StatusCode::NOT_FOUND.into_response() };
    let origin = headers.get(header::ORIGIN).map_or("", |v| v.to_str().unwrap_or("?"));
    if !allowed(&server.origins, origin) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let address = address(&headers, peer, server.trust_proxy);
    upgrade
        .max_message_size(64)
        .max_frame_size(64)
        .on_upgrade(move |socket| serve(server, socket, address))
}

/// One connection, from its start to its end.
async fn serve(server: Arc<Server>, socket: WebSocket, address: String) {
    let (mut sink, mut stream) = socket.split();
    let (queue, mut outgoing) = mpsc::unbounded_channel();
    let link = Link { queue, waiting: Arc::default(), kill: Arc::new(Notify::new()) };
    let waiting = link.waiting.clone();
    let mut writer = tokio::spawn(async move {
        while let Some(out) = outgoing.recv().await {
            let sent = match out {
                Out::Data(b) => {
                    let n = b.len();
                    let sent = sink.send(Message::Binary(b)).await;
                    waiting.fetch_sub(n, Ordering::Relaxed);
                    sent
                }
                Out::Ping => sink.send(Message::Ping(Default::default())).await,
                Out::Close(code, why) => {
                    let _ = sink.send(Message::Close(Some(CloseFrame { code, reason: why.into() }))).await;
                    break;
                }
            };
            if sent.is_err() {
                break;
            }
        }
    });

    let id = server.world().connect(address, link.clone(), server.now());
    let id = match id {
        Ok(id) => id,
        Err((code, why)) => {
            link.close(code, why);
            // (heard out, so that the word about why arrives)
            let _ = timeout(Duration::from_secs(1), async { while let Some(Ok(_)) = stream.next().await {} }).await;
            writer.abort();
            return;
        }
    };

    // at most 20 messages a second on average, 40 at once
    let mut tokens = 40.0f64;
    let mut filled = Instant::now();
    let mut done = false;
    loop {
        let next = tokio::select! {
            () = link.kill.notified() => break,
            next = stream.next() => next,
        };
        let message = match next {
            Some(Ok(m)) => m,
            Some(Err(_)) => {
                // (most often a message over 64 bytes)
                if !done {
                    link.close(close::TOO_BIG, "too big");
                    // (the word goes out, or cannot: no longer than that)
                    let _ = timeout(Duration::from_millis(50), &mut writer).await;
                }
                break;
            }
            None => break,
        };
        let (m, binary) = match &message {
            Message::Binary(b) => (b.as_ref(), true),
            Message::Text(t) => (t.as_bytes(), false),
            Message::Pong(_) => {
                server.world().pong(id);
                continue;
            }
            Message::Ping(_) => continue,
            Message::Close(_) => {
                done = true;
                continue;
            }
        };
        if done {
            continue;
        }
        let now = Instant::now();
        tokens = 40.0f64.min(tokens + now.duration_since(filled).as_secs_f64() * 20.0);
        filled = now;
        tokens -= 1.0;
        if tokens < 0.0 {
            break;
        }
        let at = server.now();
        let kind = m.first().copied();
        // (a game of another version says hello with another number, whatever else it sends)
        if binary && m.len() >= 2 && kind == Some(HELLO) && m[1] != PROTO {
            link.close(close::OLD, "reload");
        } else if binary && m.len() == STATE_BYTES && kind == Some(STATE) {
            server.world().state(id, m, at);
            continue;
        } else if binary && m.len() == HELLO_BYTES && kind == Some(HELLO) {
            server.world().hello(id, m, at, seconds());
            continue;
        } else {
            link.close(close::BAD, "bad message");
        }
        // closing: nothing more is taken, and the other end has a moment to answer
        let _ = timeout(Duration::from_secs(1), async { while let Some(Ok(_)) = stream.next().await {} }).await;
        break;
    }

    server.world().disconnect(id, server.now());
    writer.abort();
}

async fn stopped() {
    #[cfg(unix)]
    {
        use tokio::signal::unix::{signal, SignalKind};
        match signal(SignalKind::terminate()) {
            Ok(mut term) => tokio::select! {
                _ = term.recv() => {}
                _ = tokio::signal::ctrl_c() => {}
            },
            Err(_) => {
                let _ = tokio::signal::ctrl_c().await;
            }
        }
    }
    #[cfg(not(unix))]
    {
        let _ = tokio::signal::ctrl_c().await;
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> std::io::Result<()> {
    let port = setting("PORT", 8080.0) as u16;
    let max = setting("MAX_PLAYERS", 100.0).clamp(1.0, 250.0) as usize;
    let per_address = setting("PER_ADDRESS", 4.0).max(1.0) as usize;
    // new connections a second, all together (four times as many at once)
    let new_per_s = setting("NEW_PER_S", 10.0).max(1.0);
    // the most that is ever sent, all players together (kB/s): 2,000 is at most 5.2 TB in a month of 30 days
    let ceiling = setting("OUT_KB_PER_S", 2000.0).max(1.0) * 1000.0;
    let origins = std::env::var("ORIGINS")
        .unwrap_or_default()
        .split(',')
        .map(|s| s.trim().trim_end_matches('/').to_string())
        .filter(|s| !s.is_empty())
        .collect();
    let server = Arc::new(Server {
        world: Mutex::new(World::new(max, per_address, new_per_s, ceiling, Sky::at(seconds()).period)),
        began: Instant::now(),
        origins,
        trust_proxy: std::env::var("TRUST_PROXY").is_ok_and(|v| v == "1"),
    });

    let ticker = server.clone();
    tokio::spawn(async move {
        let mut every = interval(Duration::from_millis(1000 / u64::from(TICK_HZ)));
        every.set_missed_tick_behavior(MissedTickBehavior::Delay);
        loop {
            every.tick().await;
            let now = ticker.now();
            ticker.world().step(now, seconds());
        }
    });
    let beater = server.clone();
    tokio::spawn(async move {
        let mut every = interval(Duration::from_secs(20));
        every.tick().await;
        loop {
            every.tick().await;
            let now = beater.now();
            beater.world().beat(now);
        }
    });

    let app = Router::new()
        .route("/health", get(health))
        .route("/", get(connect))
        .route("/{*path}", get(connect))
        .with_state(server);
    let listener = tokio::net::TcpListener::bind(("0.0.0.0", port)).await?;
    println!("fly-together listening on {}", listener.local_addr()?.port());
    let serving = axum::serve(listener, app.into_make_service_with_connect_info::<SocketAddr>());
    // (the open connections are simply dropped: the games come back by themselves)
    tokio::select! {
        r = async { serving.await } => r,
        () = stopped() => Ok(()),
    }
}
