// Cenário: quadra de madeira, tanque de vidro, trilho com o carrinho que segura a bola,
// luzes e o mapa de ambiente (as "caixas de luz" que aparecem refletidas nas bolas).
import * as THREE from 'three';

// Medidas em unidades do jogo (1 unidade ≈ 10 cm). y da física = y do mundo - BASE.
export const TANK = { W: 8.4, D: 5.2, GH: 10.4, BASE: 0.8, LINE: 9.4, DROP: 11.5, RAIL: 12.9 };

function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export function buildEnvironment(renderer) {
  const s = new THREE.Scene();
  const shellGeo = new THREE.SphereGeometry(50, 32, 16);
  const pos = shellGeo.attributes.position, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.smoothstep(pos.getY(i) / 50, -0.5, 0.05);
    col[i * 3] = THREE.MathUtils.lerp(0.30, 0.016, t); col[i * 3 + 1] = THREE.MathUtils.lerp(0.19, 0.02, t); col[i * 3 + 2] = THREE.MathUtils.lerp(0.10, 0.03, t);
  }
  shellGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  s.add(new THREE.Mesh(shellGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false })));
  const panel = (w, h, p, color, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(p[0], p[1], p[2]); m.lookAt(0, 2, 0); s.add(m);
  };
  panel(16, 16, [0, 22, 2], 0xffffff, 4.5);     // teto
  panel(9, 14, [-17, 9, 12], 0xfff0dc, 9);      // luz principal, quente
  panel(3, 16, [19, 6, 5], 0xcfe0ff, 6);        // faixa fria à direita
  panel(2, 14, [-11, 8, -20], 0xbcd4ff, 4);
  panel(2, 14, [12, 8, -20], 0xbcd4ff, 4);
  panel(30, 12, [0, 4, 28], 0xffffff, 0.45);    // preenchimento frontal
  const dot = new THREE.SphereGeometry(0.45, 8, 6), r = rng(11);
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ color: new THREE.Color(i % 3 ? 0xfff2dd : 0xbfd6ff).multiplyScalar(30), toneMapped: false }));
    m.position.set((r() - 0.5) * 50, 14 + r() * 12, (r() - 0.5) * 50); s.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(s, 0.03).texture;
  pmrem.dispose();
  return tex;
}

function plankTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), r = rng(5), COLS = 20, pw = S / COLS;
  g.fillStyle = '#b98a57'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < COLS; i++) {
    let y = -r() * 500;
    while (y < S) {
      const len = 280 + r() * 460, hue = 30 + r() * 6, sat = 44 + r() * 12, lit = 56 + r() * 12;
      g.fillStyle = `hsl(${hue} ${sat}% ${lit}%)`;
      g.fillRect(i * pw, y, pw, len);
      if (y + len > S) g.fillRect(i * pw, y - S, pw, len); // repete no topo para a textura emendar
      for (let k = 0; k < 9; k++) {
        const gx = i * pw + r() * pw, a = 0.03 + r() * 0.06;
        g.strokeStyle = r() > 0.5 ? `rgba(70,40,15,${a})` : `rgba(255,235,200,${a})`; g.lineWidth = 0.6 + r() * 1.6;
        for (const oy of [0, -S]) { g.beginPath(); g.moveTo(gx, y + oy); g.bezierCurveTo(gx + (r() - 0.5) * 6, y + oy + len * 0.3, gx + (r() - 0.5) * 6, y + oy + len * 0.7, gx + (r() - 0.5) * 4, y + oy + len); g.stroke(); }
      }
      g.fillStyle = 'rgba(40,22,8,.55)';
      g.fillRect(i * pw, ((y + len) % S + S) % S - 1, pw, 2);
      y += len;
    }
    g.fillStyle = 'rgba(40,22,8,.45)'; g.fillRect(i * pw - 0.75, 0, 1.5, S);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function courtLinesTexture() {
  const S = 2048, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), u = S / 44; // textura cobre 44 x 44 unidades
  g.translate(S / 2, S / 2);
  g.fillStyle = 'rgba(17,78,122,.9)'; g.beginPath(); g.arc(0, 0, 9.2 * u, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(244,240,230,.96)'; g.lineWidth = 0.34 * u;
  g.beginPath(); g.arc(0, 0, 9.2 * u, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(-22 * u, 0); g.lineTo(-9.2 * u, 0); g.moveTo(9.2 * u, 0); g.lineTo(22 * u, 0); g.stroke();
  g.strokeStyle = 'rgba(244,240,230,.5)'; g.lineWidth = 0.1 * u;
  g.beginPath(); g.arc(0, 0, 6.4 * u, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function plateTexture() {
  const c = document.createElement('canvas'); c.width = 768; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#d9b36a'); gr.addColorStop(0.5, '#b98a3c'); gr.addColorStop(1, '#8e6526');
  g.fillStyle = gr; g.fillRect(0, 0, 768, 128);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,240,200,${Math.random() * 0.06})`; g.fillRect(0, Math.random() * 128, 768, 1); }
  g.fillStyle = '#231707'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 86px "Big Shoulders Display", Impact, sans-serif';
  if ('letterSpacing' in g) g.letterSpacing = '14px';
  g.fillText('BOLADA', 384 + 7, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function softDisc(ring) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  if (ring) { gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(0.8, 'rgba(255,255,255,.7)'); gr.addColorStop(0.9, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); }
  else { gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); }
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function dashTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 32;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 15);
  const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function buildStage(scene, renderer) {
  const { W, D, GH, BASE, LINE, RAIL } = TANK;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const out = {};

  scene.background = new THREE.Color(0x05070a);
  scene.fog = new THREE.Fog(0x05070a, 46, 110);
  scene.environment = buildEnvironment(renderer);
  scene.environmentIntensity = 0.6;

  // ---- luzes
  const key = new THREE.DirectionalLight(0xfff0dc, 3.0);
  key.position.set(-8, 21, 14); key.target.position.set(0, 6, 0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -10, near: 2, far: 60 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.035; key.shadow.radius = 4;
  const fill = new THREE.DirectionalLight(0xcfe0ff, 0.85);
  fill.position.set(11, 9, 13); fill.target.position.set(0, 6, 0);
  fill.castShadow = true; fill.shadow.mapSize.set(1024, 1024);
  Object.assign(fill.shadow.camera, { left: -11, right: 11, top: 11, bottom: -10, near: 2, far: 60 });
  fill.shadow.bias = -0.0006; fill.shadow.normalBias = 0.05; fill.shadow.radius = 7;
  const rim = new THREE.SpotLight(0x9fc4ff, 520, 70, 0.55, 0.7, 2);
  rim.position.set(3, 22, -15); rim.target.position.set(0, 6, 0);
  scene.add(key, key.target, fill, fill.target, rim, rim.target);
  out.lights = { key, fill, rim };

  // ---- quadra
  const planks = plankTexture(); planks.repeat.set(9, 9); planks.anisotropy = aniso;
  const floorGeo = new THREE.PlaneGeometry(115.2, 115.2, 48, 48);
  const fp = floorGeo.attributes.position, fc = new Float32Array(fp.count * 3);
  for (let i = 0; i < fp.count; i++) {
    const k = 1 - 0.93 * THREE.MathUtils.smoothstep(Math.hypot(fp.getX(i), fp.getY(i) * 1.15), 10, 34);
    fc[i * 3] = fc[i * 3 + 1] = fc[i * 3 + 2] = k;
  }
  floorGeo.setAttribute('color', new THREE.BufferAttribute(fc, 3));
  const floor = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({ map: planks, roughness: 0.3, metalness: 0, vertexColors: true, envMapIntensity: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const linesTex = courtLinesTexture(); linesTex.anisotropy = aniso;
  const lines = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), new THREE.MeshStandardMaterial({ map: linesTex, transparent: true, roughness: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  lines.rotation.x = -Math.PI / 2; lines.position.y = 0.004; lines.receiveShadow = true; scene.add(lines);

  // ---- tanque
  const tank = new THREE.Group(); scene.add(tank); out.tank = tank;
  const dark = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.42, metalness: 0.85 });
  const alu = new THREE.MeshStandardMaterial({ color: 0xc3c8d0, roughness: 0.28, metalness: 1 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc79a4a, roughness: 0.3, metalness: 1 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.85, metalness: 0 });
  const box = (w, h, d, x, y, z, mat, shadow = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = shadow; tank.add(m); return m;
  };
  box(W + 1.0, BASE - 0.08, D + 1.0, 0, (BASE - 0.08) / 2, 0, dark);
  box(W + 1.08, 0.08, D + 1.08, 0, BASE - 0.04, 0, brass);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0x1d2b30, roughness: 0.92 }));
  mat.rotation.x = -Math.PI / 2; mat.position.y = BASE + 0.002; mat.receiveShadow = true; tank.add(mat);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.45), new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.38, metalness: 0.45 }));
  plate.position.set(0, (BASE - 0.08) / 2, (D + 1.0) / 2 + 0.004); tank.add(plate);

  const glass = new THREE.MeshPhysicalMaterial({ color: 0xdff3ec, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.05, envMapIntensity: 2.6, depthWrite: false });
  const edge = new THREE.MeshStandardMaterial({ color: 0x8fe6c8, emissive: 0x2f8f74, emissiveIntensity: 0.5, roughness: 0.12, transparent: true, opacity: 0.8 });
  const T = 0.07, gy = BASE + GH / 2, top = BASE + GH;
  out.glassFront = box(W + 2 * T, GH, T, 0, gy, D / 2 + T / 2, glass, false);
  box(W + 2 * T, GH, T, 0, gy, -D / 2 - T / 2, glass, false);
  box(T, GH, D, -W / 2 - T / 2, gy, 0, glass, false);
  box(T, GH, D, W / 2 + T / 2, gy, 0, glass, false);
  out.glassFront.renderOrder = 5;
  for (const z of [D / 2 + T / 2, -D / 2 - T / 2]) box(W + 2 * T, 0.02, T, 0, top + 0.01, z, edge, false);
  for (const x of [-W / 2 - T / 2, W / 2 + T / 2]) box(T, 0.02, D, x, top + 0.01, 0, edge, false);
  const px = W / 2 + 0.1, pz = D / 2 + 0.1;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.13, GH + 0.1, 0.13, sx * px, BASE + (GH + 0.1) / 2, sz * pz, dark);
  for (const sz of [-1, 1]) box(W + 0.33, 0.1, 0.13, 0, top + 0.08, sz * pz, dark);
  for (const sx of [-1, 1]) box(0.13, 0.1, D + 0.33, sx * px, top + 0.08, 0, dark);

  // trilho e carrinho
  const railY = BASE + RAIL;
  for (const sx of [-1, 1]) box(0.14, railY - top, 0.3, sx * (px + 0.02), (railY + top) / 2 + 0.05, 0, dark);
  box(W + 0.9, 0.2, 0.26, 0, railY, 0, alu);
  for (const sx of [-1, 1]) box(0.12, 0.32, 0.38, sx * (W / 2 + 0.5), railY, 0, dark);
  const car = new THREE.Group(); car.position.set(0, railY, 0); tank.add(car); out.carriage = car;
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.5, 0.62), dark); body.castShadow = true; car.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.07, 0.07, 0.64), new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.4, emissive: 0xff5a00, emissiveIntensity: 0.25 })); stripe.position.y = 0.1; car.add(stripe);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), new THREE.MeshBasicMaterial({ color: 0x66ff99, toneMapped: false })); led.position.set(0.36, -0.08, 0.32); car.add(led); out.led = led;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 16), alu); rod.castShadow = true; car.add(rod); out.rod = rod;
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.2, 0.14, 24), rubber); cup.castShadow = true; car.add(cup); out.cup = cup;

  // linha de limite, pintada nos vidros
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, toneMapped: false, depthWrite: false });
  out.lineMat = lineMat;
  const ly = BASE + LINE;
  for (const z of [-D / 2 + 0.01, D / 2 - 0.01]) box(W, 0.035, 0.01, 0, ly, z, lineMat, false);
  for (const x of [-W / 2 + 0.01, W / 2 - 0.01]) box(0.01, 0.035, D, x, ly, 0, lineMat, false);

  // guia de mira
  const dash = dashTexture();
  const guide = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, alphaMap: dash, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false }));
  tank.add(guide); out.guide = guide; out.dash = dash;

  // ---- fundo: luzes do ginásio fora de foco
  const bokehTex = softDisc(true), r = rng(23);
  out.bokeh = [];
  for (let i = 0; i < 36; i++) {
    const warm = r() > 0.4;
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: bokehTex, color: warm ? (r() > 0.5 ? 0xffb066 : 0xffe2b0) : 0x8fb8ff, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.03 + r() * 0.09, depthWrite: false, fog: false }));
    m.position.set((r() - 0.5) * 150, 3 + r() * r() * 44, -42 - r() * 50);
    m.scale.setScalar(1.6 + r() * 3.8); m.userData.o = m.material.opacity; m.userData.p = r() * 6.28;
    scene.add(m); out.bokeh.push(m);
  }

  // poeira na luz
  const N = 110, dp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { dp[i * 3] = (r() - 0.5) * 26; dp[i * 3 + 1] = 0.5 + r() * 17; dp[i * 3 + 2] = -5 + r() * 16; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  out.dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.09, map: softDisc(false), transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffe9c8 }));
  scene.add(out.dust);
  out.softDisc = softDisc(false);
  return out;
}
