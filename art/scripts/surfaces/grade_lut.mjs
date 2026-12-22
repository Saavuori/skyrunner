// Writes the camera's grade (src/render/grade.js) as the strip Unity reads: art/export/quest/surfaces/grade_lut_32.png,
// 1024 × 32. Run it after changing GRADE in src/data/surfaces.js:   node art/scripts/surfaces/grade_lut.mjs
import { writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import { GRADE } from "../../../src/data/surfaces.js";
import { gradeStrip } from "../../../src/render/grade.js";
const N = GRADE.size, W = N * N, px = gradeStrip(), raw = Buffer.alloc((W * 3 + 1) * N);
for (let y = 0; y < N; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) raw[y * (W * 3 + 1) + 1 + x * 3 + c] = px[(y * W + x) * 4 + c];
const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(data.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([l, b, c]); };
const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(N, 4); head[8] = 8; head[9] = 2;
writeFileSync(new URL(`../../export/quest/surfaces/grade_lut_${N}.png`, import.meta.url), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
