// Física 2D de círculos (as bolas ficam presas entre os dois vidros do tanque).
// Impulsos sequenciais para velocidade + projeção de posição para tirar sobreposição.
// Coordenadas: x em [-half, half], y >= 0 (0 = fundo do tanque).

const VEL_ITERS = 10;
const POS_ITERS = 4;
const SLOP = 0.004;
const BOUNCE_MIN = 1.6; // abaixo disso o choque não quica
const FRICTION = 0.42;
const WALL_FRICTION = 0.35;
const MERGE_GAP = 0.035;

let nextId = 1;

export function makeBody(tier, x, y, r) {
  const b = {
    id: nextId++, tier, x, y, vx: 0, vy: 0, ang: 0, w: 0,
    r, rFrom: r, rTo: r, grow: 1, // grow: 0..1 enquanto a bola recém-fundida incha
    m: 1, invM: 1, invI: 1,
    age: 0, landed: false, lock: 0, dead: false, e: 0.2,
    inert: false, // bola murcha: bate e rola como as outras, mas não se funde com nada
  };
  setRadius(b, r);
  return b;
}

export function setRadius(b, r) {
  b.r = r;
  b.m = r * r;
  b.invM = 1 / b.m;
  b.invI = 1 / (0.4 * b.m * r * r);
}

// As duas bolas estão encostadas? gap = folga aceita, porque em repouso elas ficam a um fio de distância.
export function touching(a, b, gap = 0) {
  const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r + gap;
  return dx * dx + dy * dy < rr * rr;
}

export class World {
  constructor(width) {
    this.half = width / 2;
    this.g = 34;
    this.bodies = [];
    this.contacts = [];
    this.pool = [];
    this.merges = []; // pares [a, b] de mesma categoria que se tocaram neste passo
    this.hits = [];   // impactos fortes, para o som: {x, y, v, a, b}
    this.velIters = VEL_ITERS;
    this.posIters = POS_ITERS;
    this.cache = new Map(); // impulsos do passo anterior, por par: a pilha assenta muito mais rápido
    this.cache2 = new Map();
  }

  add(b) { this.bodies.push(b); return b; }

  remove(b) {
    b.dead = true;
    const i = this.bodies.indexOf(b);
    if (i >= 0) this.bodies.splice(i, 1);
  }

  clear() { this.bodies.length = 0; }

  _contact(a, b, nx, ny) {
    const c = this.pool.pop() || {};
    c.a = a; c.b = b; c.nx = nx; c.ny = ny; c.jn = 0; c.jt = 0; c.bounce = 0;
    c.key = b ? a.id * 100000 + b.id : -(a.id * 4 + (nx > 0 ? 1 : nx < 0 ? 2 : 3));
    const old = this.cache.get(c.key);
    if (old) { c.jn = old[0] * 0.9; c.jt = old[1] * 0.9; }
    this.contacts.push(c);
    return c;
  }

  step(h) {
    const bs = this.bodies, cs = this.contacts, half = this.half;
    while (cs.length) this.pool.push(cs.pop());
    this.merges.length = 0;
    this.hits.length = 0;

    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      b.age += h;
      if (b.lock > 0) b.lock -= h;
      if (b.grow < 1) {
        b.grow = Math.min(1, b.grow + h / 0.16);
        const k = 1 - (1 - b.grow) * (1 - b.grow);
        setRadius(b, b.rFrom + (b.rTo - b.rFrom) * k);
      }
      b.vy -= this.g * h;
    }

    // Detecção
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i];
      if (a.x - a.r < -half) this._contact(a, null, 1, 0);
      if (a.x + a.r > half) this._contact(a, null, -1, 0);
      if (a.y - a.r < 0) this._contact(a, null, 0, 1);
      for (let j = i + 1; j < bs.length; j++) {
        const b = bs[j];
        const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        // Fusão: basta encostar. Em repouso as bolas ficam a um fio de distância, sem sobrepor,
        // por isso a folga MERGE_GAP. Bola murcha (inert) fica de fora: nem duas murchas se fundem.
        if (a.tier === b.tier && !a.inert && !b.inert && d2 < (rr + MERGE_GAP) * (rr + MERGE_GAP) && a.lock <= 0 && b.lock <= 0 && !a._m && !b._m) {
          a._m = b._m = true;
          this.merges.push([a, b]);
        }
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2);
        if (d > 1e-6) this._contact(a, b, dx / d, dy / d);
        else this._contact(a, b, 0, 1);
      }
    }
    for (let i = 0; i < this.merges.length; i++) { this.merges[i][0]._m = false; this.merges[i][1]._m = false; }

    // Velocidade de aproximação antes de resolver (define quique e som)
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i], a = c.a, b = c.b;
      let vn;
      if (b) vn = (b.vx - a.vx) * c.nx + (b.vy - a.vy) * c.ny;
      else vn = a.vx * c.nx + a.vy * c.ny;
      if (vn < -BOUNCE_MIN) {
        const e = b ? Math.min(a.e, b.e) : a.e;
        c.bounce = -e * vn;
        if (vn < -3) this.hits.push({ x: b ? a.x + c.nx * a.r : a.x - c.nx * a.r, y: b ? a.y + c.ny * a.r : a.y - c.ny * a.r, v: -vn, a, b });
      }
      a.landed = true;
      if (b) b.landed = true;
    }

    // Warm start: reaplica o impulso que este contato precisou no passo anterior
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i], a = c.a, b = c.b;
      if (c.jn === 0 && c.jt === 0) continue;
      const px = c.nx * c.jn - c.ny * c.jt, py = c.ny * c.jn + c.nx * c.jt;
      if (b) {
        a.vx -= px * a.invM; a.vy -= py * a.invM; a.w -= c.jt * a.r * a.invI;
        b.vx += px * b.invM; b.vy += py * b.invM; b.w -= c.jt * b.r * b.invI;
      } else {
        a.vx += px * a.invM; a.vy += py * a.invM; a.w -= c.jt * a.r * a.invI;
      }
    }

    for (let it = 0; it < this.velIters; it++) {
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i], a = c.a, b = c.b, nx = c.nx, ny = c.ny;
        const tx = -ny, ty = nx;
        if (b) {
          const kn = a.invM + b.invM;
          let vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          let l = (c.bounce - vn) / kn;
          const jn = Math.max(c.jn + l, 0);
          l = jn - c.jn; c.jn = jn;
          a.vx -= l * nx * a.invM; a.vy -= l * ny * a.invM;
          b.vx += l * nx * b.invM; b.vy += l * ny * b.invM;

          const vt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty - b.w * b.r - a.w * a.r;
          const kt = kn + a.r * a.r * a.invI + b.r * b.r * b.invI;
          let lt = -vt / kt;
          const max = FRICTION * c.jn;
          const jt = Math.max(-max, Math.min(max, c.jt + lt));
          lt = jt - c.jt; c.jt = jt;
          a.vx -= lt * tx * a.invM; a.vy -= lt * ty * a.invM;
          b.vx += lt * tx * b.invM; b.vy += lt * ty * b.invM;
          a.w -= lt * a.r * a.invI;
          b.w -= lt * b.r * b.invI;
        } else {
          const vn = a.vx * nx + a.vy * ny;
          let l = (c.bounce - vn) * a.m;
          const jn = Math.max(c.jn + l, 0);
          l = jn - c.jn; c.jn = jn;
          a.vx += l * nx * a.invM; a.vy += l * ny * a.invM;

          const vt = a.vx * tx + a.vy * ty - a.w * a.r;
          const kt = a.invM + a.r * a.r * a.invI;
          let lt = -vt / kt;
          const max = WALL_FRICTION * c.jn;
          const jt = Math.max(-max, Math.min(max, c.jt + lt));
          lt = jt - c.jt; c.jt = jt;
          a.vx += lt * tx * a.invM; a.vy += lt * ty * a.invM;
          a.w -= lt * a.r * a.invI;
        }
      }
    }

    const next = this.cache2; next.clear();
    for (let i = 0; i < cs.length; i++) { const c = cs[i]; next.set(c.key, [c.jn, c.jt]); }
    this.cache2 = this.cache; this.cache = next;

    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      b.vx *= 0.9992; b.vy *= 0.9992; b.w *= 0.996;
      const sp = b.vx * b.vx + b.vy * b.vy;
      if (sp < 0.02 && Math.abs(b.w) < 0.25) { b.vx *= 0.9; b.vy *= 0.9; b.w *= 0.9; }
      if (sp > 3600) { const k = 60 / Math.sqrt(sp); b.vx *= k; b.vy *= k; }
      b.x += b.vx * h; b.y += b.vy * h; b.ang += b.w * h;
    }

    // Projeção de posição: separa o que ainda está sobreposto, sem criar velocidade
    for (let it = 0; it < this.posIters; it++) {
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i], a = c.a, b = c.b;
        if (b) {
          const dx = b.x - a.x, dy = b.y - a.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
          const pen = a.r + b.r - d - SLOP;
          if (pen <= 0) continue;
          const nx = dx / d, ny = dy / d, k = 0.6 * pen / (a.invM + b.invM);
          a.x -= nx * k * a.invM; a.y -= ny * k * a.invM;
          b.x += nx * k * b.invM; b.y += ny * k * b.invM;
        } else {
          let pen;
          if (c.nx > 0) pen = -half - (a.x - a.r);
          else if (c.nx < 0) pen = a.x + a.r - half;
          else pen = a.r - a.y;
          pen -= SLOP;
          if (pen <= 0) continue;
          a.x += c.nx * pen * 0.8; a.y += c.ny * pen * 0.8;
        }
      }
    }
  }
}
