// ---------- challenges: the medals ----------
// Little medals of our own, drawn here: a two-tone ribbon, a rim, and on the disc a small aeroplane seen from above.
const TONES = { bronze: ["#f0b98a", "#b5733c", "#7a4520"], silver: ["#ffffff", "#c3ced9", "#788594"], gold: ["#fff0ae", "#ffc935", "#a9780c"] };
let n = 0;
// m: "bronze", "silver", "gold" or "" (not won: a faint outline)
export function medalSvg(m, size = 22) {
    const s = document.createElement("span"), id = `md${n++}`, t = TONES[m];
    s.className = "medal";
    s.style.width = `${size}px`; s.style.height = `${size * 1.25}px`;
    s.title = m ? `${m[0].toUpperCase()}${m.slice(1)} medal` : "No medal yet";
    const disc = t
        ? `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t[0]}"/><stop offset=".55" stop-color="${t[1]}"/><stop offset="1" stop-color="${t[2]}"/></linearGradient><path d="M6 0h5l3 12-4 2z" fill="#2f7fc1"/><path d="M18 0h-5l-3 12 4 2z" fill="#e0574a"/><circle cx="12" cy="19" r="10" fill="url(#${id})" stroke="${t[2]}" stroke-width="1"/><circle cx="12" cy="19" r="7.4" fill="none" stroke="${t[0]}" stroke-width=".8" opacity=".8"/><path d="M12 13.4c.8 0 1.1.8 1.1 1.7v2.1l4.6 2.2v1.3l-4.6-1v2.5l1.5 1.2v1l-2.6-.7-2.6.7v-1l1.5-1.2v-2.5l-4.6 1v-1.3l4.6-2.2v-2.1c0-.9.3-1.7 1.1-1.7z" fill="${t[2]}"/>`
        : `<circle cx="12" cy="19" r="9.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 2.4" opacity=".45"/>`;
    s.innerHTML = `<svg viewBox="0 0 24 30" aria-hidden="true" focusable="false">${disc}</svg>`;
    return s;
}
