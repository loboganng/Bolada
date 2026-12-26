// Bolada: solte bolas no tanque; duas iguais que se tocam viram a próxima da fila.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { World, makeBody, setRadius, touching } from './physics.js';
import { BALLS, CATALOG, FLAT, buildMaterials, ensureFonts } from './textures.js';
import { flatDent } from './bake.js';
import { seeded, dateKey, dayLabel, isDay, emptyDaily, cleanDaily, newerDaily, played, currentStreak, recordDaily, mergesToNext, nearMiss, shareText } from './daily.js';
import { TANK, buildStage } from './stage.js';
import { Sound } from './audio.js';

const $ = (id) => document.getElementById(id);
const { W, BASE, LINE, DROP, RAIL } = TANK;
const HALF = W / 2;
const STEP = 1 / 120;
const BOUNCE = [0.3, 0.5, 0.3, 0.25, 0.42, 0.25, 0.38, 0.4, 0.45, 0.06, 0.15, 0.04]; // a última é a bola murcha
// Quartos: a partida aperta conforme as bolas soltas. from = quantas bolas soltas abrem o quarto,
// spawn = peso de cada bola no sorteio (índice = categoria), limit = segundos que a linha de perigo tolera,
// mult = multiplicador dos pontos, flat = chance de a bola sorteada vir murcha.
const QUARTERS = [
  { name: '1º quarto', from: 0, spawn: [6, 6, 5, 3, 0.4], limit: 2.4, mult: 1, flat: 0 },
  { name: '2º quarto', from: 25, spawn: [5, 5, 4, 3, 1], limit: 2.1, mult: 1.2, flat: 0.08 },
  { name: '3º quarto', from: 55, spawn: [4, 5, 4, 3, 2, 0.6], limit: 1.8, mult: 1.5, flat: 0.11 },
  { name: '4º quarto', from: 90, spawn: [4, 4, 4, 3, 2, 1], limit: 1.6, mult: 2, flat: 0.14 },
  { name: 'Prorrogação', from: 130, spawn: [3, 4, 4, 3, 3, 2], limit: 1.4, mult: 2.5, flat: 0.17 },
];
for (const q of QUARTERS) q.total = q.spawn.reduce((a, b) => a + b, 0);
const SHAKE_MAX = 2, SHAKE_NEED = 8; // Sacudir: até 2 cargas; cada 8 fusões feitas em combo dão uma
const SWAP_NEED = 8;                 // Trocar: 1 carga; volta depois de 8 bolas soltas
const MISSION_PTS = 300, TRIO_PTS = 1000, TRIO_EXTRA = 500; // pontos antes do multiplicador do quarto
const MISSION_TYPES = ['combo', 'merge', 'reach', 'noshake', 'calm', 'flat'];
// Bola murcha: nunca duas seguidas no sorteio e no máximo FLAT_MAX no tanque (quando cai mais uma, a mais antiga some).
// Estoura quando uma fusão acontece encostada nela (folga FLAT_GAP) e vale FLAT_PTS antes do multiplicador do quarto.
const FLAT_MAX = 3, FLAT_GAP = 0.06, FLAT_PTS = 150;
const LIT = 0.2; // segundos de bola acima da linha para ela contar como acesa
const TOP = BALLS.length - 1;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt = (n) => Math.round(n).toLocaleString('pt-BR');
const dec = (n) => String(n).replace('.', ',');
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const quarterOf = (drops) => { let q = 0; for (let i = 1; i < QUARTERS.length; i++) if (drops >= QUARTERS[i].from) q = i; return q; };

const app = $('app'), canvas = $('scene');
const sound = new Sound();
const world = new World(W);

let renderer, scene, camera, composer, bloom, grade, stage;
const camLook = new THREE.Vector3(0, 5.75, 0);
let ballGeo, flatGeo, mats = [], thumbs = [];
const geoOf = (tier) => (tier === FLAT ? flatGeo : ballGeo);
let ballsGroup, heldMesh;
const qz = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), v3 = new THREE.Vector3();

const S = {
  score: 0, shown: 0, best: 0, combo: 0, comboT: 0,
  cur: 0, next: 0, aim: 0, aimTarget: 0, cool: 0, held: 1,
  maxTier: 0, shakes: 1, since: 0, started: false, over: false,
  danger: 0, tickT: 0, trauma: 0, jiggle: 0, time: 0, disco: 0,
  // since = fusões em combo desde a última carga do Sacudir; swapK = bolas soltas desde o último Trocar
  drops: 0, q: 0, swap: 1, swapK: 0, wantSwap: false,
  missions: [], round: 0, cleared: 0, missionT: 0,
  // mode = 'free' (jogo livre) ou 'daily' (desafio do dia); day = data que serve de semente; practice = o dia já tem resultado oficial.
  // picks = bolas já sorteadas (para retomar o sorteio com semente); lastFlat = a última sorteada veio murcha; pops = murchas estouradas.
  mode: 'free', day: null, practice: false, picks: 0, lastFlat: false, pops: 0, flatSeen: false,
};
const pointer = { nx: 0, ny: 0, active: false, down: false };
const keys = { left: false, right: false };

try { S.best = Number(localStorage.getItem('bolada.best')) || 0; } catch (e) { /* sem armazenamento: o recorde vale só nesta visita */ }

// Desafio do dia: o resultado oficial e a sequência de dias ficam no navegador. Sem armazenamento, valem só nesta visita.
const DAILY_KEY = 'bolada.daily';
let daily = emptyDaily();
try { daily = cleanDaily(JSON.parse(localStorage.getItem(DAILY_KEY)), QUARTERS.length - 1, TOP); } catch (e) { /* segue com o estado vazio */ }
function saveDaily() { try { localStorage.setItem(DAILY_KEY, JSON.stringify(daily)); } catch (e) { /* segue sem salvar */ } }
let fakeToday = null; // só em teste: finge outra data
const today = () => fakeToday || dateKey();

// Sorteios. No jogo livre tudo vem de Math.random. No desafio do dia cada sorteio tem um gerador próprio com a data como
// semente (bolas, murchas, saque de abertura e missões), então a ordem das bolas não muda com o que o jogador faz.
const R = { ball: Math.random, flat: Math.random, serve: Math.random };
function seedGame() {
  if (S.mode !== 'daily') { R.ball = R.flat = R.serve = Math.random; return; }
  R.ball = seeded(`${S.day}:bolas`, S.picks); R.flat = seeded(`${S.day}:murchas`, S.picks); R.serve = seeded(`${S.day}:saque`);
}

// ------------------------------------------------------------------ montagem

function setupRenderer() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(28, 1, 1, 400);
  stage = buildStage(scene, renderer);
  ballsGroup = new THREE.Group(); stage.tank.add(ballsGroup);
  ballGeo = new THREE.SphereGeometry(1, 64, 44);
  flatGeo = makeFlatGeo();

  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.75, 0.95);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uDanger: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uDanger; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        float v = smoothstep(0.92, 0.28, length((vUv - 0.5) * vec2(1.0, 1.12)));
        c.rgb *= mix(0.58, 1.0, v);
        c.rgb = mix(c.rgb, vec3(0.85, 0.07, 0.04), uDanger * (1.0 - v) * 0.6);
        c.rgb += (h(gl_FragCoord.xy) - 0.5) * 0.02;
        gl_FragColor = vec4(c.rgb, 1.0);
      }`,
  });
  composer.addPass(grade);
}

// Malha da bola murcha: a esfera com os amassados de bake.js empurrados para dentro. A física continua usando o círculo
// inteiro, então o amassado aparece como um vão, igual a uma bola amassada de verdade encostada nas outras.
function makeFlatGeo() {
  const WS = 64, HS = 44, g = new THREE.SphereGeometry(1, WS, HS), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 - flatDent(x, y, z);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  // a primeira e a última coluna de vértices ocupam o mesmo lugar: igualar as normais evita uma risca na emenda
  const n = g.attributes.normal;
  for (let row = 0; row <= HS; row++) {
    const a = row * (WS + 1), b = a + WS;
    v3.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v3.x, v3.y, v3.z); n.setXYZ(b, v3.x, v3.y, v3.z);
  }
  return g;
}

// Fotos das bolas para o placar: renderizadas uma vez pelo próprio motor 3D.
function makeThumbs() {
  const s = new THREE.Scene();
  s.environment = scene.environment; s.environmentIntensity = 0.8;
  const l = new THREE.DirectionalLight(0xfff0dc, 2.6); l.position.set(-2, 3, 4); s.add(l);
  const cam = new THREE.OrthographicCamera(-1.1, 1.1, 1.1, -1.1, 0.1, 10); cam.position.z = 5;
  const mesh = new THREE.Mesh(ballGeo, mats[0]); mesh.rotation.set(0.2, -0.3, 0.06); s.add(mesh);
  renderer.setPixelRatio(1); renderer.setSize(224, 224, false); renderer.setClearColor(0x000000, 0);
  const urls = [];
  for (let t = 0; t < mats.length; t++) { mesh.geometry = geoOf(t); mesh.material = mats[t]; renderer.render(s, cam); urls.push(canvas.toDataURL('image/png')); }
  return urls;
}

let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
function resize() {
  const w = app.clientWidth || 1, h = app.clientHeight || 1;
  renderer.setPixelRatio(pixelRatio); renderer.setSize(w, h, false);
  composer.setPixelRatio(pixelRatio); composer.setSize(w, h);
  camera.aspect = w / h;
  // Enquadra do chão até o trilho, deixando livre a faixa do placar em cima e a da fila de bolas embaixo.
  // Em tela estreita o placar fica sobre o tanque, então a cena desce para baixo dele.
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const side = document.querySelector('.side'), tasks = $('missions');
  const narrow = camera.aspect < 1 || w < 720;
  const hudBottom = side && tasks ? Math.max(side.getBoundingClientRect().bottom, tasks.getBoundingClientRect().bottom) : 0;
  const fTop = narrow && hudBottom ? Math.min(0.3, (hudBottom + 10) / h) : 0.045;
  const fBot = Math.min(0.16, 74 / h);
  const sceneTop = BASE + RAIL + 0.3, sceneBottom = -0.9;
  const visible = Math.max((sceneTop - sceneBottom) / (1 - fTop - fBot), (W + 2.6) / camera.aspect);
  S.camDist = visible / 2 / t;
  // A cena fica no meio da faixa livre entre o placar e a fila. Quando quem limita é a altura, isso é o mesmo que
  // encostar o trilho no placar. Quando é a largura (janela estreita e alta), a sobra de altura se divide em cima e
  // embaixo: presa no topo, o centro da vista e a câmera desciam para baixo do piso, que só tem face de cima.
  camLook.y = (sceneTop + sceneBottom) / 2 + (fTop - fBot) * visible / 2;
  // A neblina começa sempre à mesma distância atrás do tanque, por mais que a câmera recue para caber a largura.
  scene.fog.near = S.camDist + 11; scene.fog.far = S.camDist + 75;
  camera.updateProjectionMatrix();
}

// ------------------------------------------------------------------ bolas

function addBall(tier, x, y, quat) {
  const b = makeBody(tier, x, y, CATALOG[tier].r);
  b.e = BOUNCE[tier]; b.inert = tier === FLAT;
  const m = new THREE.Mesh(geoOf(tier), mats[tier]);
  m.castShadow = true; m.receiveShadow = true;
  b.mesh = m; b.pop = 0; b.popV = 0; b.z = rand(-0.03, 0.03); b.overT = 0;
  b.q0 = quat ? quat.clone() : new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(-0.5, 0.5), rand(-0.6, 0.6), rand(-3.1, 3.1)));
  ballsGroup.add(m); world.add(b);
  return b;
}

function removeBall(b) { world.remove(b); ballsGroup.remove(b.mesh); }

function syncBall(b, dt) {
  b.popV += (-220 * b.pop - 15 * b.popV) * dt; b.pop += b.popV * dt;
  const m = b.mesh;
  m.position.set(b.x, BASE + b.y, b.z);
  m.scale.setScalar(b.r * (1 + b.pop));
  qz.setFromAxisAngle(Z, b.ang);
  m.quaternion.multiplyQuaternions(qz, b.q0);
}

// Sorteio da bola que cai, com os pesos do quarto atual. Do 2º quarto em diante ela pode vir murcha no lugar da sorteada.
// O sorteio não olha para o tanque e gasta exatamente um número de cada gerador, venha murcha ou não: assim, no desafio
// do dia, a ordem das bolas (murchas inclusive) é a mesma para todo mundo, jogue cada um como jogar.
function pickBall() {
  const q = QUARTERS[S.q];
  let k = R.ball() * q.total, tier = 0;
  for (let t = 0; t < q.spawn.length; t++) { k -= q.spawn[t]; if (k < 0) { tier = t; break; } }
  const flat = R.flat() < q.flat && !S.lastFlat;
  S.picks++; S.lastFlat = flat;
  return flat ? FLAT : tier;
}

// mode = 'free' ou 'daily'. Sem dizer o modo, a partida nova fica no modo em que o jogo já está.
function newGame(saved, mode = S.mode) {
  const restore = !!saved && Array.isArray(saved.balls);
  if (restore) mode = saved.mode === 'daily' && isDay(saved.day) ? 'daily' : 'free';
  for (const b of world.bodies.slice()) removeBall(b);
  Object.assign(S, {
    score: 0, shown: 0, combo: 0, comboT: 0, cool: 0, held: 0, maxTier: 0, shakes: 1, since: 0, over: false, danger: 0, trauma: 0, disco: 0,
    drops: 0, q: 0, swap: 1, swapK: 0, wantSwap: false, missions: [], round: 0, cleared: 0, missionT: 0,
    cur: null, next: 0, mode, day: null, practice: false, picks: 0, lastFlat: false, pops: 0, flatSeen: false,
  });
  // desafio do dia: a data vira a semente; se o dia já tem resultado oficial, a partida vale como treino
  if (mode === 'daily') { S.day = restore ? saved.day : today(); S.practice = (restore && !!saved.practice) || played(daily, S.day); }
  notes.length = 0;
  $('banner').classList.remove('on');
  if (restore) {
    for (const [t, x, y] of saved.balls) if (CATALOG[t]) addBall(t, x, y).landed = true;
    // estado salvo pode vir de uma versão anterior do jogo: o que faltar ou vier fora da faixa cai no valor inicial
    const int = (v, max, d = 0) => clamp(Math.floor(Number(v ?? d)) || 0, 0, max);
    Object.assign(S, {
      score: saved.score || 0, shown: saved.score || 0, maxTier: int(saved.maxTier, TOP), started: !!saved.started,
      shakes: int(saved.shakes, SHAKE_MAX, 1), since: int(saved.since, SHAKE_NEED - 1),
      drops: int(saved.drops, 1e6), swap: int(saved.swap, 1, 1), swapK: int(saved.swapK, SWAP_NEED - 1),
      round: int(saved.round, 99), cleared: int(saved.cleared, 9999),
      picks: int(saved.picks, 1e5), lastFlat: !!saved.lastFlat, pops: int(saved.pops, 1e6), flatSeen: !!saved.flatSeen,
    });
    S.q = quarterOf(S.drops);
    seedGame(); // o sorteio com semente continua de onde parou (picks)
    S.cur = CATALOG[saved.cur] ? saved.cur : pickBall(); S.next = CATALOG[saved.next] ? saved.next : pickBall();
    const ms = Array.isArray(saved.missions) ? saved.missions.filter(validMission) : [];
    if (ms.length === 3 && ms.some((m) => !m.done)) S.missions = ms.map((m) => ({ type: m.type, t: m.t, n: m.n, p: Math.min(m.p, m.n), done: !!m.done }));
  } else {
    seedGame();
    S.cur = pickBall(); S.next = pickBall();
    // saque de abertura: uma bola de cada tipo pequeno cai no tanque (todas diferentes, então nada se funde sozinho)
    const serve = [0, 1, 2, 3, 4];
    for (let i = serve.length - 1; i > 0; i--) { const j = Math.floor(R.serve() * (i + 1)); [serve[i], serve[j]] = [serve[j], serve[i]]; }
    serve.forEach((t, i) => {
      const r = BALLS[t].r;
      const b = addBall(t, mix(-HALF + r, HALF - r, R.serve()), 4.5 + i * 1.6);
      b.w = mix(-4, 4, R.serve());
    });
    for (const b of world.bodies) S.maxTier = Math.max(S.maxTier, b.tier);
  }
  if (!S.missions.length) newMissions();
  $('over').classList.remove('on'); $('over').setAttribute('aria-hidden', 'true');
  resetShare();
  $('hint').classList.toggle('off', S.started);
  refreshHud(true);
}

// Troca de modo, pelo placar ou pela tela de fim de jogo: começa uma partida nova no modo pedido.
function setMode(mode) {
  sound.unlock(); newGame(null, mode);
  if (mode === 'daily') {
    if (S.practice) banner('Treino', `O resultado oficial de ${dayLabel(S.day)} já está guardado`);
    else banner('Desafio do dia', `${dayLabel(S.day)} · as mesmas bolas para todo mundo`);
    sound.mission();
  }
  canvas.focus({ preventScroll: true });
}

function drop() {
  if (S.over || S.cur === null || S.cool > 0) return;
  const r = CATALOG[S.cur].r;
  S.aim = clamp(S.aimTarget, -HALF + r + 0.01, HALF - r - 0.01);
  const b = addBall(S.cur, S.aim, DROP, heldMesh.quaternion);
  b.vy = -3; b.w = rand(-1.5, 1.5);
  if (b.inert) {
    // limite de murchas no tanque: a mais antiga esvazia de vez e some, sem dar pontos
    const flats = world.bodies.filter((f) => f.inert);
    if (flats.length > FLAT_MAX) fizzle(flats.reduce((a, f) => (f.age > a.age ? f : a)));
  }
  S.cur = null; S.cool = 0.48; S.held = 0; S.combo = 0; S.comboT = 0;
  if (!S.started) { S.started = true; $('hint').classList.add('off'); }
  sound.drop();
  S.drops++;
  if (S.swap < 1 && ++S.swapK >= SWAP_NEED) { S.swap = 1; S.swapK = 0; sound.charge(); replay($('swap'), 'pulse'); }
  missionEvent('drop');
  const q = quarterOf(S.drops);
  if (q !== S.q) setQuarter(q);
  refreshHud();
}

// Virada de quarto: sorteio, prazo da linha e multiplicador passam a ser os do quarto novo.
function setQuarter(q) {
  const from = QUARTERS[S.q], to = QUARTERS[q];
  // o prazo encurta: quem já está acima da linha mantém a mesma fração de perigo, em vez de estourar na hora
  for (const b of world.bodies) b.overT *= to.limit / from.limit;
  S.q = q;
  banner(to.name, `Pontos x${dec(to.mult)} · linha de perigo em ${dec(to.limit)} s`);
  sound.buzzer();
}

function merge(a, b) {
  if (a.dead || b.dead) return;
  const t = a.tier, x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
  const vx = (a.vx + b.vx) / 2, vy = (a.vy + b.vy) / 2;
  const quat = a.mesh.quaternion;
  removeBall(a); removeBall(b);
  S.combo = Math.min(8, S.comboT > 0 ? S.combo + 1 : 1); S.comboT = 1.6;
  let pts;
  if (t < TOP) {
    const n = addBall(t + 1, x, y, quat);
    n.vx = vx; n.vy = vy + 1.5; n.landed = true; n.lock = 0.09;
    n.rFrom = BALLS[t].r * 0.92; n.rTo = BALLS[t + 1].r; n.grow = 0; setRadius(n, n.rFrom);
    n.popV = 5;
    pts = (t + 1) * (t + 2) * 5;
  } else {
    pts = 2000; // dois globos de espelhos somem e liberam espaço
  }
  const gain = Math.round(pts * S.combo * QUARTERS[S.q].mult);
  S.score += gain;
  // Sacudir recarrega só com fusões em cadeia (da segunda fusão de uma jogada em diante)
  if (S.combo >= 2 && S.shakes < SHAKE_MAX && ++S.since >= SHAKE_NEED) { S.since = 0; S.shakes++; sound.charge(); replay($('shake'), 'pulse'); }
  const made = Math.min(t + 1, TOP);
  burst(x, y, made, t === TOP);
  popText(x, y + BALLS[made].r * 0.6, `+${fmt(gain)}`, S.combo > 1 || t >= 5);
  sound.merge(t + 1, S.combo);
  S.trauma = Math.min(1, S.trauma + 0.06 + 0.035 * t);
  if (t + 1 > S.maxTier && t < TOP) {
    S.maxTier = t + 1;
    if (S.maxTier >= 4) { notify({ img: thumbs[S.maxTier], small: 'Nova bola', strong: BALLS[S.maxTier].name }); sound.fanfare(330 + S.maxTier * 20); }
  }
  missionEvent('merge', t < TOP ? t + 1 : -1);
  // bola murcha encostada em uma das duas bolas, ou no lugar que a bola nova vai ocupar, estoura junto
  const reach = t < TOP ? BALLS[t + 1].r : 0;
  for (const f of world.bodies.slice()) {
    if (!f.inert) continue;
    const dx = f.x - x, dy = f.y - y, rr = f.r + reach;
    if (touching(f, a, FLAT_GAP) || touching(f, b, FLAT_GAP) || dx * dx + dy * dy < rr * rr) popFlat(f);
  }
  refreshHud();
}

function fizzle(f) { removeBall(f); burst(f.x, f.y, FLAT, false); sound.puff(); }

// A bola murcha não se funde: some no estouro de uma fusão vizinha e rende alguns pontos.
function popFlat(f) {
  removeBall(f);
  const gain = Math.round(FLAT_PTS * QUARTERS[S.q].mult);
  S.score += gain; S.pops++;
  burst(f.x, f.y, FLAT, false);
  popText(f.x, f.y + f.r * 0.6, `+${fmt(gain)}`, false);
  sound.puff();
  missionEvent('pop');
}

function shake() {
  if (S.over || S.shakes <= 0) return;
  S.shakes--; S.trauma = 1; S.jiggle = 1;
  for (const b of world.bodies) { b.vy += rand(5, 10); b.vx += rand(-5, 5); b.w += rand(-8, 8); b.landed = true; }
  sound.shake(); missionEvent('shake'); refreshHud();
}

// Trocar: a bola do carrinho vai para a fila e a próxima vem para o carrinho.
function swap() {
  if (S.over || S.swap < 1) return;
  if (S.cur === null) { S.wantSwap = true; return; } // apertou entre uma bola e outra: troca assim que a próxima chegar
  const same = S.cur === S.next;
  [S.cur, S.next] = [S.next, S.cur];
  S.held = 0;
  if (!same) { S.swap = 0; S.swapK = 0; } // duas iguais: a troca não muda nada, então não gasta a carga
  sound.swap(); refreshHud();
}

function gameOver() {
  S.over = true; S.cur = null; S.wantSwap = false;
  const prevBest = S.best, isDaily = S.mode === 'daily';
  let newBest = false;
  if (S.score > S.best) { S.best = S.score; newBest = true; try { localStorage.setItem('bolada.best', String(S.best)); } catch (e) { /* segue sem salvar */ } }
  // desafio do dia: a primeira partida terminada do dia vira o resultado oficial; as seguintes são treino
  let official = false;
  if (isDaily && !S.practice) {
    const r = recordDaily(daily, { date: S.day, score: S.score, q: S.q, maxTier: S.maxTier, drops: S.drops }, today());
    daily = r.state; official = r.recorded;
    if (official) saveDaily();
  }
  $('overTitle').textContent = !isDaily ? 'Fim de jogo' : official ? 'Desafio do dia' : 'Fim do treino';
  $('finalScore').textContent = fmt(S.score);
  let rec = newBest ? 'Novo recorde' : `Recorde ${fmt(S.best)}`;
  if (official) rec = `Resultado oficial de ${dayLabel(S.day)}${newBest ? ' · novo recorde' : ''}`;
  else if (isDaily) rec = daily.last ? `Treino · oficial de ${dayLabel(daily.last.date)}: ${fmt(daily.last.score)}` : 'Treino';
  $('recordLine').textContent = rec;
  $('recordLine').classList.toggle('new', newBest || official);
  const streak = currentStreak(daily, today());
  $('streakLine').hidden = !isDaily;
  $('streakLine').textContent = streak > 0 ? `Sequência: ${streak} ${streak === 1 ? 'dia' : 'dias seguidos'} · melhor: ${daily.best}` : 'Sequência: nenhum dia ainda';
  $('reachedImg').src = thumbs[S.maxTier]; $('reachedName').textContent = BALLS[S.maxTier].name;
  $('statsLine').textContent = `${QUARTERS[S.q].name} · ${S.drops} ${S.drops === 1 ? 'bola solta' : 'bolas soltas'} · ${S.cleared} ${S.cleared === 1 ? 'missão cumprida' : 'missões cumpridas'}`;
  const near = nearLine(prevBest);
  $('nearLine').hidden = !near;
  if (near) { $('nearTag').textContent = near.tag; $('nearText').textContent = near.text; }
  // partida que atravessou a meia-noite: o desafio de hoje ainda não tem resultado, então a próxima não é treino
  $('again').textContent = !isDaily ? 'Jogar de novo' : played(daily, today()) ? 'Treinar de novo' : 'Jogar o desafio de hoje';
  $('overMode').textContent = isDaily ? 'Jogo livre' : played(daily, today()) ? 'Treinar o desafio' : 'Desafio do dia';
  $('copy').hidden = !(isDaily && daily.last);
  resetShare();
  $('banner').classList.remove('on');
  $('over').classList.add('on'); $('over').setAttribute('aria-hidden', 'false');
  sound.over(); refreshHud(); refreshMode();
  // no resultado oficial o foco vai para "Copiar resultado"; nas outras partidas, para o botão de jogar de novo
  setTimeout(() => $(official ? 'copy' : 'again').focus({ preventScroll: true }), 300);
}

// "Quase lá": o que faltou por menos nesta partida (ver nearMiss em daily.js). prevBest = recorde antes dela.
function nearLine(prevBest) {
  const q = QUARTERS[S.q], nq = QUARTERS[S.q + 1], counts = [];
  for (const b of world.bodies) if (!b.inert) counts[b.tier] = (counts[b.tier] || 0) + 1;
  const m = nearMiss({
    score: S.score, best: prevBest, drops: S.drops, from: q.from, nextFrom: nq ? nq.from : 0,
    maxTier: S.maxTier, mergesLeft: S.maxTier < TOP ? mergesToNext(counts, S.maxTier) : 0,
  });
  if (!m) return null;
  const lead = (one, many) => (m.n === 1 ? `Faltou 1 ${one}` : `Faltaram ${fmt(m.n)} ${many}`);
  let text;
  if (m.kind === 'record') text = `${lead('ponto', 'pontos')} para o recorde`;
  else if (m.kind === 'quarter') text = `${lead('bola', 'bolas')} para ${nq.name === 'Prorrogação' ? 'a prorrogação' : `o ${nq.name}`}`;
  else text = `${lead('fusão', 'fusões')} para ${S.maxTier + 1 === TOP ? 'o' : 'a'} ${ballWords(S.maxTier + 1)}`;
  return { tag: m.rel <= 0.25 ? 'Quase lá' : 'Próxima meta', text, kind: m.kind, n: m.n, rel: m.rel };
}

// Texto do último resultado oficial, para colar numa conversa.
function resultText() {
  const l = daily.last;
  if (!l) return '';
  return shareText({ date: l.date, score: l.score, drops: l.drops, quarter: QUARTERS[l.q].name, ball: BALLS[l.maxTier].name }, currentStreak(daily, today()));
}

// Copia o resultado. O jogo pode rodar dentro de um quadro (iframe) que bloqueia a área de transferência: se a API nova
// falhar, tenta o comando antigo com o texto selecionado; se nem isso der, o texto fica à mostra para copiar à mão.
let copyTimer = 0;
async function copyResult() {
  const text = resultText(), box = $('shareBox'), btn = $('copy');
  if (!text) return;
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { /* bloqueada ou inexistente: segue para o plano B */ }
  if (!ok) {
    box.hidden = false; box.value = text; box.focus({ preventScroll: true }); box.select();
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    if (ok) btn.focus({ preventScroll: true });
  }
  if (ok) box.hidden = true; // some também a caixa que uma tentativa anterior sem sucesso deixou aberta
  btn.textContent = ok ? 'Copiado' : 'Copiar resultado';
  $('copyNote').textContent = ok ? 'Resultado copiado. É só colar na conversa.' : 'Não deu para copiar sozinho. O texto está selecionado: copie com o atalho do teclado ou segurando o dedo nele.';
  if (!ok) $('copyNote').scrollIntoView({ block: 'nearest' }); // em tela baixa a caixa nasce abaixo da dobra
  clearTimeout(copyTimer);
  if (ok) copyTimer = setTimeout(() => { btn.textContent = 'Copiar resultado'; $('copyNote').textContent = ''; }, 2600);
  return ok;
}
function resetShare() {
  clearTimeout(copyTimer);
  $('shareBox').hidden = true; $('copyNote').textContent = ''; $('copy').textContent = 'Copiar resultado';
}

// ------------------------------------------------------------------ missões
// Três por vez, de tipos diferentes. Campos: type, t (categoria da bola ou nível do combo), n (meta), p (progresso), done.

const boardMax = () => world.bodies.reduce((m, b) => (b.inert ? m : Math.max(m, b.tier)), 0);
const ballWords = (t, n = 1) => (t === TOP ? 'globo de espelhos' : `${n > 1 ? 'bolas' : 'bola'} de ${BALLS[t].name.toLowerCase().replace(/^bola de /, '')}`);
const mergeCount = (t, lvl) => (t <= 4 ? 4 : 3) + (lvl >= 3 ? 1 : 0);
const validMission = (m) => !!m && MISSION_TYPES.includes(m.type) && m.n >= 1 && m.p >= 0 && Number.isFinite(m.n + m.p + m.t) && (m.type === 'combo' || !!BALLS[m.t]);

function missionText(m) {
  if (m.type === 'combo') return `Faça um combo x${m.t}`;
  if (m.type === 'merge') return `Faça ${m.n} ${ballWords(m.t, m.n)}`;
  if (m.type === 'reach') return m.t === TOP ? 'Chegue ao globo de espelhos' : `Chegue à ${ballWords(m.t)}`;
  if (m.type === 'flat') return `Estoure ${m.n} bolas murchas`;
  if (m.type === 'noshake') return `Solte ${m.n} bolas sem sacudir`;
  return `Solte ${m.n} bolas sem acender a linha`;
}

// lvl = trios já cumpridos nesta partida: as metas sobem aos poucos. rng = de onde vem o sorteio (ver newMissions).
function makeMission(type, lvl, rng) {
  const m = { type, t: 0, n: 1, p: 0, done: false };
  if (type === 'combo') m.t = Math.min(6, 4 + (lvl >> 1));
  else if (type === 'merge') { m.t = 2 + Math.floor(rng() * 3) + Math.min(lvl, 2); m.n = mergeCount(m.t, lvl); }
  else if (type === 'reach') m.t = Math.min(TOP, Math.max(6, boardMax() + 1)); // uma acima da maior bola do tanque
  else if (type === 'flat') m.n = lvl >= 2 ? 3 : 2;
  else if (type === 'noshake') m.n = Math.min(30, 15 + 5 * lvl);
  else m.n = Math.min(22, 10 + 4 * lvl);
  return m;
}

function newMissions() {
  // no desafio do dia cada trio sai de um gerador próprio (data e número do trio): o sorteio é o mesmo para todo mundo
  const rng = S.mode === 'daily' ? seeded(`${S.day}:missoes:${S.round}`) : Math.random;
  const all = MISSION_TYPES.slice();
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  // com um globo de espelhos no tanque não existe "bola acima" para pedir; bola murcha só aparece do 2º quarto em diante
  const types = all.filter((t) => (t !== 'reach' || boardMax() < TOP) && (t !== 'flat' || S.q >= 1));
  const ms = types.slice(0, 3).map((t) => makeMission(t, S.round, rng));
  const reach = ms.find((m) => m.type === 'reach'), mg = ms.find((m) => m.type === 'merge');
  if (reach && mg && mg.t >= reach.t) { mg.t = reach.t - 1; mg.n = mergeCount(mg.t, S.round); } // evita pedir a mesma bola duas vezes
  S.missions = ms; S.missionT = 0;
  refreshMissions();
}

// kind: 'merge' (arg = categoria da bola que nasceu), 'drop', 'shake', 'lit' (linha de perigo acesa) ou 'pop' (murcha estourada)
function missionEvent(kind, arg) {
  if (S.over) return;
  let dirty = false;
  for (const m of S.missions) {
    if (m.done) continue;
    const before = m.p;
    if (kind === 'merge') {
      if (m.type === 'combo') { if (S.combo >= m.t) m.p = 1; }
      else if ((m.type === 'merge' || m.type === 'reach') && arg === m.t) m.p++;
    } else if (kind === 'drop') { if (m.type === 'noshake' || m.type === 'calm') m.p++; }
    else if (kind === 'shake') { if (m.type === 'noshake') m.p = 0; }
    else if (kind === 'lit') { if (m.type === 'calm') m.p = 0; }
    else if (kind === 'pop') { if (m.type === 'flat') m.p++; }
    if (m.p !== before) dirty = true;
    if (m.p >= m.n) completeMission(m);
  }
  if (dirty) refreshMissions();
}

// Recompensa: pontos (com o multiplicador do quarto) e o Trocar recarregado. O trio completo dá bônus e +1 Sacudir.
function completeMission(m) {
  const mult = QUARTERS[S.q].mult, pts = Math.round(MISSION_PTS * mult);
  m.done = true; m.p = m.n; S.cleared++;
  S.score += pts;
  const charged = S.swap < 1;
  S.swap = 1; S.swapK = 0;
  if (charged) replay($('swap'), 'pulse');
  notify({ small: 'Missão cumprida', strong: `+${fmt(pts)}${charged ? ' · Trocar pronto' : ''}` });
  sound.mission();
  replay($('missions').children[S.missions.indexOf(m)], 'flash');
  if (S.missions.every((x) => x.done)) {
    const full = S.shakes >= SHAKE_MAX; // sem espaço para a carga: ela vira pontos
    const bonus = Math.round((TRIO_PTS + (full ? TRIO_EXTRA : 0)) * mult);
    S.score += bonus; if (!full) S.shakes++;
    S.round++; S.missionT = 1.8; // as três ficam marcadas por um instante antes de virem as novas
    notify({ small: 'Três missões cumpridas', strong: `+${fmt(bonus)}${full ? '' : ' · +1 Sacudir'}` });
    sound.fanfare(523);
  }
  refreshHud();
}

function refreshMissions() {
  const lis = $('missions').children;
  for (let i = 0; i < lis.length; i++) {
    const m = S.missions[i], li = lis[i];
    li.style.visibility = m ? '' : 'hidden';
    if (!m) continue;
    li.classList.toggle('done', m.done);
    li.children[1].textContent = missionText(m);
    li.children[2].textContent = m.done || m.n === 1 ? '' : `${m.p}/${m.n}`;
  }
}

// reinicia uma animação CSS de classe (pulso do botão, brilho da missão)
function replay(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

// ------------------------------------------------------------------ efeitos

const FX_N = 420;
let fxPoints, fxPos, fxCol, fxVel = new Float32Array(FX_N * 3), fxLife = new Float32Array(FX_N), fxBase = new Float32Array(FX_N * 3), fxI = 0;
const flashes = [];

function setupFx() {
  fxPos = new Float32Array(FX_N * 3); fxCol = new Float32Array(FX_N * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(fxPos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(fxCol, 3));
  fxPoints = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.2, map: stage.softDisc, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  fxPoints.frustumCulled = false; stage.tank.add(fxPoints);
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: stage.softDisc, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    s.visible = false; stage.tank.add(s); flashes.push({ s, t: 1, r: 1 });
  }
}

const tmpColor = new THREE.Color();
function burst(x, y, tier, mega) {
  const size = tier === FLAT ? 3 : tier; // a murcha solta um punhado de faíscas, como uma bola pequena
  const r = CATALOG[tier].r, n = mega ? 120 : Math.round(12 + size * 4);
  tmpColor.set(CATALOG[tier].accent);
  for (let k = 0; k < n; k++) {
    const i = fxI; fxI = (fxI + 1) % FX_N;
    const a = rand(0, Math.PI * 2), sp = rand(2, 7 + size) * (mega ? 1.6 : 1);
    fxPos[i * 3] = x + Math.cos(a) * r * 0.7; fxPos[i * 3 + 1] = BASE + y + Math.sin(a) * r * 0.7; fxPos[i * 3 + 2] = rand(0.2, r + 0.4);
    fxVel[i * 3] = Math.cos(a) * sp; fxVel[i * 3 + 1] = Math.sin(a) * sp + 2; fxVel[i * 3 + 2] = rand(-1, 2);
    const w = Math.random() < 0.35 ? 1 : 0; // algumas faíscas brancas
    fxBase[i * 3] = mix(tmpColor.r, 1, w) * 1.6; fxBase[i * 3 + 1] = mix(tmpColor.g, 1, w) * 1.6; fxBase[i * 3 + 2] = mix(tmpColor.b, 1, w) * 1.6;
    fxLife[i] = rand(0.45, 0.9);
  }
  const f = flashes.find((q) => q.t >= 1) || flashes[0];
  f.t = 0; f.r = r * (mega ? 3 : 1); f.s.visible = true; f.s.position.set(x, BASE + y, r + 0.3); f.s.material.color.copy(tmpColor).lerp(new THREE.Color(1, 1, 1), 0.5);
}
function mix(a, b, t) { return a + (b - a) * t; }

function updateFx(dt) {
  for (let i = 0; i < FX_N; i++) {
    if (fxLife[i] <= 0) continue;
    fxLife[i] -= dt;
    const k = Math.max(0, fxLife[i]) * 1.6, j = i * 3;
    fxVel[j + 1] -= 16 * dt;
    fxPos[j] += fxVel[j] * dt; fxPos[j + 1] += fxVel[j + 1] * dt; fxPos[j + 2] += fxVel[j + 2] * dt;
    const f = Math.min(1, k);
    fxCol[j] = fxBase[j] * f; fxCol[j + 1] = fxBase[j + 1] * f; fxCol[j + 2] = fxBase[j + 2] * f;
    if (fxLife[i] <= 0) { fxCol[j] = fxCol[j + 1] = fxCol[j + 2] = 0; fxPos[j + 1] = -50; }
  }
  fxPoints.geometry.attributes.position.needsUpdate = true;
  fxPoints.geometry.attributes.color.needsUpdate = true;
  for (const f of flashes) {
    if (f.t >= 1) continue;
    f.t = Math.min(1, f.t + dt / 0.32);
    const e = 1 - (1 - f.t) * (1 - f.t);
    f.s.scale.setScalar(f.r * (2 + 4.5 * e)); f.s.material.opacity = 0.85 * (1 - f.t);
    if (f.t >= 1) f.s.visible = false;
  }
}

function popText(x, y, text, big) {
  v3.set(x, BASE + y, 0.5).project(camera);
  const el = document.createElement('div');
  el.className = big ? 'pop big' : 'pop'; el.textContent = text;
  el.style.left = `${(v3.x * 0.5 + 0.5) * app.clientWidth}px`; el.style.top = `${(-v3.y * 0.5 + 0.5) * app.clientHeight}px`;
  $('pops').appendChild(el);
  setTimeout(() => el.remove(), 950);
}

// Avisos no rodapé (bola nova, missão cumprida): entram em fila, um de cada vez.
const notes = [];
let noteBusy = false;
function notify(n) {
  if (notes.length >= 4) notes.shift();
  notes.push(n);
  if (!noteBusy) nextNote();
}
function nextNote() {
  const n = notes.shift(), el = $('toast');
  if (!n) { noteBusy = false; return; }
  noteBusy = true;
  el.classList.toggle('plain', !n.img);
  if (n.img) $('toastImg').src = n.img;
  $('toastSmall').textContent = n.small; $('toastName').textContent = n.strong;
  el.classList.add('on');
  // com mais avisos esperando, cada um fica menos tempo
  setTimeout(() => { el.classList.remove('on'); setTimeout(nextNote, 320); }, notes.length ? 1400 : 2200);
}

// Faixa grande sobre o tanque, para a virada de quarto.
let bannerTimer = 0;
function banner(title, sub) {
  $('bannerTitle').textContent = title; $('bannerSub').textContent = sub;
  $('banner').classList.add('on');
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => $('banner').classList.remove('on'), 2400);
}

// ------------------------------------------------------------------ placar

function buildHud() {
  const evo = $('evo');
  BALLS.forEach((b, i) => {
    const li = document.createElement('li'), img = document.createElement('img');
    img.src = thumbs[i]; img.alt = b.name; img.title = b.name; li.appendChild(img); evo.appendChild(li);
  });
  $('shake').addEventListener('click', () => { sound.unlock(); shake(); canvas.focus({ preventScroll: true }); });
  $('swap').addEventListener('click', () => { sound.unlock(); swap(); canvas.focus({ preventScroll: true }); });
  $('mute').addEventListener('click', toggleMute);
  $('restart').addEventListener('click', () => { sound.unlock(); newGame(); canvas.focus({ preventScroll: true }); });
  $('again').addEventListener('click', () => { sound.unlock(); newGame(); canvas.focus({ preventScroll: true }); });
  const flip = () => setMode(S.mode === 'daily' ? 'free' : 'daily');
  $('daily').addEventListener('click', flip);
  $('overMode').addEventListener('click', flip);
  $('copy').addEventListener('click', () => { copyResult(); });
}

// Etiqueta do modo, ao lado do nome do jogo: convida para o desafio do dia ou mostra o que está sendo jogado.
function refreshMode() {
  const chip = $('daily'), on = S.mode === 'daily', done = played(daily, today());
  chip.classList.toggle('on', on); chip.classList.toggle('done', !on && done); chip.classList.toggle('due', !on && !done);
  chip.setAttribute('aria-pressed', String(on));
  $('dailyLbl').textContent = on && S.practice ? 'Treino' : 'Desafio';
  $('dailyMore').textContent = on ? ` ${dayLabel(S.day)}` : ' do dia';
  chip.setAttribute('aria-label', on ? `${S.practice ? 'Treino do desafio' : 'Desafio'} de ${dayLabel(S.day)} em andamento. Voltar ao jogo livre.`
    : done ? 'Desafio do dia feito. Jogar de novo como treino.' : 'Jogar o desafio do dia');
  chip.title = on ? 'Voltar ao jogo livre'
    : done ? 'O desafio de hoje já tem resultado oficial. Jogar de novo vale como treino.'
      : 'Desafio do dia: as mesmas bolas para todo mundo. A primeira partida terminada vale como resultado oficial.';
}

function toggleMute() {
  sound.unlock();
  const m = !sound.muted; sound.setMuted(m);
  $('mute').setAttribute('aria-pressed', String(m));
}

let lastNext = -1;
function refreshHud(force) {
  // no treino do desafio, a linha do recorde mostra o resultado oficial do dia, que é o número a bater
  const practice = S.mode === 'daily' && S.practice && !!daily.last;
  $('bestLbl').textContent = practice ? 'Oficial' : 'Recorde';
  $('best').textContent = fmt(practice ? daily.last.score : Math.max(S.best, S.score));
  if (S.next !== lastNext || force) {
    lastNext = S.next; $('nextImg').src = thumbs[S.next]; $('nextImg').alt = CATALOG[S.next].name;
    $('nextBox').classList.toggle('flat', S.next === FLAT);
  }
  // poderes: o fundo do botão enche conforme a recarga
  const sk = $('shake'), sw = $('swap'), shakeFull = S.shakes >= SHAKE_MAX, swapReady = S.swap >= 1;
  $('shakes').textContent = S.shakes; sk.disabled = S.shakes <= 0 || S.over;
  sk.classList.toggle('full', shakeFull);
  $('shakeMeter').style.transform = `scaleX(${shakeFull ? 1 : S.since / SHAKE_NEED})`;
  sk.setAttribute('aria-label', `Sacudir: ${S.shakes} ${S.shakes === 1 ? 'carga' : 'cargas'}`);
  sw.disabled = !swapReady || S.over;
  sw.classList.toggle('full', swapReady);
  $('swapMeter').style.transform = `scaleX(${swapReady ? 1 : S.swapK / SWAP_NEED})`;
  sw.setAttribute('aria-label', swapReady ? 'Trocar: pronto' : `Trocar: volta em ${SWAP_NEED - S.swapK} ${SWAP_NEED - S.swapK === 1 ? 'bola' : 'bolas'}`);
  // quarto: nome, multiplicador e quanto falta para o próximo
  const q = QUARTERS[S.q], nq = QUARTERS[S.q + 1];
  $('qName').textContent = q.name; $('qMult').textContent = `x${dec(q.mult)}`;
  $('qFill').style.transform = `scaleX(${nq ? clamp((S.drops - q.from) / (nq.from - q.from), 0, 1) : 1})`;
  const lis = $('evo').children;
  for (let i = 0; i < lis.length; i++) { lis[i].classList.toggle('seen', i <= Math.max(S.maxTier, 4)); lis[i].classList.toggle('top', i === S.maxTier); }
  if (force) { $('score').textContent = fmt(S.shown); refreshMissions(); refreshMode(); }
}

// ------------------------------------------------------------------ controles

function setPointer(e) {
  const r = canvas.getBoundingClientRect();
  pointer.nx = ((e.clientX - r.left) / r.width) * 2 - 1; pointer.ny = -((e.clientY - r.top) / r.height) * 2 + 1;
  pointer.active = true;
}
const ray = new THREE.Raycaster(), aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), ndc = new THREE.Vector2();
function aimFromPointer() {
  ndc.set(pointer.nx, pointer.ny); ray.setFromCamera(ndc, camera);
  if (ray.ray.intersectPlane(aimPlane, v3)) S.aimTarget = v3.x;
}

function bindInput() {
  window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || pointer.down) { setPointer(e); } });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button > 0) return;
    sound.unlock(); pointer.down = true; setPointer(e); aimFromPointer();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* sem captura: o toque continua funcionando */ }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!pointer.down) return;
    pointer.down = false; setPointer(e); aimFromPointer(); drop();
    if (e.pointerType !== 'mouse') pointer.active = false;
  });
  canvas.addEventListener('pointercancel', () => { pointer.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.target instanceof HTMLTextAreaElement) return; // caixa do resultado: as teclas servem para selecionar e copiar
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') { keys.left = true; pointer.active = false; e.preventDefault(); }
    else if (k === 'arrowright' || k === 'd') { keys.right = true; pointer.active = false; e.preventDefault(); }
    else if (k === ' ' || k === 'enter' || k === 'arrowdown') { e.preventDefault(); if (e.repeat) return; sound.unlock(); if (S.over) newGame(); else drop(); }
    else if (k === 's') { sound.unlock(); shake(); }
    else if (k === 't') { if (e.repeat) return; sound.unlock(); swap(); }
    else if (k === 'm') toggleMute();
    else if (k === 'r') { sound.unlock(); newGame(); }
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    if (k === 'arrowright' || k === 'd') keys.right = false;
  });
  window.addEventListener('blur', () => { keys.left = keys.right = false; });
  // a página pode ficar aberta de um dia para o outro: ao voltar a ela, a etiqueta do desafio confere a data de novo
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshMode(); });
  new ResizeObserver(resize).observe(app);
}

// ------------------------------------------------------------------ quadro a quadro

let last = 0, acc = 0, slow = 0, frames = 0, shownCombo = 0;
const camPos = new THREE.Vector3(0, 9.2, 40);
const discoA = new THREE.Color(), baseRim = new THREE.Color(0x9fc4ff), baseFill = new THREE.Color(0xcfe0ff);

function loop(now) { requestAnimationFrame(loop); frame(now); }

// fixedDt só é usado em teste, para avançar o jogo sem depender do relógio
function frame(now, fixedDt) {
  const raw = fixedDt ?? (now - last) / 1000; last = now;
  const dt = Math.min(0.05, raw > 0 ? raw : 0.016);
  S.time += dt;

  // desempenho: se o quadro demora, baixa a resolução interna aos poucos
  if (raw > 0 && raw < 0.3 && !document.hidden) { frames++; slow += raw; }
  if (frames >= 90) {
    const avg = slow / frames; frames = 0; slow = 0;
    if (avg > 0.024 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); resize(); }
    else if (avg > 0.03 && bloom.enabled) bloom.enabled = false;
  }

  // mira
  if (pointer.active) aimFromPointer();
  const move = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (move) S.aimTarget += move * 7.5 * dt;
  const rCur = S.cur !== null ? CATALOG[S.cur].r : 0.4;
  S.aimTarget = clamp(S.aimTarget, -HALF + rCur + 0.01, HALF - rCur - 0.01);
  S.aim += (S.aimTarget - S.aim) * (1 - Math.exp(-22 * dt));

  // física em passo fixo
  {
    acc += dt; let n = 0;
    while (acc >= STEP && n < 6) {
      world.step(STEP); acc -= STEP; n++;
      for (let i = 0; i < world.merges.length; i++) merge(world.merges[i][0], world.merges[i][1]);
      for (let i = 0; i < world.hits.length; i++) {
        const h = world.hits[i], who = h.b && h.b.age < h.a.age ? h.b : h.a;
        sound.hit(CATALOG[who.tier].snd, h.v * (0.35 + who.r * 0.5));
      }
    }
    if (n === 6) acc = 0;
  }

  // próxima bola no carrinho
  if (S.cool > 0) {
    S.cool -= dt;
    if (S.cool <= 0 && !S.over) {
      S.cur = S.next; S.next = pickBall(); S.held = 0;
      if (S.next === FLAT) {
        sound.sag();
        if (!S.flatSeen) { S.flatSeen = true; notify({ img: thumbs[FLAT], small: 'Bola murcha na fila', strong: 'Funda ao lado dela' }); }
      }
      if (S.wantSwap) { S.wantSwap = false; swap(); }
      refreshHud();
    }
  }
  if (S.missionT > 0) { S.missionT -= dt; if (S.missionT <= 0 && !S.over) newMissions(); }
  if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }
  if (S.combo !== shownCombo) {
    shownCombo = S.combo;
    $('combo').classList.toggle('on', S.combo > 1);
    if (S.combo > 1) $('combo').textContent = `Combo x${S.combo}`;
  }

  // limite: bola parada acima da linha por tempo demais encerra o jogo (o prazo encurta a cada quarto)
  const limit = QUARTERS[S.q].limit;
  let worst = 0, hasDisco = false;
  for (const b of world.bodies) {
    syncBall(b, dt);
    if (b.tier === TOP) hasDisco = true;
    if (b.landed && b.age > 1 && b.y + b.r > LINE) {
      b.overT += dt; worst = Math.max(worst, b.overT);
      if (b.overT > limit && !S.over) gameOver();
    } else b.overT = 0;
  }
  const danger = worst / limit;
  if (worst > LIT) missionEvent('lit');
  S.danger += ((S.over ? 0.5 : Math.min(1, danger * 1.5)) - S.danger) * (1 - Math.exp(-6 * dt));
  if (danger > 0.08 && !S.over) { S.tickT -= dt; if (S.tickT <= 0) { S.tickT = 0.55; sound.tick(); } } else S.tickT = 0;
  const pulse = 0.6 + 0.4 * Math.sin(S.time * 11);
  stage.lineMat.color.setRGB(1, 1 - S.danger * 0.85, 1 - S.danger * 0.9).multiplyScalar(1 + S.danger * 2.2 * pulse);
  stage.lineMat.opacity = 0.3 + 0.7 * S.danger;
  grade.uniforms.uDanger.value = S.danger * (0.5 + 0.5 * pulse);
  grade.uniforms.uTime.value = S.time % 10;

  // carrinho, haste e bola presa
  const car = stage.carriage;
  car.position.x = S.aim;
  S.held = Math.min(1, S.held + dt / 0.22);
  const show = S.cur !== null;
  heldMesh.visible = show;
  const r = show ? CATALOG[S.cur].r : 0.3, e = 1 - Math.pow(1 - S.held, 3);
  if (show) {
    if (heldMesh.material !== mats[S.cur]) { heldMesh.material = mats[S.cur]; heldMesh.geometry = geoOf(S.cur); heldMesh.rotation.set(0.15, -0.25, 0); }
    heldMesh.position.set(S.aim, BASE + DROP, 0); heldMesh.scale.setScalar(r * (0.3 + 0.7 * e));
    heldMesh.rotation.z = Math.sin(S.time * 1.3) * 0.06 - (S.aimTarget - S.aim) * 0.25;
  }
  const cupY = show ? (DROP + r * (0.3 + 0.7 * e)) - RAIL + 0.06 : -0.45;
  stage.cup.position.y += (cupY - stage.cup.position.y) * (1 - Math.exp(-20 * dt));
  const rodLen = Math.max(0.05, -0.25 - stage.cup.position.y);
  stage.rod.scale.y = rodLen; stage.rod.position.y = -0.25 - rodLen / 2;
  stage.led.material.color.setHex(show ? 0x66ff99 : 0xff5533);

  // guia de mira até onde a bola vai encostar
  const g = stage.guide;
  g.visible = show && !S.over;
  if (show) {
    let land = 0;
    for (const b of world.bodies) {
      const dx = Math.abs(b.x - S.aim), rr = b.r + r;
      if (dx < rr && b.landed) land = Math.max(land, b.y + Math.sqrt(rr * rr - dx * dx) - r);
    }
    const y0 = DROP - r - 0.08, len = Math.max(0.01, y0 - land);
    g.position.set(S.aim, BASE + land + len / 2, 0.02); g.scale.y = len;
    stage.dash.repeat.y = len * 1.7; stage.dash.offset.y = (S.time * 0.9) % 1;
  }

  // placar com contagem
  if (S.shown !== S.score) {
    S.shown += (S.score - S.shown) * (1 - Math.exp(-12 * dt));
    if (Math.abs(S.score - S.shown) < 1) S.shown = S.score;
    $('score').textContent = fmt(S.shown);
  }

  updateFx(dt);

  // modo discoteca quando existe um globo de espelhos
  S.disco += ((hasDisco ? 1 : 0) - S.disco) * (1 - Math.exp(-2 * dt));
  if (S.disco > 0.01) {
    stage.lights.rim.color.copy(baseRim).lerp(discoA.setHSL((S.time * 0.23) % 1, 0.95, 0.6), S.disco);
    stage.lights.fill.color.copy(baseFill).lerp(discoA.setHSL((S.time * 0.23 + 0.45) % 1, 0.9, 0.62), S.disco * 0.85);
  }
  for (const b of stage.bokeh) b.material.opacity = b.userData.o * (0.75 + 0.25 * Math.sin(S.time * 0.7 + b.userData.p)) * (1 + S.disco);
  stage.dust.rotation.y = S.time * 0.012;

  // câmera: leve paralaxe com o ponteiro, tremor nos impactos
  S.trauma = Math.max(0, S.trauma - dt * 1.6); S.jiggle = Math.max(0, S.jiggle - dt * 2.2);
  const px = reduceMotion ? 0 : (pointer.active ? pointer.nx : Math.sin(S.time * 0.25) * 0.35);
  const py = reduceMotion ? 0 : (pointer.active ? pointer.ny : 0);
  camPos.x += (px * 2.3 - camPos.x) * (1 - Math.exp(-2.5 * dt));
  camPos.y += (camLook.y + 3.45 + py * 0.9 - camPos.y) * (1 - Math.exp(-2.5 * dt));
  const sh = reduceMotion ? 0 : S.trauma * S.trauma * 0.28;
  camera.position.set(camPos.x + Math.sin(S.time * 61) * sh, camPos.y + Math.sin(S.time * 73 + 1) * sh, S.camDist);
  camera.lookAt(camLook);
  stage.tank.position.x = reduceMotion ? 0 : Math.sin(S.time * 55) * 0.09 * S.jiggle;
  stage.tank.rotation.z = reduceMotion ? 0 : Math.sin(S.time * 47) * 0.006 * S.jiggle;

  composer.render();
}

// ------------------------------------------------------------------ início

async function boot(saved) {
  try {
    await ensureFonts();
    setupRenderer();
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    mats = await buildMaterials(aniso, (k) => { $('loadBar').style.width = `${Math.round(k * 100)}%`; });
    thumbs = makeThumbs();
    heldMesh = new THREE.Mesh(ballGeo, mats[0]); heldMesh.castShadow = true; stage.tank.add(heldMesh);
    if (matchMedia('(pointer: coarse)').matches) $('hint').textContent = 'Arraste para mirar e solte o dedo. Duas bolas iguais viram a próxima.';
    setupFx(); buildHud(); bindInput(); resize();
    // o resultado do desafio também viaja no estado salvo: vale quando o navegador não deixa usar o armazenamento
    if (saved && saved.daily) daily = newerDaily(daily, cleanDaily(saved.daily, QUARTERS.length - 1, TOP));
    newGame(saved && saved.balls ? saved : null);
    window.claude?.hot?.snapshot?.(() => ({
      // entre uma bola e outra o carrinho está vazio: a da fila vira a atual e a seguinte é sorteada de novo ao restaurar
      score: S.score, cur: S.cur ?? S.next, next: S.cur === null ? null : S.next, maxTier: S.maxTier, shakes: S.shakes, since: S.since, started: S.started,
      drops: S.drops, swap: S.swap, swapK: S.swapK, round: S.round, cleared: S.cleared, missions: S.missions.map((m) => ({ ...m })),
      mode: S.mode, day: S.day, practice: S.practice, picks: S.picks, lastFlat: S.lastFlat, pops: S.pops, flatSeen: S.flatSeen, daily,
      balls: S.over ? null : world.bodies.map((b) => [b.tier, +b.x.toFixed(3), +b.y.toFixed(3)]),
    }));
    last = performance.now();
    requestAnimationFrame(loop);
    $('loading').classList.add('done');
    window.boladaLoad?.ready();
    // gancho de teste, só quando rodando na própria máquina
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__bolada = {
      S, world, BALLS, CATALOG, FLAT, QUARTERS, addBall, drop, shake, swap, newGame, gameOver, frame, missionEvent, newMissions, thumbs, stage, sound,
      setMode, pickBall, popFlat, nearLine, resultText, copyResult,
      setPixelRatio(v) { pixelRatio = v; resize(); }, get renderer() { return renderer; },
      // desafio do dia: fingir outra data e ler ou trocar o resultado guardado
      setToday(key) { fakeToday = key || null; refreshMode(); }, get daily() { return daily; },
      setDaily(d) { daily = cleanDaily(d, QUARTERS.length - 1, TOP); saveDaily(); refreshHud(true); },
    };
  } catch (err) {
    console.error(err);
    $('loadText').textContent = 'Não deu para iniciar o jogo.';
    const f = $('fail'); f.hidden = false;
    f.textContent = `O navegador precisa de WebGL 2 ligado. Detalhe do erro: ${err && err.name ? err.name + ': ' : ''}${err && err.message ? err.message : err}`;
  }
}

// O visualizador do artefato pode devolver o estado salvo antes de uma atualização da página.
// Se ele não responder logo, o jogo começa do zero em vez de ficar esperando.
let started = false;
const start = (d) => { if (started) return; started = true; boot(d || {}); };
if (window.claude?.hot?.ready) {
  try { window.claude.hot.ready(start); } catch (e) { /* segue sem estado salvo */ }
  setTimeout(() => start(window.claude?.hot?.data ?? {}), 1200);
} else start(window.claude?.hot?.data ?? {});
