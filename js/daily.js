// Desafio do dia: sorteio com semente, datas, sequência de dias, linha "quase lá" e texto para copiar.
// Este arquivo só faz contas (sem DOM, sem three), para poder rodar e ser conferido no Node.

// ---------------------------------------------------------------- sorteio com semente

// Texto -> número de 32 bits (FNV-1a com uma mistura final, para datas vizinhas darem sementes bem diferentes).
export function hashText(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}

// Gerador mulberry32: mesma semente, mesmos números em qualquer navegador. skip = quantos números já foram usados
// (para retomar uma partida salva no ponto em que o sorteio parou).
export function seeded(text, skip = 0) {
  let a = hashText(text);
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < skip; i++) next();
  return next;
}

// ---------------------------------------------------------------- datas (sempre no fuso de quem joga)

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const two = (n) => String(n).padStart(2, '0');

export const dateKey = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

// Número do dia desde 1970, ou NaN se o texto não for uma data AAAA-MM-DD.
export function dayNumber(key) {
  const m = DAY.exec(typeof key === 'string' ? key : '');
  return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : NaN;
}
export const isDay = (key) => Number.isFinite(dayNumber(key));
export const dayDiff = (from, to) => dayNumber(to) - dayNumber(from);
export function dayLabel(key, withYear) {
  const m = DAY.exec(key || '');
  return m ? `${m[3]}/${m[2]}${withYear ? `/${m[1]}` : ''}` : '';
}

// ---------------------------------------------------------------- resultado oficial e sequência de dias
// Estado guardado: { v, last: { date, score, q, maxTier, drops } | null, streak, best }.
// last = último desafio terminado; streak = dias seguidos até last; best = maior sequência já feita.

export const emptyDaily = () => ({ v: 1, last: null, streak: 0, best: 0 });

// Limpa o que veio do armazenamento (ou de outra versão do jogo): o que estiver fora do formato vira estado vazio.
export function cleanDaily(raw, maxQ, maxTier) {
  const o = emptyDaily();
  if (!raw || typeof raw !== 'object') return o;
  const int = (v, max) => Math.min(max, Math.max(0, Math.floor(Number(v)) || 0));
  o.best = int(raw.best, 1e5);
  const l = raw.last;
  if (l && typeof l === 'object' && isDay(l.date)) {
    o.last = { date: l.date, score: int(l.score, 1e9), q: int(l.q, maxQ), maxTier: int(l.maxTier, maxTier), drops: int(l.drops, 1e6) };
    o.streak = Math.max(1, int(raw.streak, 1e5));
    o.best = Math.max(o.best, o.streak);
  }
  return o;
}

// Entre dois estados (o do navegador e o que veio de uma atualização da página), fica o que tem o desafio mais recente.
export function newerDaily(a, b) {
  if (!b.last) return a;
  if (!a.last) return b;
  return dayDiff(a.last.date, b.last.date) > 0 ? b : a;
}

// Um resultado mais de um dia à frente de hoje só aparece se o relógio do aparelho andou para trás:
// nesse caso a sequência recomeça, em vez de o desafio ficar travado até aquela data chegar.
// Um dia de diferença é tolerado, porque acontece em viagem entre fusos.
function settle(state, today) {
  return state.last && dayDiff(today, state.last.date) > 1 ? { ...emptyDaily(), best: state.best } : state;
}

// O desafio deste dia já tem resultado oficial?
export function played(state, day) {
  const s = settle(state, day);
  return !!s.last && dayDiff(s.last.date, day) <= 0;
}

// Sequência que vale hoje: conta se o último desafio terminado foi hoje ou ontem.
// Pular um dia só zera o contador; a melhor sequência continua guardada.
export function currentStreak(state, today) {
  const s = settle(state, today);
  return s.last && dayDiff(s.last.date, today) <= 1 ? s.streak : 0;
}

// Registra um desafio terminado. Só o primeiro de cada dia vale: devolve recorded = false quando o dia já tinha resultado.
export function recordDaily(state, result, today = result.date) {
  const s = settle(state, today);
  if (s.last && dayDiff(s.last.date, result.date) <= 0) return { state: s, recorded: false };
  const streak = s.last && dayDiff(s.last.date, result.date) === 1 ? s.streak + 1 : 1;
  return { state: { v: 1, last: { ...result }, streak, best: Math.max(s.best, streak) }, recorded: true };
}

// ---------------------------------------------------------------- "quase lá"

// Quantas fusões faltam, com as bolas que estão no tanque, para nascer a bola seguinte à maior (top).
// counts[t] = quantas bolas da categoria t existem. Infinity quando não há bolas suficientes.
export function mergesToNext(counts, top) {
  let need = 2, merges = 0;
  for (let t = top; t >= 0; t--) {
    merges += need / 2;
    const lack = Math.max(0, need - (counts[t] || 0));
    if (!lack) return merges;
    need = lack * 2;
  }
  return Infinity;
}

// Entre o que faltou na partida, escolhe o que ficou mais perto em termos relativos (quanto faltou dividido pelo passo inteiro):
// pontos para o recorde (sobre o recorde), bolas para o próximo quarto (sobre o tamanho do quarto) e fusões para a
// próxima bola (sobre os degraus já subidos na ordem das bolas). Devolve { kind, n, rel } ou null.
// best = recorde antes desta partida; from/nextFrom = bola que abre o quarto atual e o próximo (nextFrom 0 = não há próximo).
export function nearMiss({ score, best, drops, from, nextFrom, maxTier, mergesLeft }) {
  const c = [];
  if (best > score) c.push({ kind: 'record', n: best - score, rel: (best - score) / best });
  if (nextFrom > drops) c.push({ kind: 'quarter', n: nextFrom - drops, rel: (nextFrom - drops) / (nextFrom - from) });
  if (mergesLeft >= 1 && mergesLeft <= 3) c.push({ kind: 'merge', n: mergesLeft, rel: mergesLeft / (maxTier + 1) });
  c.sort((a, b) => a.rel - b.rel);
  return c[0] || null;
}

// ---------------------------------------------------------------- texto para copiar

// Resultado em poucas linhas, para colar numa conversa. Sem link.
// r = { date, score, drops, quarter (nome do quarto), ball (nome da maior bola) }.
export function shareText(r, streak) {
  const pts = Math.round(r.score).toLocaleString('pt-BR');
  const lines = [
    `Bolada 3D · desafio de ${dayLabel(r.date, true)}`,
    `${pts} ${r.score === 1 ? 'ponto' : 'pontos'} · ${r.quarter} · ${r.drops} ${r.drops === 1 ? 'bola solta' : 'bolas soltas'}`,
    `Maior bola: ${r.ball}`,
  ];
  if (streak > 0) lines.push(`Sequência: ${streak} ${streak === 1 ? 'dia' : 'dias seguidos'}`);
  return lines.join('\n');
}
