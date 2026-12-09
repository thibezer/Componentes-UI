/*
 * Corredor (L2, puro): o polígono de uma faixa de largura constante ao longo de uma linha (pista e calçada de uma rua, por
 * exemplo). Trabalha em metros no referencial local. Nunca lança: devolve `null` quando a faixa não existe.
 */
import type { Par } from '../feature_types';

const EPS = 1e-9;
const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Tira vértices repetidos em sequência e não finitos; `null` se sobrar menos de 2. */
function limpar(linha: readonly Par[]): Par[] | null {
  const saida: Par[] = [];
  for (const p of linha) {
    if (!Array.isArray(p) || !fin(p[0]) || !fin(p[1])) return null;
    const u = saida[saida.length - 1];
    if (!u || Math.hypot(p[0] - u[0], p[1] - u[1]) > EPS) saida.push([p[0], p[1]]);
  }
  return saida.length >= 2 ? saida : null;
}

/**
 * A polilinha paralela a `s` m (positivo = esquerda). Quinas em mitra; na volta de fora, se a ponta passar de `limiteMitra`
 * vezes `|s|`, vira chanfro (2 pontos).
 */
function paralela(p: readonly Par[], s: number, limiteMitra: number): Par[] {
  if (Math.abs(s) < 1e-12) return p.map((q) => [q[0], q[1]] as Par);
  const n = p.length;
  const dir: Par[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = p[i + 1][0] - p[i][0];
    const dy = p[i + 1][1] - p[i][1];
    const len = Math.hypot(dx, dy);
    dir.push([dx / len, dy / len]);
  }
  const normal = (u: Par): Par => [-u[1], u[0]];
  const saida: Par[] = [];
  const n0 = normal(dir[0]);
  saida.push([p[0][0] + s * n0[0], p[0][1] + s * n0[1]]);
  for (let i = 1; i < n - 1; i++) {
    const u1 = dir[i - 1];
    const u2 = dir[i];
    const n1 = normal(u1);
    const n2 = normal(u2);
    const k = 1 + (u1[0] * u2[0] + u1[1] * u2[1]); // 1 + cos(giro)
    const cruz = u1[0] * u2[1] - u1[1] * u2[0];
    const P = p[i];
    const razao = k > 1e-12 ? Math.sqrt(2 / k) : Infinity; // comprimento da ponta / |s|
    const externo = s * cruz < 0;
    if ((externo && razao > limiteMitra) || razao > 50) {
      saida.push([P[0] + s * n1[0], P[1] + s * n1[1]], [P[0] + s * n2[0], P[1] + s * n2[1]]);
    } else {
      saida.push([P[0] + (s * (n1[0] + n2[0])) / k, P[1] + (s * (n1[1] + n2[1])) / k]);
    }
  }
  const nf = normal(dir[n - 2]);
  saida.push([p[n - 1][0] + s * nf[0], p[n - 1][1] + s * nf[1]]);
  return saida;
}

function area(anel: readonly Par[]): number {
  let s = 0;
  for (let i = 0; i < anel.length; i++) {
    const [x1, y1] = anel[i];
    const [x2, y2] = anel[(i + 1) % anel.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

/**
 * O anel (sem repetir o 1º vértice) da faixa de `largura` m centrada a `deslocamento` m da linha (positivo = esquerda).
 * `limiteMitra` (padrão 4, entre 1 e 20) limita as pontas nas quinas externas. `null` se a linha for degenerada, a largura não
 * for positiva ou o resultado não tiver área.
 */
export function faixaDeLinha(linha: readonly Par[], deslocamento: number, largura: number, limiteMitra = 4): Par[] | null {
  try {
    if (!fin(deslocamento) || !fin(largura) || !(largura > 0)) return null;
    const lim = fin(limiteMitra) ? Math.min(20, Math.max(1, limiteMitra)) : 4;
    const p = limpar(linha);
    if (!p) return null;
    const esq = paralela(p, deslocamento + largura / 2, lim);
    const dir = paralela(p, deslocamento - largura / 2, lim).reverse();
    const anel = [...esq, ...dir];
    if (anel.length < 3 || !anel.every((q) => fin(q[0]) && fin(q[1]))) return null;
    return area(anel) > EPS ? anel : null;
  } catch {
    return null;
  }
}
