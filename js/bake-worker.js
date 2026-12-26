// Calcula a textura de uma bola fora da thread principal.
import { bakeBall } from './bake.js';

self.onmessage = (e) => {
  const out = bakeBall(e.data.tier);
  const buffers = Object.values(out).map((img) => img.data.buffer);
  self.postMessage({ tier: e.data.tier, out }, buffers);
};
