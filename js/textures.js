// Catálogo das bolas, rótulos impressos e materiais. As texturas em si são calculadas em bake.js.
import * as THREE from 'three';
import { bakeBall } from './bake.js';

export const BALLS = [
  { key: 'gude', name: 'Bola de gude', r: 0.34, accent: '#3fd0c9', snd: { f: 1900, d: 0.05, n: 0.2 } },
  { key: 'pingue', name: 'Pingue-pongue', r: 0.46, accent: '#ff8a1e', snd: { f: 1250, d: 0.05, n: 0.5 } },
  { key: 'golfe', name: 'Golfe', r: 0.60, accent: '#f4f4ee', snd: { f: 820, d: 0.06, n: 0.35 } },
  { key: 'sinuca', name: 'Sinuca', r: 0.75, accent: '#d9d9de', snd: { f: 1050, d: 0.04, n: 0.15 } },
  { key: 'tenis', name: 'Tênis', r: 0.92, accent: '#d6ea3c', snd: { f: 300, d: 0.10, n: 0.7 } },
  { key: 'beisebol', name: 'Beisebol', r: 1.12, accent: '#e23a3a', snd: { f: 260, d: 0.07, n: 0.5 } },
  { key: 'volei', name: 'Vôlei', r: 1.35, accent: '#f7c81a', snd: { f: 210, d: 0.12, n: 0.6 } },
  { key: 'futebol', name: 'Futebol', r: 1.60, accent: '#ffffff', snd: { f: 170, d: 0.13, n: 0.6 } },
  { key: 'basquete', name: 'Basquete', r: 1.87, accent: '#ff7a1a', snd: { f: 135, d: 0.16, n: 0.5 } },
  { key: 'boliche', name: 'Boliche', r: 2.17, accent: '#c04ad8', snd: { f: 85, d: 0.22, n: 0.25 } },
  { key: 'globo', name: 'Globo de espelhos', r: 2.50, accent: '#dfe9ff', snd: { f: 520, d: 0.3, n: 0.2 } },
];

// A bola murcha é um obstáculo: não entra na ordem das fusões. Fica no fim do catálogo, na posição FLAT,
// e os vetores de textura, material e miniatura seguem o catálogo inteiro.
export const FLAT = BALLS.length;
export const CATALOG = [...BALLS, { key: 'murcha', name: 'Bola murcha', r: 0.8, accent: '#aeb6c2', snd: { f: 150, d: 0.09, n: 0.85 } }];

const FONT_DISPLAY = '"Big Shoulders Display", "Arial Narrow", Impact, sans-serif';
const FONT_TEXT = '"Barlow", "Helvetica Neue", Arial, sans-serif';

// O que vem impresso em cada bola. O ponto (w/4, h/2) da textura é a frente da bola.
const LABELS = [
  null,
  (g, w, h) => {
    g.fillStyle = '#17234f';
    g.font = `900 19px ${FONT_DISPLAY}`; g.fillText('BOLADA', w / 4, h / 2 - 5);
    g.font = `700 9px ${FONT_TEXT}`; g.fillText('★ ★ ★  40+', w / 4, h / 2 + 10);
  },
  (g, w, h) => {
    g.fillStyle = '#16181c'; g.font = `900 30px ${FONT_DISPLAY}`; g.fillText('BOLADA', w / 4, h / 2 - 6);
    g.fillStyle = '#c8102e'; g.font = `800 22px ${FONT_TEXT}`; g.fillText('3', w / 4, h / 2 + 20);
  },
  (g, w, h) => {
    g.fillStyle = '#08080a'; g.font = `800 96px ${FONT_TEXT}`;
    g.fillText('8', w / 4, h / 2 + 4); g.fillText('8', w * 3 / 4, h / 2 + 4);
  },
  (g, w, h) => {
    g.fillStyle = 'rgba(12,14,10,.88)'; g.font = `900 34px ${FONT_DISPLAY}`; g.fillText('BOLADA', w / 4, h / 2 - 4);
    g.font = `800 15px ${FONT_TEXT}`; g.fillText('2', w / 4, h / 2 + 22);
  },
  (g, w, h) => {
    g.fillStyle = '#1b3a8c'; g.font = 'italic 700 36px Georgia, "Times New Roman", serif'; g.fillText('Bolada', w / 4, h / 2 - 8);
    g.fillStyle = '#b3121d'; g.font = `700 10px ${FONT_TEXT}`; g.fillText('LIGA OFICIAL', w / 4, h / 2 + 16);
  },
  (g, w, h) => {
    g.fillStyle = '#0d2a66'; g.font = `900 40px ${FONT_DISPLAY}`; g.fillText('BOLADA', w / 4, h / 2 - 6);
    g.font = `700 11px ${FONT_TEXT}`; g.fillText('VB5 · OFICIAL', w / 4, h / 2 + 22);
  },
  null,
  null,
  null,
  null,
  // bola murcha: um remendo colado, com pesponto em volta
  (g, w, h) => {
    const box = (x, y, bw, bh, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, bw, bh, r); else g.rect(x, y, bw, bh); }; // navegador antigo: cantos retos
    g.save(); g.translate(w / 4 - 34, h / 2 + 26); g.rotate(-0.2);
    g.fillStyle = '#b9b4a6'; g.strokeStyle = 'rgba(20,20,22,.55)'; g.lineWidth = 1.5;
    box(-30, -19, 60, 38, 9); g.fill(); g.stroke();
    g.setLineDash([4, 4]); g.strokeStyle = 'rgba(40,36,30,.7)'; g.lineWidth = 1.2;
    box(-24, -13, 48, 26, 5); g.stroke();
    g.restore();
  },
];

const LOOK = [
  ['physical', { roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.35, emissive: 0.3 }],
  ['standard', { roughness: 0.46 }],
  ['physical', { roughness: 0.3, clearcoat: 0.55, clearcoatRoughness: 0.22, coatNormal: true }],
  ['physical', { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.2 }],
  ['physical', { roughness: 0.96, sheen: 1, sheenRoughness: 0.55, sheenColor: 0xe6ff86, envMapIntensity: 0.55 }],
  ['standard', { roughness: 0.6 }],
  ['physical', { roughness: 0.44, clearcoat: 0.3, clearcoatRoughness: 0.35, coatNormal: true }],
  ['physical', { roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.22, coatNormal: true }],
  ['standard', { roughness: 0.74 }],
  ['standard', { roughness: 1, envMapIntensity: 1.25 }],
  ['standard', { roughness: 1, metalness: 1, envMapIntensity: 1.7 }],
  ['standard', { roughness: 0.9, envMapIntensity: 0.55 }],
];

function toCanvas(img) {
  const c = document.createElement('canvas'); c.width = img.w; c.height = img.h;
  c.getContext('2d').putImageData(new ImageData(img.data, img.w, img.h), 0, 0);
  return c;
}

function texture(canvas, srgb, aniso) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

function makeMaterial(tier, baked, aniso) {
  const [kind, p] = LOOK[tier];
  const color = toCanvas(baked.color);
  if (LABELS[tier]) {
    const g = color.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    LABELS[tier](g, color.width, color.height);
  }
  const map = texture(color, true, aniso);
  const opts = { map, roughness: p.roughness, metalness: p.metalness || 0, envMapIntensity: p.envMapIntensity ?? 1 };
  if (baked.normal) opts.normalMap = texture(toCanvas(baked.normal), false, aniso);
  if (baked.rough) opts.roughnessMap = texture(toCanvas(baked.rough), false, aniso);
  if (kind === 'standard') return new THREE.MeshStandardMaterial(opts);
  if (p.clearcoat) { opts.clearcoat = p.clearcoat; opts.clearcoatRoughness = p.clearcoatRoughness; if (p.coatNormal) opts.clearcoatNormalMap = opts.normalMap; }
  if (p.sheen) { opts.sheen = p.sheen; opts.sheenRoughness = p.sheenRoughness; opts.sheenColor = new THREE.Color(p.sheenColor); }
  if (p.emissive) { opts.emissiveMap = map; opts.emissive = new THREE.Color(0xffffff); opts.emissiveIntensity = p.emissive; }
  return new THREE.MeshPhysicalMaterial(opts);
}

// Calcula as 12 texturas (11 bolas e a murcha) em paralelo (Web Workers). Se o navegador não deixar criar workers,
// faz tudo aqui mesmo, uma por vez.
export function buildMaterials(aniso, onProgress) {
  const order = [4, 9, 11, 5, 8, 2, 1, 7, 6, 0, 10, 3]; // as mais pesadas primeiro
  const mats = new Array(CATALOG.length);
  let done = 0;
  const finish = (tier, baked) => { mats[tier] = makeMaterial(tier, baked, aniso); done++; onProgress(done / CATALOG.length); };
  const pause = () => new Promise((r) => setTimeout(r, 0));
  const local = async (queue) => { for (const tier of queue) { finish(tier, bakeBall(tier)); await pause(); } return mats; };

  let workers = [];
  try {
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
    for (let i = 0; i < n; i++) workers.push(new Worker(new URL('./bake-worker.js', import.meta.url), { type: 'module' }));
  } catch (e) { workers.forEach((w) => w.terminate()); return local(order); }

  return new Promise((resolve) => {
    const queue = order.slice(), busy = new Map();
    let failed = false;
    const stop = () => workers.forEach((w) => w.terminate());
    const fallback = () => {
      if (failed) return;
      failed = true; stop();
      local(order.filter((t) => !mats[t])).then(resolve);
    };
    const feed = (w) => { if (queue.length) { const tier = queue.shift(); busy.set(w, tier); w.postMessage({ tier }); } };
    // se nenhum worker responder em 6 s (script bloqueado sem avisar, por exemplo), calcula aqui mesmo
    const guard = setTimeout(() => { if (done === 0) fallback(); }, 6000);
    for (const w of workers) {
      w.onmessage = (e) => {
        if (failed) return;
        finish(e.data.tier, e.data.out);
        if (done === CATALOG.length) { clearTimeout(guard); stop(); resolve(mats); } else feed(w);
      };
      w.onerror = fallback; w.onmessageerror = fallback;
      feed(w);
    }
  });
}

export function ensureFonts() {
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  // a folha das fontes é carregada sem bloquear a página (ver index.html); espera por ela antes de pedir as fontes
  const css = window.boladaLoad?.fonts ?? Promise.resolve();
  const wait = css.then(() => Promise.all([
    document.fonts.load('900 40px "Big Shoulders Display"'),
    document.fonts.load('800 40px "Barlow"'),
    document.fonts.load('700 12px "Barlow"'),
  ]));
  return Promise.race([wait, new Promise((r) => setTimeout(r, 1500))]).catch(() => {}); // sem as fontes em 1,5 s, segue com as do sistema
}
