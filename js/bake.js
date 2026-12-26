// Texturas das bolas, geradas por código: nada é baixado.
// Cada textura é calculada ponto a ponto na superfície da esfera (direção x,y,z),
// então costuras, gomos e furos não distorcem perto dos polos.
// Este arquivo só faz contas (sem DOM, sem three), para poder rodar em Web Workers.

const TAU = Math.PI * 2;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sm = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function ihash(x, y, z) {
  let h = (Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const a = ihash(ix, iy, iz), b = ihash(ix + 1, iy, iz), c = ihash(ix, iy + 1, iz), d = ihash(ix + 1, iy + 1, iz);
  const e = ihash(ix, iy, iz + 1), f = ihash(ix + 1, iy, iz + 1), g = ihash(ix, iy + 1, iz + 1), h = ihash(ix + 1, iy + 1, iz + 1);
  return mix(mix(mix(a, b, fx), mix(c, d, fx), fy), mix(mix(e, f, fx), mix(g, h, fx), fy), fz);
}

function fbm(x, y, z, oct) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x, y, z); n += a; x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; z = z * 2.03 + 3.1; a *= 0.5; }
  return s / n;
}

// Distância até o ponto de célula mais próximo (ruído celular): dá o granulado do couro.
function worley(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let best = 9;
  for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const cx = ix + dx, cy = iy + dy, cz = iz + dz;
    const px = cx + ihash(cx, cy, cz) - x, py = cy + ihash(cy + 31, cz + 17, cx + 101) - y, pz = cz + ihash(cz + 59, cx + 73, cy + 11) - z;
    const d = px * px + py * py + pz * pz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

const toCanvas = (data, w, h) => ({ data, w, h }); // pixels crus; o canvas é criado na página

// Converte o relevo (altura 0..1) em mapa de normais. depth = profundidade real do relevo,
// em fração do raio da bola, então o resultado não depende da resolução da tela.
function normalCanvas(hgt, w, h, depth) {
  const out = new Uint8ClampedArray(w * h * 4);
  const dsN = Math.PI / h;
  for (let j = 0; j < h; j++) {
    const st = Math.max(0.07, Math.sin((j + 0.5) / h * Math.PI));
    const dsE = TAU * st / w;
    const ju = Math.max(j - 1, 0) * w, jd = Math.min(j + 1, h - 1) * w, jw = j * w;
    for (let i = 0; i < w; i++) {
      const il = (i + w - 1) % w, ir = (i + 1) % w;
      const nx = -(hgt[jw + ir] - hgt[jw + il]) / (2 * dsE) * depth;
      const ny = -(hgt[ju + i] - hgt[jd + i]) / (2 * dsN) * depth;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const k = (jw + i) * 4;
      out[k] = (nx * inv * 0.5 + 0.5) * 255; out[k + 1] = (ny * inv * 0.5 + 0.5) * 255; out[k + 2] = (inv * 0.5 + 0.5) * 255; out[k + 3] = 255;
    }
  }
  return toCanvas(out, w, h);
}

// shade(x, y, z, o, i, j): escreve cor em o[0..2], altura em o[3], rugosidade em o[4].
function bake(w, h, shade, opts = {}) {
  const col = new Uint8ClampedArray(w * h * 4);
  const hgt = opts.relief ? new Float32Array(w * h) : null;
  const rgh = opts.rough ? new Uint8ClampedArray(w * h * 4) : null;
  const o = [0, 0, 0, 0.5, 0.5];
  for (let j = 0; j < h; j++) {
    const th = (j + 0.5) / h * Math.PI, st = Math.sin(th), y = Math.cos(th);
    for (let i = 0; i < w; i++) {
      const ph = (i + 0.5) / w * TAU;
      o[3] = 0.5; o[4] = 0.5;
      shade(-Math.cos(ph) * st, y, Math.sin(ph) * st, o, i, j);
      const k = (j * w + i) * 4;
      col[k] = o[0] * 255; col[k + 1] = o[1] * 255; col[k + 2] = o[2] * 255; col[k + 3] = 255;
      if (hgt) hgt[j * w + i] = o[3];
      if (rgh) { const r = o[4] * 255; rgh[k] = r; rgh[k + 1] = r; rgh[k + 2] = r; rgh[k + 3] = 255; }
    }
  }
  const out = { color: toCanvas(col, w, h) };
  if (hgt) out.normal = normalCanvas(hgt, w, h, opts.relief);
  if (rgh) out.rough = toCanvas(rgh, w, h);
  return out;
}

// Costura em "oito" das bolas de tênis e beisebol: curva fechada sobre a esfera.
// Guarda, para cada pixel, distância até a costura e posição ao longo dela.
let seamCache = null;
function seamField() {
  if (seamCache) return seamCache;
  const w = 512, h = 256;
  const a = 0.74, b = 1 - a, c = 2 * Math.sqrt(a * b);
  const N = 1440, STEP = 12;
  const P = new Float32Array(N * 3), arc = new Float32Array(N);
  let L = 0;
  for (let k = 0; k < N; k++) {
    const t = k / N * TAU;
    P[k * 3] = a * Math.cos(t) + b * Math.cos(3 * t);
    P[k * 3 + 1] = a * Math.sin(t) - b * Math.sin(3 * t);
    P[k * 3 + 2] = c * Math.sin(2 * t);
    const tx = -a * Math.sin(t) - 3 * b * Math.sin(3 * t), ty = a * Math.cos(t) - 3 * b * Math.cos(3 * t), tz = 2 * c * Math.cos(2 * t);
    arc[k] = L; L += Math.hypot(tx, ty, tz) * TAU / N;
  }
  const dist = new Float32Array(w * h), pos = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    const th = (j + 0.5) / h * Math.PI, st = Math.sin(th), y = Math.cos(th);
    for (let i = 0; i < w; i++) {
      const ph = (i + 0.5) / w * TAU, x = -Math.cos(ph) * st, z = Math.sin(ph) * st;
      let best = -2, bk = 0;
      for (let k = 0; k < N; k += STEP) {
        const d = x * P[k * 3] + y * P[k * 3 + 1] + z * P[k * 3 + 2];
        if (d > best) { best = d; bk = k; }
      }
      for (let q = bk - STEP + 1; q < bk + STEP; q++) {
        const k = (q + N) % N;
        const d = x * P[k * 3] + y * P[k * 3 + 1] + z * P[k * 3 + 2];
        if (d > best) { best = d; bk = k; }
      }
      dist[j * w + i] = Math.acos(Math.min(1, best));
      pos[j * w + i] = arc[bk] / L;
    }
  }
  // Leitura interpolada para texturas de 1024 x 512. o[0] = distância, o[1] = posição ao longo da costura.
  const o = [0, 0];
  const sample = (i, j) => {
    const fx = (i + 0.5) / 2 - 0.5, fy = Math.max(0, Math.min(h - 1, (j + 0.5) / 2 - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const xa = (x0 + w) % w, xb = (x0 + 1) % w, ya = y0 * w, yb = Math.min(h - 1, y0 + 1) * w;
    o[0] = mix(mix(dist[ya + xa], dist[ya + xb], tx), mix(dist[yb + xa], dist[yb + xb], tx), ty);
    const p0 = pos[ya + xa];
    const un = (p) => (p - p0 > 0.5 ? p - 1 : p - p0 < -0.5 ? p + 1 : p); // a posição dá a volta de 1 para 0
    o[1] = mix(mix(p0, un(pos[ya + xb]), tx), mix(un(pos[yb + xa]), un(pos[yb + xb]), tx), ty);
    return o;
  };
  seamCache = { sample, length: L };
  return seamCache;
}

// ---------------------------------------------------------------- as 11 bolas

function texMarble() {
  return bake(512, 256, (x, y, z, o) => {
    const n = fbm(x * 2.2 + 5, y * 2.2, z * 2.2, 3);
    const tw = Math.atan2(z, x) * 3 + y * 4.2 + n * 2.2;
    const k = sm(0.3, 0.72, Math.abs(Math.sin(tw))) * sm(0.99, 0.6, Math.abs(y));
    const band = ((Math.floor(tw / Math.PI) % 3) + 3) % 3;
    const g = 0.3 + 0.7 * n;
    const r0 = 0.02 + 0.08 * g, g0 = 0.20 + 0.45 * g, b0 = 0.28 + 0.44 * g;
    const vr = band === 0 ? 0.95 : band === 1 ? 1.0 : 0.96, vg = band === 0 ? 0.16 : band === 1 ? 0.78 : 0.97, vb = band === 0 ? 0.12 : band === 1 ? 0.10 : 0.94;
    o[0] = mix(r0, vr, k); o[1] = mix(g0, vg, k); o[2] = mix(b0, vb, k);
  });
}

function texPingPong() {
  return bake(512, 256, (x, y, z, o) => {
    const n = fbm(x * 3, y * 3, z * 3, 2);
    const seam = 1 - sm(0.004, 0.014, Math.abs(z));
    const c = 1 - 0.06 * n - 0.14 * seam;
    o[0] = 1.0 * c; o[1] = 0.47 * c; o[2] = 0.05 * c; o[3] = 0.5 - 0.5 * seam;
  }, { relief: 0.004 });
}

function texGolf() {
  const N = 362, pts = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), p = i * 2.399963229728653;
    pts[i * 3] = r * Math.cos(p); pts[i * 3 + 1] = y; pts[i * 3 + 2] = r * Math.sin(p);
  }
  const RHO = 0.084, BAND = 0.13;
  return bake(1024, 512, (x, y, z, o) => {
    const i0 = Math.max(0, Math.floor((1 - (y + BAND)) * N / 2)), i1 = Math.min(N - 1, Math.ceil((1 - (y - BAND)) * N / 2));
    let best = -2;
    for (let i = i0; i <= i1; i++) { const d = x * pts[i * 3] + y * pts[i * 3 + 1] + z * pts[i * 3 + 2]; if (d > best) best = d; }
    const hh = sm(0.0, 1.0, Math.acos(Math.min(1, best)) / RHO);
    const c = 0.86 + 0.10 * hh;
    o[0] = 0.97 * c; o[1] = 0.97 * c; o[2] = 0.95 * c; o[3] = hh;
  }, { relief: 0.026 });
}

function texEight() {
  return bake(1024, 512, (x, y, z, o) => {
    const k = sm(0.9165, 0.9230, Math.abs(z));
    o[0] = mix(0.012, 0.965, k); o[1] = mix(0.012, 0.955, k); o[2] = mix(0.015, 0.92, k);
  });
}

function texTennis() {
  const F = seamField();
  return bake(1024, 512, (x, y, z, o, i, j) => {
    const seam = 1 - sm(0.026, 0.038, F.sample(i, j)[0]);
    const fuzz = vnoise(x * 70, y * 70, z * 70) * 0.55 + vnoise(x * 160, y * 160, z * 160) * 0.45;
    const c = 0.84 + 0.14 * fbm(x * 4, y * 4, z * 4, 3) - 0.08 * (1 - fuzz);
    const rb = 0.90 + 0.08 * fuzz;
    o[0] = mix(0.76 * c, 0.93 * rb, seam); o[1] = mix(0.89 * c, 0.94 * rb, seam); o[2] = mix(0.15 * c, 0.86 * rb, seam);
    o[3] = mix(0.5 + 0.5 * fuzz, 0.2, seam);
  }, { relief: 0.016 });
}

function texBaseball() {
  const F = seamField();
  const STITCHES = Math.round(F.length / 0.084);
  return bake(1024, 512, (x, y, z, o, i, j) => {
    const sf = F.sample(i, j), d = sf[0];
    const grain = vnoise(x * 90, y * 90, z * 90) * 0.5 + vnoise(x * 210, y * 210, z * 210) * 0.5;
    const dirt = fbm(x * 2.4 + 9, y * 2.4, z * 2.4 + 4, 4);
    const stain = sm(0.55, 0.8, dirt) * 0.4;
    let r = mix(0.95, 0.80, stain) * (0.93 + 0.07 * grain), g = mix(0.93, 0.72, stain) * (0.93 + 0.07 * grain), b = mix(0.88, 0.58, stain) * (0.93 + 0.07 * grain);
    const line = 1 - sm(0.003, 0.009, d);
    const band = sm(0.009, 0.015, d) * (1 - sm(0.064, 0.072, d));
    let ph = sf[1] * STITCHES - (d / 0.07) * 0.6; ph -= Math.floor(ph);
    const thread = (1 - sm(0.10, 0.18, Math.abs(ph - 0.5))) * band;
    r = mix(r, 0.74, thread); g = mix(g, 0.07, thread); b = mix(b, 0.10, thread);
    r = mix(r, 0.45, line * 0.7); g = mix(g, 0.42, line * 0.7); b = mix(b, 0.38, line * 0.7);
    o[0] = r; o[1] = g; o[2] = b;
    o[3] = 0.42 + 0.08 * grain + 0.4 * thread - 0.3 * line - 0.12 * (1 - sm(0, 0.07, d));
  }, { relief: 0.02 });
}

function texVolley() {
  return bake(1024, 512, (x, y, z, o) => {
    const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
    let u, v;
    if (az >= ax && az >= ay) { u = y / az; v = x / az; }
    else if (ax >= ay) { u = z / ax; v = y / ax; }
    else { u = x / ay; v = z / ay; }
    u = Math.atan(u) * 4 / Math.PI; v = Math.atan(v) * 4 / Math.PI;
    const su = (u + 1) * 1.5, k = Math.min(2, Math.floor(su)), fu = su - k;
    const edge = Math.min(Math.min(fu, 1 - fu) * (2 / 3), 1 - Math.abs(v)) * 0.785;
    const groove = 1 - sm(0.004, 0.013, edge), puff = sm(0, 0.10, edge);
    const micro = vnoise(x * 130, y * 130, z * 130);
    const c = (0.93 + 0.07 * micro) * (1 - 0.8 * groove);
    const cr = k === 0 ? 0.98 : k === 1 ? 0.95 : 0.05, cg = k === 0 ? 0.78 : k === 1 ? 0.95 : 0.22, cb = k === 0 ? 0.06 : k === 1 ? 0.93 : 0.60;
    o[0] = cr * c; o[1] = cg * c; o[2] = cb * c;
    o[3] = 0.25 + 0.6 * puff + 0.06 * micro - 0.25 * groove;
  }, { relief: 0.03 });
}

function texSoccer() {
  const PHI = (1 + Math.sqrt(5)) / 2, n = [];
  const add = (x, y, z, hh) => { const l = Math.hypot(x, y, z); n.push(x / l / hh, y / l / hh, z / l / hh); };
  const HP = 0.9391, HH = 0.9149; // distância das faces ao centro (pentágono, hexágono) no icosaedro truncado
  for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) { add(0, s1, s2 * PHI, HP); add(s1, s2 * PHI, 0, HP); add(s1 * PHI, 0, s2, HP); }
  for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
    for (const s3 of [-1, 1]) add(s1, s2, s3, HH);
    add(0, s1 / PHI, s2 * PHI, HH); add(s1 / PHI, s2 * PHI, 0, HH); add(s1 * PHI, 0, s2 / PHI, HH);
  }
  return bake(1024, 512, (x, y, z, o) => {
    let s1 = -9, s2 = -9, k1 = 0;
    for (let k = 0; k < 32; k++) {
      const s = x * n[k * 3] + y * n[k * 3 + 1] + z * n[k * 3 + 2];
      if (s > s1) { s2 = s1; s1 = s; k1 = k; } else if (s > s2) s2 = s;
    }
    const e = s1 - s2, groove = 1 - sm(0.005, 0.018, e), puff = sm(0, 0.12, e);
    const micro = vnoise(x * 170, y * 170, z * 170);
    const base = k1 < 12 ? 0.04 : 0.955;
    const c = mix(base * (0.95 + 0.05 * micro), 0.11, groove * 0.85);
    o[0] = c; o[1] = c; o[2] = c * (k1 < 12 ? 1.1 : 0.985);
    o[3] = 0.2 + 0.7 * puff + 0.05 * micro - 0.2 * groove;
  }, { relief: 0.034 });
}

function texBasket() {
  return bake(1024, 512, (x, y, z, o) => {
    const f = 0.45 + 0.17 * Math.cos(2 * Math.atan2(z, y));
    const d = Math.min(Math.abs(Math.asin(x)), Math.abs(Math.asin(y)), Math.abs(Math.asin(Math.abs(x)) - Math.asin(f)));
    const chan = 1 - sm(0.019, 0.031, d);
    const dome = 1 - sm(0.0, 0.58, worley(x * 25, y * 25, z * 25));
    const tone = fbm(x * 3, y * 3 + 7, z * 3, 3);
    const c = (0.78 + 0.28 * tone) * (0.80 + 0.20 * dome);
    o[0] = mix(0.86 * c, 0.045, chan); o[1] = mix(0.35 * c, 0.04, chan); o[2] = mix(0.09 * c, 0.035, chan);
    o[3] = mix(0.42 + 0.58 * dome, 0.0, chan);
  }, { relief: 0.02 });
}

function texBowling() {
  const holes = [[-0.17, 0.20, 1, 0.10], [0.17, 0.20, 1, 0.10], [0, -0.30, 1, 0.118]].map(([x, y, z, r]) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l, r]; });
  return bake(1024, 512, (x, y, z, o) => {
    const q1 = fbm(x * 1.4 + 3.1, y * 1.4 + 1.7, z * 1.4 + 9.2, 2), q2 = fbm(x * 1.4 + 7.3, y * 1.4 + 4.1, z * 1.4 + 2.8, 2);
    const v = fbm(x * 1.7 + 3.2 * q1, y * 1.7 + 3.2 * q2, z * 1.7 + 3.2 * (q1 - q2), 4);
    const t = sm(0.3, 0.7, v);
    let r, g, b;
    if (t < 0.5) { const k = t * 2; r = mix(0.02, 0.33, k); g = mix(0.03, 0.06, k); b = mix(0.20, 0.56, k); }
    else { const k = (t - 0.5) * 2; r = mix(0.33, 0.90, k); g = mix(0.06, 0.13, k); b = mix(0.56, 0.46, k); }
    const vein = (1 - sm(0.0, 0.03, Math.abs(v - 0.5))) * 0.75;
    r = mix(r, 0.96, vein); g = mix(g, 0.80, vein); b = mix(b, 1.0, vein);
    let hgt = 0.5, rough = 0.07;
    for (const hl of holes) {
      const ang = Math.acos(Math.min(1, x * hl[0] + y * hl[1] + z * hl[2]));
      if (ang > hl[3] + 0.02) continue;
      const inside = 1 - sm(hl[3] - 0.008, hl[3] + 0.004, ang);
      const wall = sm(-0.1, 0.9, -(y - hl[1]) / hl[3]) * sm(0.4, 0.95, ang / hl[3]);
      r = mix(r, mix(0.006, 0.11, wall), inside); g = mix(g, mix(0.006, 0.09, wall), inside); b = mix(b, mix(0.01, 0.15, wall), inside);
      hgt = mix(hgt, 0.0, inside); rough = mix(rough, 0.9, inside);
    }
    o[0] = r; o[1] = g; o[2] = b; o[3] = hgt; o[4] = rough;
  }, { relief: 0.03, rough: true });
}

function texDisco() {
  const ROWS = 24, D = 0.045;
  return bake(1024, 512, (x, y, z, o) => {
    const th = Math.acos(Math.max(-1, Math.min(1, y)));
    const fr = th / Math.PI * ROWS, row = Math.min(ROWS - 1, Math.floor(fr)), fv = fr - row;
    const sth = Math.sin((row + 0.5) / ROWS * Math.PI);
    const M = Math.max(4, Math.round(2 * ROWS * sth));
    let ph = Math.atan2(z, -x); if (ph < 0) ph += TAU;
    const cu = ph / TAU * M + (row % 2) * 0.5, fl = Math.floor(cu), col = fl % M, fu = cu - fl;
    const r1 = ihash(col, row, 11), r2 = ihash(col, row, 23), r3 = ihash(col, row, 37);
    const gap = 1 - sm(0.03, 0.075, Math.min(fu, 1 - fu, fv, 1 - fv));
    // espelho plano: compensa a curvatura da esfera dentro do ladrilho e inclina cada um um pouco
    const du = (fu - 0.5) * TAU * sth / M, dv = (fv - 0.5) * Math.PI / ROWS;
    const hAbs = (r1 - 0.5) * 0.16 * du + (r2 - 0.5) * 0.16 * dv - (du * du + dv * dv) / 2;
    const br = 0.80 + 0.2 * r3;
    const tr = r3 > 0.93 ? 1.0 : 0.93, tb = r3 < 0.07 ? 1.0 : 0.96;
    o[0] = mix(tr * br, 0.03, gap); o[1] = mix(0.94 * br, 0.03, gap); o[2] = mix(tb * br, 0.035, gap);
    o[3] = mix(0.5 + hAbs / D, 0.05, gap); o[4] = mix(0.07, 0.8, gap);
  }, { relief: D, rough: true });
}

// ---------------------------------------------------------------- a bola murcha (obstáculo, fora da ordem das fusões)

// Amassados: direção do centro, abertura (ângulo em radianos) e o quanto a calota virou para dentro (0..1).
// O primeiro fica de lado, para aparecer no contorno da bola; o segundo, de frente; o terceiro, atrás.
const DENTS = [[-0.55, 0.75, 0.35, 0.68, 0.85], [0.5, -0.45, 0.74, 0.42, 0.7], [0.3, -0.3, -0.9, 0.6, 0.8]].map(([x, y, z, ap, k]) => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l, ap, 2 * (1 - Math.cos(ap)) * k];
});

// Quanto a superfície afunda em cada direção, em fração do raio (0 = esfera cheia). A malha da bola murcha em main.js
// usa esta mesma conta, então o desenho da textura e o contorno da bola coincidem.
export function flatDent(x, y, z) {
  let s = 0;
  for (const d of DENTS) {
    const t = Math.acos(Math.max(-1, Math.min(1, x * d[0] + y * d[1] + z * d[2]))) / d[3];
    if (t < 1) s += d[4] * (1 - t * t);
  }
  return s;
}

function texFlat() {
  const vx = 0.42, vy = 0.42, vz = 0.804; // válvula, na frente e para cima
  return bake(1024, 512, (x, y, z, o) => {
    let inside = 0, rim = 0;
    for (const d of DENTS) {
      const t = Math.acos(Math.max(-1, Math.min(1, x * d[0] + y * d[1] + z * d[2]))) / d[3];
      inside = Math.max(inside, 1 - sm(0.8, 1.0, t));
      rim = Math.max(rim, 1 - sm(0.0, 0.09, Math.abs(t - 1)));
    }
    // rugas: linhas finas onde o ruído cruza o meio, mais marcadas dentro e na borda dos amassados
    const f1 = Math.abs(fbm(x * 4.6 + 2.3, y * 4.6 + 7.1, z * 4.6 + 4.4, 3) - 0.5), f2 = Math.abs(fbm(x * 9.5 + 8.2, y * 9.5 + 1.3, z * 9.5 + 6.6, 2) - 0.5);
    const fold = Math.max(1 - sm(0.0, 0.035, f1), (1 - sm(0.0, 0.03, f2)) * 0.6) * (0.18 + 0.82 * Math.max(inside, rim));
    const grain = vnoise(x * 110, y * 110, z * 110) * 0.5 + vnoise(x * 240, y * 240, z * 240) * 0.5;
    const tone = fbm(x * 2.1 + 4, y * 2.1, z * 2.1 + 9, 4);
    // gomos apagados de bola de borracha: três voltas completas, um pouco giradas para não cruzarem bem na frente
    const gx = 0.8 * x + 0.36 * y - 0.48 * z, gy = -0.28 * x + 0.93 * y + 0.23 * z, gz = 0.53 * x - 0.05 * y + 0.85 * z;
    // os três eixos não têm comprimento exatamente 1: sem o limite, asin daria NaN num ponto da frente da bola
    const lat = (v) => Math.abs(Math.asin(Math.max(-1, Math.min(1, v))));
    const seam = 1 - sm(0.014, 0.03, Math.min(lat(gx), lat(gy), lat(gz)));
    const va = Math.acos(Math.min(1, x * vx + y * vy + z * vz));
    const valve = 1 - sm(0.035, 0.045, va), ring = (1 - sm(0.06, 0.07, va)) * (1 - valve);
    let c = (0.4 + 0.22 * tone) * (0.9 + 0.1 * grain);
    c *= 1 - 0.34 * inside;                                    // fundo do amassado fica na sombra
    c = mix(c, 0.2, seam * 0.6); c = mix(c, 0.15, fold * 0.55); c = mix(c, 0.13, rim * 0.5);
    c = mix(c, 0.3, ring * 0.7); c = mix(c, 0.05, valve);
    o[0] = c * 0.97; o[1] = c; o[2] = c * 1.05;               // cinza levemente frio
    o[3] = 0.55 + 0.1 * grain - 0.4 * fold - 0.22 * seam - 0.3 * rim - 0.35 * valve + 0.1 * ring;
  }, { relief: 0.03 });
}

const TEX = [texMarble, texPingPong, texGolf, texEight, texTennis, texBaseball, texVolley, texSoccer, texBasket, texBowling, texDisco, texFlat];

// tier = posição no catálogo de textures.js (0 a 10 = as bolas da ordem das fusões, 11 = bola murcha).
// Devolve { color, normal?, rough? }, cada um como { data, w, h } (pixels RGBA).
export function bakeBall(tier) { return TEX[tier](); }
