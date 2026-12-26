// Sons sintetizados na hora com Web Audio: nenhum arquivo de áudio.
// O contexto só é criado depois do primeiro clique (regra dos navegadores).

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31]; // pentatônica maior

export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.lastHit = 0; }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
      this.master.connect(comp); comp.connect(ctx.destination);
      // eco curto de ginásio
      const len = Math.floor(ctx.sampleRate * 1.3), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      const rev = ctx.createConvolver(); rev.buffer = ir;
      this.wet = ctx.createGain(); this.wet.gain.value = 0.16;
      this.wet.connect(rev); rev.connect(this.master);
      const nl = ctx.sampleRate; this.noise = ctx.createBuffer(1, nl, nl);
      const nd = this.noise.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    } catch (e) { this.ctx = null; }
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.02); }

  _out(g) { g.connect(this.master); g.connect(this.wet); }

  _tone(type, f0, f1, dur, vol, when = 0) {
    const c = this.ctx, t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); this._out(g); o.start(t); o.stop(t + dur + 0.02);
  }

  _noise(freq, q, dur, vol, when = 0, type = 'bandpass') {
    const c = this.ctx, t = c.currentTime + when, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); this._out(g); s.start(t, Math.random() * 0.9); s.stop(t + dur + 0.02);
  }

  // Batida: cada bola tem seu timbre (snd: f = tom, d = duração, n = quanto de ruído)
  hit(snd, speed) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHit < 0.028) return;
    this.lastHit = now;
    const vol = Math.min(0.5, 0.012 * speed * speed + 0.02 * speed);
    if (vol < 0.012) return;
    this._tone('sine', snd.f * 1.5, snd.f * 0.75, snd.d, vol * (1 - snd.n * 0.5));
    this._noise(snd.f * 2.2, 1.2, snd.d * 0.6, vol * snd.n);
  }

  drop() { if (this.ctx) { this._noise(900, 0.7, 0.09, 0.07); this._tone('triangle', 420, 240, 0.07, 0.07); } }

  merge(tier, combo) {
    if (!this.ctx) return;
    const semi = SCALE[Math.min(SCALE.length - 1, tier + combo - 1)];
    const f = 196 * Math.pow(2, semi / 12);
    this._tone('triangle', f, f, 0.34, 0.22);
    this._tone('sine', f * 2, f * 2, 0.22, 0.12);
    this._tone('sine', f * 0.5, f, 0.09, 0.2);
    this._noise(2400 + tier * 200, 0.8, 0.07, 0.07);
    if (tier >= 6) this._tone('triangle', f * 1.5, f * 1.5, 0.5, 0.1, 0.07);
  }

  fanfare(base = 392) {
    if (!this.ctx) return;
    [0, 4, 7, 12, 16].forEach((s, i) => this._tone('triangle', base * Math.pow(2, s / 12), base * Math.pow(2, s / 12), 0.3, 0.16, i * 0.075));
  }

  shake() { if (this.ctx) { this._noise(140, 0.6, 0.5, 0.4, 0, 'lowpass'); this._tone('sine', 70, 40, 0.4, 0.3); } }

  tick() { if (this.ctx) this._tone('sine', 110, 70, 0.12, 0.22); }

  // Buzina de ginásio na virada de quarto: três osciladores ásperos, um pouco desafinados, com corpo sustentado.
  buzzer() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.value = 1700; f.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.15, t + 0.025);
    g.gain.setValueAtTime(0.15, t + 0.62); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.82);
    for (const [type, hz] of [['sawtooth', 233], ['sawtooth', 236.5], ['square', 311]]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(f); o.start(t); o.stop(t + 0.86);
    }
    f.connect(g); this._out(g);
  }

  // Missão cumprida: apito curto de dois tons
  mission() {
    if (!this.ctx) return;
    this._tone('triangle', 784, 784, 0.16, 0.16); this._tone('triangle', 1175, 1175, 0.3, 0.16, 0.1);
    this._tone('sine', 2350, 2350, 0.22, 0.05, 0.1);
  }

  // Poder recarregado
  charge() { if (this.ctx) { this._tone('sine', 520, 1040, 0.16, 0.12); this._tone('triangle', 1560, 1560, 0.12, 0.05, 0.08); } }

  // Trocar: dois estalos cruzados
  swap() { if (this.ctx) { this._tone('triangle', 620, 380, 0.07, 0.12); this._tone('triangle', 380, 620, 0.08, 0.12, 0.07); this._noise(1800, 0.9, 0.05, 0.05); } }

  // Bola murcha estourando: chiado de ar escapando e um "pof" grave
  puff() {
    if (!this.ctx) return;
    this._noise(5200, 0.7, 0.34, 0.15, 0, 'highpass'); this._noise(900, 0.9, 0.11, 0.2);
    this._tone('sine', 170, 55, 0.18, 0.26);
  }

  // Bola murcha chegando na fila: dois tons que caem
  sag() { if (this.ctx) { this._tone('triangle', 330, 247, 0.16, 0.08); this._tone('triangle', 247, 165, 0.24, 0.08, 0.13); } }

  over() {
    if (!this.ctx) return;
    [9, 7, 4, 0, -5].forEach((s, i) => this._tone('triangle', 330 * Math.pow(2, s / 12), 330 * Math.pow(2, s / 12), 0.42, 0.18, i * 0.15));
  }
}
