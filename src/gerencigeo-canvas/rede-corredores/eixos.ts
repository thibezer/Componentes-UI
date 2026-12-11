import type { Par } from '../feature_types';
import type { NoRede, RamoNo } from './tipos';

/*
 * Eixos da rede (L2, puro): limpeza, colagem das pontas no eixo vizinho (alonga quem parou antes, apara quem passou um
 * pouco) e os nós (cruzamentos e entroncamentos) com os braços que saem de cada um. Metros, plano local.
 */

const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const EPS = 1e-9;

export interface EixoLimpo {
  id: string;
  pontos: Par[];
}

/** Vértices finitos, sem repetidos em sequência; `null` com menos de 2 ou comprimento quase nulo. */
export function limparEixo(pontos: unknown): Par[] | null {
  if (!Array.isArray(pontos)) return null;
  const saida: Par[] = [];
  for (const p of pontos) {
    if (!Array.isArray(p) || !fin(p[0]) || !fin(p[1])) continue;
    const u = saida[saida.length - 1];
    if (!u || Math.hypot(p[0] - u[0], p[1] - u[1]) > 1e-6) saida.push([p[0], p[1]]);
  }
  if (saida.length < 2) return null;
  let comp = 0;
  for (let i = 1; i < saida.length; i++) comp += Math.hypot(saida[i][0] - saida[i - 1][0], saida[i][1] - saida[i - 1][1]);
  return comp > 1e-3 ? saida : null;
}

/**
 * Interseção da reta `o + s·d` com o segmento `a–b`: devolve `s` (ao longo de `d`, unitário) ou `null` se paralelos ou se o
 * ponto cai fora do segmento (com folga mínima nas pontas).
 */
function raioSegmento(o: Par, d: Par, a: Par, b: Par): number | null {
  const ex = b[0] - a[0];
  const ey = b[1] - a[1];
  const den = d[0] * ey - d[1] * ex;
  if (Math.abs(den) < 1e-12) return null;
  const wx = a[0] - o[0];
  const wy = a[1] - o[1];
  const s = (wx * ey - wy * ex) / den;
  const u = (wx * d[1] - wy * d[0]) / den;
  if (u < -1e-9 || u > 1 + 1e-9) return null;
  return s;
}

/**
 * Cola cada ponta no eixo vizinho mais próximo ao longo da direção do último trecho: alonga até `tol` m quando a ponta parou
 * antes, apara quando passou até `tol` m (mas nunca além do último trecho). Pontas que já tocam outro eixo ficam como estão.
 */
export function colarPontas(eixos: EixoLimpo[], tol: number): EixoLimpo[] {
  if (!(tol > 0)) return eixos.map((e) => ({ id: e.id, pontos: e.pontos.map((p) => [p[0], p[1]] as Par) }));
  const saida = eixos.map((e) => ({ id: e.id, pontos: e.pontos.map((p) => [p[0], p[1]] as Par) }));
  for (let k = 0; k < saida.length; k++) {
    for (const ponta of ['inicio', 'fim'] as const) {
      const pts = saida[k].pontos;
      const n = pts.length;
      const fim = ponta === 'fim' ? pts[n - 1] : pts[0];
      const ant = ponta === 'fim' ? pts[n - 2] : pts[1];
      const ultimo = Math.hypot(fim[0] - ant[0], fim[1] - ant[1]);
      if (!(ultimo > EPS)) continue;
      const d: Par = [(fim[0] - ant[0]) / ultimo, (fim[1] - ant[1]) / ultimo];
      let melhor: number | null = null;
      for (let j = 0; j < saida.length; j++) {
        if (j === k) continue;
        const outros = saida[j].pontos;
        for (let i = 0; i < outros.length - 1; i++) {
          const s = raioSegmento(fim, d, outros[i], outros[i + 1]);
          if (s === null || s > tol || s < -Math.min(tol, ultimo * 0.999)) continue;
          if (melhor === null || Math.abs(s) < Math.abs(melhor)) melhor = s;
        }
      }
      if (melhor === null || Math.abs(melhor) < 1e-6) continue;
      const novo: Par = [fim[0] + d[0] * melhor, fim[1] + d[1] * melhor];
      if (ponta === 'fim') pts[n - 1] = novo;
      else pts[0] = novo;
    }
  }
  return saida;
}

interface Toque {
  ponto: Par;
  eixo: number;
  /** Distância do início do eixo até o toque. */
  distancia: number;
}

function comprimentos(pts: Par[]): number[] {
  const acum = [0];
  for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return acum;
}

/** Tangente unitária do eixo na `distancia` (no sentido do eixo). */
function tangente(pts: Par[], acum: number[], distancia: number, sentido: 'adiante' | 'atras'): Par | null {
  const n = pts.length;
  let i = 0;
  if (sentido === 'adiante') {
    while (i < n - 2 && acum[i + 1] <= distancia + 1e-6) i++;
  } else {
    while (i < n - 2 && acum[i + 1] < distancia - 1e-6) i++;
  }
  const dx = pts[i + 1][0] - pts[i][0];
  const dy = pts[i + 1][1] - pts[i][1];
  const l = Math.hypot(dx, dy);
  if (!(l > EPS)) return null;
  return sentido === 'adiante' ? [dx / l, dy / l] : [-dx / l, -dy / l];
}

/**
 * Nós da rede: pontos onde dois ou mais eixos se tocam (cruzam, entroncam ou se encontram nas pontas), agrupando toques a
 * menos de `juntar` m. Cada eixo dá um braço por sentido que existe a partir do nó (ponta = um braço; meio = dois).
 */
export function nosDaRede(eixos: EixoLimpo[], juntar = 0.5): NoRede[] {
  const toques: Toque[] = [];
  const acums = eixos.map((e) => comprimentos(e.pontos));
  for (let a = 0; a < eixos.length; a++) {
    const pa = eixos[a].pontos;
    for (let b = a + 1; b < eixos.length; b++) {
      const pb = eixos[b].pontos;
      for (let i = 0; i < pa.length - 1; i++) {
        const p1 = pa[i];
        const p2 = pa[i + 1];
        const rx = p2[0] - p1[0];
        const ry = p2[1] - p1[1];
        for (let j = 0; j < pb.length - 1; j++) {
          const q1 = pb[j];
          const q2 = pb[j + 1];
          const sx = q2[0] - q1[0];
          const sy = q2[1] - q1[1];
          const den = rx * sy - ry * sx;
          if (Math.abs(den) < 1e-12) continue;
          const wx = q1[0] - p1[0];
          const wy = q1[1] - p1[1];
          const t = (wx * sy - wy * sx) / den;
          const u = (wx * ry - wy * rx) / den;
          const folgaT = 1e-6 / Math.max(Math.hypot(rx, ry), EPS);
          const folgaU = 1e-6 / Math.max(Math.hypot(sx, sy), EPS);
          if (t < -folgaT || t > 1 + folgaT || u < -folgaU || u > 1 + folgaU) continue;
          const tc = Math.min(1, Math.max(0, t));
          const uc = Math.min(1, Math.max(0, u));
          const ponto: Par = [p1[0] + rx * tc, p1[1] + ry * tc];
          toques.push({ ponto, eixo: a, distancia: acums[a][i] + Math.hypot(rx, ry) * tc });
          toques.push({ ponto, eixo: b, distancia: acums[b][j] + Math.hypot(sx, sy) * uc });
        }
      }
    }
  }
  // agrupa por proximidade
  const grupos: Toque[][] = [];
  const centros: Par[] = [];
  for (const t of toques) {
    let g = -1;
    for (let k = 0; k < centros.length; k++) {
      if (Math.hypot(centros[k][0] - t.ponto[0], centros[k][1] - t.ponto[1]) <= juntar) {
        g = k;
        break;
      }
    }
    if (g < 0) {
      grupos.push([t]);
      centros.push([t.ponto[0], t.ponto[1]]);
    } else {
      grupos[g].push(t);
    }
  }
  const nos: NoRede[] = [];
  for (let k = 0; k < grupos.length; k++) {
    const porEixo = new Map<number, Toque>();
    for (const t of grupos[k]) if (!porEixo.has(t.eixo)) porEixo.set(t.eixo, t);
    if (porEixo.size < 2) continue;
    const ponto: Par = [0, 0];
    for (const t of grupos[k]) {
      ponto[0] += t.ponto[0] / grupos[k].length;
      ponto[1] += t.ponto[1] / grupos[k].length;
    }
    const ramos: RamoNo[] = [];
    for (const [e, t] of porEixo) {
      const pts = eixos[e].pontos;
      const total = acums[e][acums[e].length - 1];
      const tolPonta = Math.max(juntar, 1e-6);
      if (t.distancia < total - tolPonta) {
        const d = tangente(pts, acums[e], t.distancia, 'adiante');
        if (d) ramos.push({ eixoId: eixos[e].id, direcao: d, angulo: anguloGraus(d), distancia: t.distancia, sentido: 'adiante', recuos: [] });
      }
      if (t.distancia > tolPonta) {
        const d = tangente(pts, acums[e], t.distancia, 'atras');
        if (d) ramos.push({ eixoId: eixos[e].id, direcao: d, angulo: anguloGraus(d), distancia: t.distancia, sentido: 'atras', recuos: [] });
      }
    }
    ramos.sort((x, y) => x.angulo - y.angulo);
    nos.push({ ponto, eixos: [...porEixo.keys()].map((e) => eixos[e].id), ramos });
  }
  return nos;
}

function anguloGraus(d: Par): number {
  const a = (Math.atan2(d[1], d[0]) * 180) / Math.PI;
  return a < 0 ? a + 360 : a;
}
