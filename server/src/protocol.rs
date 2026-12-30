//! The bytes of the game's `src/net/protocol.js`, and what is checked in them. Little-endian.

pub const PROTO: u8 = 1;
pub const HELLO: u8 = 1;
pub const STATE: u8 = 2;
pub const WELCOME: u8 = 10;
pub const PLAYER: u8 = 11;
pub const LEFT: u8 = 12;
pub const SNAP: u8 = 13;
pub const SKY: u8 = 14;

/// Why a connection is closed.
pub mod close {
    pub const TOO_BIG: u16 = 1009;
    pub const BUSY: u16 = 1013;
    pub const FULL: u16 = 4001;
    pub const OLD: u16 = 4002;
    pub const BAD: u16 = 4003;
    pub const ADDRESS: u16 = 4005;
}

pub const HELLO_BYTES: usize = 10;
pub const STATE_BYTES: usize = 28;
pub const FULL_BYTES: usize = 28;
pub const SHORT_BYTES: usize = 16;
pub const SNAP_HEAD: usize = 7;
pub const F_GROUND: u8 = 4;
pub const F_HIDDEN: u8 = 16;
/// Any aircraft number below this is relayed: a new aircraft needs no new server.
const PLANES: u8 = 32;
const NAME: [u8; 3] = [64, 64, 100];
const MAX_SPEED: f64 = 400.0;

/// What a hello tells: the name's three numbers, the aircraft and the upgrades, as they are passed on.
pub type Look = [u8; 8];

pub enum Hello {
    Good(Look),
    Bad,
}

/// `m` must be `HELLO_BYTES` long.
pub fn hello(m: &[u8]) -> Hello {
    let Some(look) = m.get(2..HELLO_BYTES).and_then(|s| Look::try_from(s).ok()) else {
        return Hello::Bad;
    };
    if look[0] >= NAME[0] || look[1] >= NAME[1] || look[2] >= NAME[2] || look[3] >= PLANES {
        return Hello::Bad;
    }
    Hello::Good(look)
}

/// A state that may be believed.
pub struct State {
    pub bytes: [u8; STATE_BYTES],
    /// degrees
    pub lat: f64,
    pub lon: f64,
    /// m/s
    pub speed: f64,
    /// the sender's own clock, ms, cut to 16 bits
    pub stamp: u16,
}

/// `None` for a message of another length, or a place or speed that cannot be.
pub fn state(m: &[u8]) -> Option<State> {
    let b: [u8; STATE_BYTES] = m.try_into().ok()?;
    let i16_at = |at: usize| f64::from(i16::from_le_bytes([b[at], b[at + 1]]));
    let i32_at = |at: usize| f64::from(i32::from_le_bytes([b[at], b[at + 1], b[at + 2], b[at + 3]]));
    let lat = i32_at(4) / 1e7;
    let lon = i32_at(8) / 1e7;
    let alt = f64::from(u16::from_le_bytes([b[12], b[13]])) / 4.0 - 1000.0;
    let speed = (i16_at(20).powi(2) + i16_at(22).powi(2) + i16_at(24).powi(2)).sqrt() / 50.0;
    if lat.abs() > 90.0 || lon.abs() > 180.0 || alt > 13000.0 || speed > MAX_SPEED {
        return None;
    }
    Some(State { bytes: b, lat, lon, speed, stamp: u16::from_le_bytes([b[1], b[2]]) })
}

/// The short form of a full record (id and state), for a far player: place, the nose's heading and the speed.
pub fn short(full: &[u8; FULL_BYTES], speed: f64) -> [u8; SHORT_BYTES] {
    let mut s = [0; SHORT_BYTES];
    s[..14].copy_from_slice(&full[..14]);
    // the attitude: three of its four numbers, and which was left out
    let big = usize::from(full[3] & 3);
    let mut q = [0.0f64; 4];
    let mut sum = 0.0;
    let mut at = 14;
    for (i, v) in q.iter_mut().enumerate() {
        if i == big {
            continue;
        }
        *v = f64::from(i16::from_le_bytes([full[at], full[at + 1]])) / 32767.0 * std::f64::consts::FRAC_1_SQRT_2;
        sum += *v * *v;
        at += 2;
    }
    q[big] = (1.0 - sum).max(0.0).sqrt();
    // (the nose points along -z turned by the attitude; heading east of north)
    let fx = -2.0 * (q[0] * q[2] + q[3] * q[1]);
    let fz = -(1.0 - 2.0 * (q[0] * q[0] + q[1] * q[1]));
    s[14] = ((round(fx.atan2(-fz) / std::f64::consts::TAU * 256.0) as i64) & 255) as u8;
    s[15] = round(speed / 2.0).min(255.0) as u8;
    s
}

/// Halves go up, as the game's own rounding does.
fn round(v: f64) -> f64 {
    (v + 0.5).floor()
}

/// The shared sky: the same for all, from the time of day alone.
pub struct Sky {
    pub period: u64,
    hour: f32,
    kind: u8,
    seed: u32,
    from: u16,
    spd: u8,
}

impl Sky {
    /// `seconds` since 1970
    pub fn at(seconds: f64) -> Sky {
        let period = (seconds / 1200.0).floor() as u64;
        let mut h = (period as u32 ^ 0x5bf0_3635).wrapping_mul(0x85eb_ca6b);
        h = (h ^ (h >> 13)).wrapping_mul(0xc2b2_ae35);
        h ^= h >> 16;
        let r = f64::from(h % 100) / 100.0;
        let kind = if r < 0.45 { 0 } else if r < 0.65 { 1 } else if r < 0.87 { 2 } else { 3 };
        Sky {
            period,
            hour: ((seconds / 300.0) % 24.0) as f32,
            kind,
            seed: h % 1_000_000_000,
            from: ((h >> 7) % 360) as u16,
            spd: ((h >> 17) % 70) as u8,
        }
    }

    pub fn write(&self, out: &mut Vec<u8>) {
        out.extend_from_slice(&self.hour.to_le_bytes());
        out.push(self.kind);
        out.extend_from_slice(&self.seed.to_le_bytes());
        out.extend_from_slice(&self.from.to_le_bytes());
        out.push(self.spd);
    }
}
