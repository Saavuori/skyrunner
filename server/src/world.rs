//! Who is in the sky, and who is sent what. No sockets here: what goes out is put in each player's queue.

use std::collections::HashMap;
use std::hash::{BuildHasher, RandomState};
use std::net::IpAddr;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

use axum::body::Bytes;
use tokio::sync::{mpsc, Notify};

use crate::protocol::{self as proto, close, Sky};

const RADIUS: f64 = 2_607_594.587_617_613;
/// Who is sent what, by the distance (m): near ones every tick (at most `NEAR_MAX` of them), middle ones every
/// `MID_EVERY` ticks, the rest every `FAR_EVERY` ticks in the short form.
const NEAR: f64 = 4000.0;
const MID: f64 = 15000.0;
const NEAR_MAX: usize = 32;
const MID_EVERY: u64 = 3;
const FAR_EVERY: u64 = 16;
pub const TICK_HZ: u8 = 8;
const MAX_SPEED: f64 = 400.0;
const STALE: i64 = 3000;
/// What a packet costs on the line besides its own bytes (WebSocket, TLS, TCP and IP).
const FRAMING: usize = 70;
/// Bytes waiting for one player: past `SLOW` no more snapshots are queued, past `DEAF` the connection is dropped.
const SLOW: usize = 200_000;
const DEAF: usize = 2_000_000;
/// New connections, all together: this many times the rate a second may come at once.
const NEW_BURST: f64 = 4.0;

/// An address no visitor has: the host's own port forwarder can show everyone to the proxy under one such.
fn is_private(address: &str) -> bool {
    match address.parse::<IpAddr>().map(|a| a.to_canonical()) {
        Ok(IpAddr::V4(a)) => a.is_private() || a.is_loopback(),
        Ok(IpAddr::V6(a)) => a.is_loopback() || (a.segments()[0] & 0xfe00) == 0xfc00,
        Err(_) => false,
    }
}

pub enum Out {
    Data(Bytes),
    Ping,
    Close(u16, &'static str),
}

/// The way to one connection.
#[derive(Clone)]
pub struct Link {
    pub queue: mpsc::UnboundedSender<Out>,
    pub waiting: Arc<AtomicUsize>,
    /// drop it now, without a word
    pub kill: Arc<Notify>,
}

impl Link {
    fn data(&self, b: Bytes) {
        self.waiting.fetch_add(b.len(), Ordering::Relaxed);
        let _ = self.queue.send(Out::Data(b));
    }
    pub fn close(&self, code: u16, why: &'static str) {
        let _ = self.queue.send(Out::Close(code, why));
    }
}

struct Player {
    id: u8,
    /// counted against `per_address`; `None` for one that tells nobody apart
    address: Option<String>,
    link: Link,
    look: Option<proto::Look>,
    look_at: i64,
    /// when a state was last taken (-1e9: never), its time on the server's clock and on the sender's
    at: i64,
    sample: i64,
    stamp: u16,
    jumped: i64,
    pos: [f64; 3],
    record: [u8; proto::FULL_BYTES],
    short: [u8; proto::SHORT_BYTES],
    alive: bool,
    came: i64,
}

pub struct World {
    pub max: usize,
    per_address: usize,
    new_per_s: f64,
    new_tokens: f64,
    new_filled: i64,
    ceiling: f64,
    players: Vec<Player>,
    addresses: HashMap<String, usize>,
    budget: f64,
    filled: i64,
    pub sent: u64,
    pub held: u64,
    tick: u64,
    turn: usize,
    period: u64,
}

impl World {
    /// `ceiling`: the most ever sent, all players together, bytes a second. `new_per_s`: new connections a second, all
    /// together. `now`, here and below, is ms since the start.
    pub fn new(max: usize, per_address: usize, new_per_s: f64, ceiling: f64, period: u64) -> World {
        World {
            max,
            per_address,
            new_per_s,
            new_tokens: new_per_s * NEW_BURST,
            new_filled: 0,
            ceiling,
            players: Vec::new(),
            addresses: HashMap::new(),
            budget: ceiling,
            filled: 0,
            sent: 0,
            held: 0,
            tick: 0,
            turn: 0,
            period,
        }
    }

    pub fn count(&self) -> usize {
        self.players.len()
    }

    /// A new connection: its number, or why it is turned away.
    pub fn connect(&mut self, address: String, link: Link, now: i64) -> Result<u8, (u16, &'static str)> {
        self.new_tokens = (self.new_per_s * NEW_BURST).min(self.new_tokens + (now - self.new_filled) as f64 / 1000.0 * self.new_per_s);
        self.new_filled = now;
        if self.new_tokens < 1.0 {
            return Err((close::BUSY, "busy"));
        }
        self.new_tokens -= 1.0;
        let address = Some(address).filter(|a| !is_private(a));
        let open = address.as_ref().and_then(|a| self.addresses.get(a)).copied().unwrap_or(0);
        if open >= self.per_address {
            return Err((close::ADDRESS, "too many from this address"));
        }
        if self.players.len() >= self.max {
            return Err((close::FULL, "full"));
        }
        // (a number drawn by chance: it tells nothing about who, when or how many)
        let chance = RandomState::new();
        let mut tries = 0u64;
        let id = loop {
            tries += 1;
            let id = (chance.hash_one(tries) % 255) as u8 + 1;
            if !self.players.iter().any(|p| p.id == id) {
                break id;
            }
        };
        if let Some(a) = &address {
            self.addresses.insert(a.clone(), open + 1);
        }
        self.players.push(Player {
            id,
            address,
            link,
            look: None,
            look_at: 0,
            at: -1_000_000_000,
            sample: 0,
            stamp: 0,
            jumped: -1_000_000_000,
            pos: [0.0; 3],
            record: [0; proto::FULL_BYTES],
            short: [0; proto::SHORT_BYTES],
            alive: true,
            came: now,
        });
        Ok(id)
    }

    pub fn disconnect(&mut self, id: u8, now: i64) {
        let Some(i) = self.index(id) else { return };
        let p = self.players.remove(i);
        if let Some(a) = &p.address {
            if let Some(n) = self.addresses.get_mut(a) {
                *n = n.saturating_sub(1);
                if *n == 0 {
                    self.addresses.remove(a);
                }
            }
        }
        if p.look.is_some() {
            self.tell_others(id, Bytes::from(vec![proto::LEFT, id]), now);
        }
    }

    pub fn pong(&mut self, id: u8) {
        if let Some(i) = self.index(id) {
            self.players[i].alive = true;
        }
    }

    /// Connections that have gone quiet, and ones that never said hello; the others are asked for a sign of life.
    pub fn beat(&mut self, now: i64) {
        for p in &mut self.players {
            if !p.alive || (p.look.is_none() && now - p.came > 10_000) {
                p.link.kill.notify_one();
                continue;
            }
            p.alive = false;
            let _ = p.link.queue.send(Out::Ping);
        }
    }

    fn index(&self, id: u8) -> Option<usize> {
        self.players.iter().position(|p| p.id == id)
    }

    // (owing: who joins and leaves must be told, so those messages may run up to a second's worth into debt, which the
    // snapshots then wait out)
    fn spend(&mut self, bytes: usize, owing: f64, now: i64) -> bool {
        self.budget = self.ceiling.min(self.budget + (now - self.filled) as f64 / 1000.0 * self.ceiling);
        self.filled = now;
        if self.budget - (bytes as f64) < -owing {
            self.held += 1;
            return false;
        }
        self.budget -= bytes as f64;
        self.sent += bytes as u64;
        true
    }

    fn send(&mut self, i: usize, b: Bytes, now: i64) {
        if self.spend(b.len() + FRAMING, self.ceiling, now) {
            self.players[i].link.data(b);
        } else {
            self.players[i].link.close(close::BUSY, "busy");
        }
    }

    fn tell_others(&mut self, from: u8, b: Bytes, now: i64) {
        for i in 0..self.players.len() {
            if self.players[i].id != from && self.players[i].look.is_some() {
                self.send(i, b.clone(), now);
            }
        }
    }

    fn player_message(id: u8, look: &proto::Look) -> Bytes {
        let mut b = vec![proto::PLAYER, id];
        b.extend_from_slice(look);
        Bytes::from(b)
    }

    /// A hello of the right length and protocol.
    pub fn hello(&mut self, id: u8, m: &[u8], now: i64, seconds: f64) {
        let Some(i) = self.index(id) else { return };
        let look = match proto::hello(m) {
            proto::Hello::Good(look) => look,
            proto::Hello::Bad => return self.players[i].link.close(close::BAD, "bad hello"),
        };
        let first = self.players[i].look.is_none();
        // (a new look once in 3 s at most: each one is told to everybody)
        if !first && now - self.players[i].look_at < 3000 {
            return;
        }
        self.players[i].look_at = now;
        self.players[i].look = Some(look);
        if first {
            let mut w = vec![proto::WELCOME, proto::PROTO, id, self.max as u8, TICK_HZ];
            Sky::at(seconds).write(&mut w);
            self.send(i, Bytes::from(w), now);
            let others: Vec<Bytes> = self
                .players
                .iter()
                .filter(|q| q.id != id)
                .filter_map(|q| q.look.as_ref().map(|l| Self::player_message(q.id, l)))
                .collect();
            for b in others {
                self.send(i, b, now);
            }
        }
        self.tell_others(id, Self::player_message(id, &look), now);
    }

    /// A state of the right length.
    pub fn state(&mut self, id: u8, m: &[u8], now: i64) {
        let Some(i) = self.index(id) else { return };
        let p = &mut self.players[i];
        if p.look.is_none() {
            return;
        }
        let Some(s) = proto::state(m) else { return };
        let (lat, lon) = (s.lat.to_radians(), s.lon.to_radians());
        let c = lat.cos();
        let pos = [c * lon.cos(), lat.sin(), -c * lon.sin()];
        if p.at >= 0 {
            // further than it could have flown: a new start somewhere else, which may be done now and then only
            let far = distance(&pos, &p.pos);
            if far > MAX_SPEED * ((now - p.at) as f64 / 1000.0).max(0.2) + 300.0 {
                if now - p.jumped < 3000 {
                    return;
                }
                p.jumped = now;
            }
        }
        // the sample's time on the server's clock: the sender's own clock, moved by the least delay seen (let out
        // slowly, so a clock that runs a little off is followed). This keeps the others' motion even however the
        // packets arrive
        let mut t = now;
        if p.at >= 0 && now - p.at < 30_000 {
            t = p.sample + i64::from(s.stamp.wrapping_sub(p.stamp));
            let late = now - t;
            if !(0..=1000).contains(&late) {
                t = now;
            } else {
                t += late.min(2);
            }
        }
        p.stamp = s.stamp;
        p.sample = t;
        p.at = now;
        p.pos = pos;
        p.record[0] = id;
        p.record[1..].copy_from_slice(&s.bytes[1..]);
        p.record[1..3].copy_from_slice(&(t as u16).to_le_bytes());
        p.short = proto::short(&p.record, s.speed);
    }

    /// One tick: a packet for each player, and the sky when it changes.
    pub fn step(&mut self, now: i64, seconds: f64) {
        self.tick += 1;
        let tick = self.tick;
        // who is in the sky: heard of lately, or standing parked with the game put away
        let mut all = Vec::new();
        let mut list = Vec::new();
        for (i, p) in self.players.iter().enumerate() {
            if p.look.is_none() {
                continue;
            }
            all.push(i);
            if p.at < 0 {
                continue;
            }
            let flags = p.record[3];
            if flags & proto::F_HIDDEN != 0 {
                if flags & proto::F_GROUND == 0 {
                    continue;
                }
            } else if now - p.at > STALE {
                continue;
            }
            list.push(i);
        }
        // (from a new one each tick: when the ceiling is reached, everyone goes short alike)
        self.turn += 1;
        let mut near: Vec<(usize, f64)> = Vec::new();
        for n in 0..all.len() {
            let me = all[(n + self.turn) % all.len()];
            let waiting = self.players[me].link.waiting.load(Ordering::Relaxed);
            if waiting > SLOW {
                if waiting > DEAF {
                    self.players[me].link.kill.notify_one();
                }
                continue;
            }
            let mut out = vec![proto::SNAP, 0, 0, 0, 0, 0, 0];
            let mut shorts = Vec::new();
            let (mut full_count, mut short_count) = (0u8, 0u8);
            near.clear();
            let mine = &self.players[me];
            for &i in &list {
                if i == me {
                    continue;
                }
                let p = &self.players[i];
                // (before my own first place: everyone as far off)
                let d = if mine.at < 0 { f64::INFINITY } else { distance(&p.pos, &mine.pos) };
                if d < NEAR {
                    near.push((i, d));
                } else if d < MID {
                    if (tick + u64::from(p.id)).is_multiple_of(MID_EVERY) {
                        out.extend_from_slice(&p.record);
                        full_count += 1;
                    }
                } else if (tick + u64::from(p.id)).is_multiple_of(FAR_EVERY) {
                    shorts.extend_from_slice(&p.short);
                    short_count += 1;
                }
            }
            if near.len() > NEAR_MAX {
                near.sort_by(|a, b| a.1.total_cmp(&b.1));
            }
            for (k, &(i, _)) in near.iter().enumerate() {
                let p = &self.players[i];
                if k < NEAR_MAX || (tick + u64::from(p.id)).is_multiple_of(MID_EVERY) {
                    out.extend_from_slice(&p.record);
                    full_count += 1;
                }
            }
            if full_count == 0 && short_count == 0 {
                continue;
            }
            out.extend_from_slice(&shorts);
            debug_assert_eq!(out.len(), proto::SNAP_HEAD + usize::from(full_count) * proto::FULL_BYTES + shorts.len());
            out[1..5].copy_from_slice(&(now as u32).to_le_bytes());
            out[5] = full_count;
            out[6] = short_count;
            if !self.spend(out.len() + FRAMING, 0.0, now) {
                continue;
            }
            self.players[me].link.data(Bytes::from(out));
        }
        let sky = Sky::at(seconds);
        if sky.period != self.period {
            self.period = sky.period;
            let mut b = vec![proto::SKY];
            sky.write(&mut b);
            // (nobody's number is 0: to all)
            self.tell_others(0, Bytes::from(b), now);
        }
    }
}

fn distance(a: &[f64; 3], b: &[f64; 3]) -> f64 {
    ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt() * RADIUS
}

#[cfg(test)]
mod tests {
    use super::*;

    fn join(w: &mut World, k: usize) -> (u8, mpsc::UnboundedReceiver<Out>) {
        let (queue, rx) = mpsc::unbounded_channel();
        let link = Link { queue, waiting: Arc::default(), kill: Arc::default() };
        let Ok(id) = w.connect(format!("a{k}"), link, 0) else { panic!("turned away") };
        w.hello(id, &[proto::HELLO, proto::PROTO, 1, 2, 10, 0, 0, 0, 0, 0], 0, 0.0);
        (id, rx)
    }

    /// a state at `km` north of the equator, level and still
    fn at(km: f64) -> [u8; proto::STATE_BYTES] {
        let mut m = [0; proto::STATE_BYTES];
        m[0] = proto::STATE;
        m[3] = 3;
        let lat = (km * 1000.0 / RADIUS).to_degrees();
        m[4..8].copy_from_slice(&((lat * 1e7).round() as i32).to_le_bytes());
        m[12..14].copy_from_slice(&4400u16.to_le_bytes());
        m
    }

    fn last_snapshot(rx: &mut mpsc::UnboundedReceiver<Out>) -> Option<Bytes> {
        let mut found = None;
        while let Ok(out) = rx.try_recv() {
            if let Out::Data(b) = out {
                if b[0] == proto::SNAP {
                    found = Some(b);
                }
            }
        }
        found
    }

    #[test]
    fn a_private_address_is_nobodys_and_new_connections_come_gently() {
        let link = || {
            let (queue, _) = mpsc::unbounded_channel();
            Link { queue, waiting: Arc::default(), kill: Arc::default() }
        };
        let mut w = World::new(100, 4, 10.0, 2e6, 0);
        let public = (0..5).filter(|_| w.connect("203.0.113.7".into(), link(), 0).is_ok()).count();
        assert_eq!(public, 4);
        // (the gateway, and others like it: only the total counts. 35 of the burst of 40 are left)
        for a in ["10.0.2.100", "172.31.0.1", "192.168.1.1", "127.0.0.1", "::1", "fd00::2", "::ffff:10.0.0.1"] {
            assert!(is_private(a), "{a}");
        }
        assert!(!is_private("172.32.0.1") && !is_private("2001:db8::1") && !is_private("junk"));
        let come = (0..50).filter(|_| w.connect("10.0.2.100".into(), link(), 0).is_ok()).count();
        assert_eq!(come, 35);
        let later = (0..50).filter(|_| w.connect("10.0.2.100".into(), link(), 1000).is_ok()).count();
        assert_eq!(later, 10);
    }

    #[test]
    fn what_cannot_be_is_not_taken() {
        assert!(proto::state(&at(1.0)).is_some());
        assert!(proto::state(&at(1.0)[..27]).is_none());
        let mut fast = at(1.0);
        fast[20..22].copy_from_slice(&i16::MAX.to_le_bytes());
        assert!(proto::state(&fast).is_none());
        let mut lost = at(1.0);
        lost[4..8].copy_from_slice(&i32::MAX.to_le_bytes());
        assert!(proto::state(&lost).is_none());
        assert!(matches!(proto::hello(&[1, 1, 64, 0, 0, 0, 0, 0, 0, 0]), proto::Hello::Bad));
        assert!(matches!(proto::hello(&[1, 1]), proto::Hello::Bad));
    }

    #[test]
    fn near_ones_every_tick_far_ones_seldom_and_short() {
        let mut w = World::new(100, 4, 1000.0, 2e6, 0);
        let (me, mut rx) = join(&mut w, 0);
        let (near, _a) = join(&mut w, 1);
        let (far, _b) = join(&mut w, 2);
        for (id, km) in [(me, 0.0), (near, 1.0), (far, 40.0)] {
            w.state(id, &at(km), 10);
        }
        let (mut full, mut short) = (0, 0);
        for k in 0..FAR_EVERY {
            w.step(20 + k as i64, 0.0);
            let Some(b) = last_snapshot(&mut rx) else { panic!("nothing sent") };
            full += u32::from(b[5]);
            short += u32::from(b[6]);
        }
        assert_eq!((full, short), (FAR_EVERY as u32, 1));
    }

    #[test]
    fn at_most_so_many_near_ones_every_tick_and_a_jump_only_now_and_then() {
        let mut w = World::new(100, 4, 1000.0, 2e6, 0);
        let (me, mut rx) = join(&mut w, 0);
        w.state(me, &at(0.0), 10);
        let mut keep = Vec::new();
        for k in 1..=40 {
            let (id, r) = join(&mut w, k);
            w.state(id, &at(k as f64 * 0.05), 10);
            keep.push(r);
        }
        w.step(20, 0.0);
        let Some(b) = last_snapshot(&mut rx) else { panic!("nothing sent") };
        let extra = usize::from(b[5]) - NEAR_MAX;
        assert!(extra < 8, "the farthest eight are told every third tick, not {extra} more");

        w.state(me, &at(500.0), 20);
        w.state(me, &at(0.0), 30);
        let i = w.index(me).unwrap();
        assert!(distance(&w.players[i].pos, &[1.0, 0.0, 0.0]) > 400_000.0, "the jump back came too soon");
    }
}
