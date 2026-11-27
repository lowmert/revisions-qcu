/**
 * Génère les icônes de l'app dans public/ (sans aucune dépendance) :
 *   icon-192.png, icon-512.png          (icône standard, coins arrondis)
 *   icon-maskable-512.png               (Android : fond plein, dessin dans la zone de sécurité)
 *   apple-touch-icon.png (180 × 180)    (iPhone : fond plein, iOS arrondit lui-même)
 *   favicon.svg
 * Lancer avec : npm run icons
 *
 * Dessin : une fiche blanche avec une question et trois propositions, dont une cochée en vert.
 * Chaque pixel est échantillonné 4 × 4 fois pour lisser les bords.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
mkdirSync(OUT, { recursive: true });

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const C = {
  bgTop: hex('#6366f1'),
  bgBottom: hex('#4338ca'),
  card: hex('#ffffff'),
  ink: hex('#312e81'),
  line: hex('#e0e7ff'),
  dot: hex('#c7d2fe'),
  good: hex('#16a34a'),
  goodLine: hex('#bbf7d0'),
  white: hex('#ffffff'),
};

/* ---------- formes (distance signée : négative à l'intérieur) ---------- */
const roundRect = (px, py, cx, cy, hw, hh, r) => {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const circle = (px, py, cx, cy, r) => Math.hypot(px - cx, py - cy) - r;
const segment = (px, py, ax, ay, bx, by, r) => {
  const pax = px - ax, pay = py - ay, bax = bx - ax, bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
};

/**
 * Couleur d'un point (coordonnées 0–1). `scale` réduit le dessin autour du centre
 * (icône maskable), `rounded` arrondit le fond (icône standard).
 */
function sample(x, y, { scale, rounded }) {
  // Fond
  if (rounded && roundRect(x, y, 0.5, 0.5, 0.5, 0.5, 0.22) > 0) return null; // transparent
  const t = y;
  let col = C.bgTop.map((v, i) => v + (C.bgBottom[i] - v) * t);

  // Dessin, centré et mis à l'échelle
  const u = 0.5 + (x - 0.5) / scale;
  const v = 0.5 + (y - 0.5) / scale;
  const shapes = [
    [roundRect(u, v, 0.5, 0.5, 0.3, 0.33, 0.06), C.card],
    [roundRect(u, v, 0.45, 0.29, 0.17, 0.032, 0.032), C.ink],
    // proposition 1
    [circle(u, v, 0.32, 0.45, 0.04), C.dot],
    [roundRect(u, v, 0.56, 0.45, 0.16, 0.026, 0.026), C.line],
    // proposition 2 (bonne réponse)
    [roundRect(u, v, 0.56, 0.58, 0.16, 0.026, 0.026), C.goodLine],
    [circle(u, v, 0.32, 0.58, 0.052), C.good],
    [Math.min(segment(u, v, 0.296, 0.582, 0.314, 0.6, 0.011), segment(u, v, 0.314, 0.6, 0.346, 0.562, 0.011)), C.white],
    // proposition 3
    [circle(u, v, 0.32, 0.71, 0.04), C.dot],
    [roundRect(u, v, 0.56, 0.71, 0.16, 0.026, 0.026), C.line],
  ];
  for (const [d, c] of shapes) if (d <= 0) col = c;
  return col;
}

function render(size, opts) {
  const SS = 4;
  const rgba = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = sample((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, opts);
          if (!c) continue;
          r += c[0]; g += c[1]; b += c[2]; a++;
        }
      }
      const i = (py * size + px) * 4;
      if (a) {
        rgba[i] = Math.round(r / a);
        rgba[i + 1] = Math.round(g / a);
        rgba[i + 2] = Math.round(b / a);
      }
      rgba[i + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  return encodePng(size, size, rgba);
}

/* ---------- encodeur PNG minimal ---------- */
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // 8 bits par canal
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0; // pas de filtre
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const files = [
  ['icon-192.png', 192, { scale: 1, rounded: true }],
  ['icon-512.png', 512, { scale: 1, rounded: true }],
  ['icon-maskable-512.png', 512, { scale: 0.78, rounded: false }],
  ['apple-touch-icon.png', 180, { scale: 0.92, rounded: false }],
];
for (const [name, size, opts] of files) {
  writeFileSync(join(OUT, name), render(size, opts));
  console.log(`✓ public/${name}`);
}

writeFileSync(
  join(OUT, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6366f1"/><stop offset="1" stop-color="#4338ca"/></linearGradient></defs>
  <rect width="100" height="100" rx="22" fill="url(#g)"/>
  <rect x="20" y="17" width="60" height="66" rx="6" fill="#fff"/>
  <rect x="28" y="25.8" width="34" height="6.4" rx="3.2" fill="#312e81"/>
  <circle cx="32" cy="45" r="4" fill="#c7d2fe"/><rect x="40" y="42.4" width="32" height="5.2" rx="2.6" fill="#e0e7ff"/>
  <rect x="40" y="55.4" width="32" height="5.2" rx="2.6" fill="#bbf7d0"/><circle cx="32" cy="58" r="5.2" fill="#16a34a"/>
  <path d="M29.6 58.2 31.4 60 34.6 56.2" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="32" cy="71" r="4" fill="#c7d2fe"/><rect x="40" y="68.4" width="32" height="5.2" rx="2.6" fill="#e0e7ff"/>
</svg>
`,
);
console.log('✓ public/favicon.svg');
