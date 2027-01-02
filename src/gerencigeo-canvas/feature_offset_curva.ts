import type { NoCurva } from './feature_types';
import { amostrarCurva } from './feature_curvas';
import type { Espaco, PlanoLocal, XY } from './espaco/espaco_tipos';
import type { LadoOffset } from './feature_offset_plano';

/*
 * Offset de curvas de Bézier (parte pura, sem DOM). O resultado continua sendo uma curva de nós com alças, não uma
 * polilinha: cada segmento cúbico é deslocado por Hermite (extremos e tangentes exatos; o comprimento das alças vem da
 * curvatura) e subdividido até a curva nova ficar a `distância` constante da original. Nós de canto viram junta em
 * esquadria (limitada a 2,5×) ou chanfro; nós suaves continuam suaves. Não apara laços: se o recuo consome a curva
 * (raio menor que a distância), devolve `null`.
 */

type Cubica = [XY, XY, XY, XY];

const EPS = 1e-9;
const NIVEL_MAX = 6;
const LIMITE_ESQUADRIA = 2.5;
const LIMIAR_CANTO_SEN = Math.sin(Math.PI / 180);

const sub = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]];
const somar = (a: XY, b: XY): XY => [a[0] + b[0], a[1] + b[1]];
const esc = (a: XY, k: number): XY => [a[0] * k, a[1] * k];
const cruz = (a: XY, b: XY): number => a[0] * b[1] - a[1] * b[0];
const norma = (a: XY): number => Math.hypot(a[0], a[1]);
const dist = (a: XY, b: XY): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const finito = (p: XY): boolean => Number.isFinite(p[0]) && Number.isFinite(p[1]);

function unitario(v: XY): XY | null {
  const n = norma(v);
  return n > EPS && Number.isFinite(n) ? [v[0] / n, v[1] / n] : null;
}

function pontoDaCubica(c: Cubica, t: number): XY {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
  return [a * c[0][0] + b * c[1][0] + d * c[2][0] + e * c[3][0], a * c[0][1] + b * c[1][1] + d * c[2][1] + e * c[3][1]];
}

function dividir(c: Cubica, t: number): [Cubica, Cubica] {
  const mix = (a: XY, b: XY): XY => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const ab = mix(c[0], c[1]), bc = mix(c[1], c[2]), cd = mix(c[2], c[3]);
  const abc = mix(ab, bc), bcd = mix(bc, cd);
  const m = mix(abc, bcd);
  return [[c[0], ab, abc, m], [m, bcd, cd, c[3]]];
}

/** Tangente unitária numa ponta, mesmo com alça de comprimento zero (cai para o próximo ponto de controle). */
function tangenteNaPonta(c: Cubica, fim: boolean): XY | null {
  const candidatas = fim ? [sub(c[3], c[2]), sub(c[3], c[1]), sub(c[3], c[0])] : [sub(c[1], c[0]), sub(c[2], c[0]), sub(c[3], c[0])];
  for (const v of candidatas) {
    const u = unitario(v);
    if (u) return u;
  }
  return null;
}

/** Curvatura com sinal (positiva = curva para a esquerda) numa ponta da cúbica. */
function curvaturaNaPonta(c: Cubica, fim: boolean): number {
  const v1 = fim ? sub(c[2], c[1]) : sub(c[1], c[0]);
  const v2 = fim ? sub(c[3], c[2]) : sub(c[2], c[1]);
  const l = norma(fim ? v2 : v1);
  return l > EPS ? ((2 / 3) * cruz(v1, v2)) / (l * l * l) : 0;
}

/** Menor distância do ponto à poligonal. */
function distanciaAoCaminho(p: XY, caminho: XY[], fechado: boolean): number {
  let menor = Infinity;
  const n = fechado ? caminho.length : caminho.length - 1;
  for (let i = 0; i < n; i++) {
    const a = caminho[i];
    const b = caminho[(i + 1) % caminho.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const q = dx * dx + dy * dy;
    const t = q > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / q)) : 0;
    const d = Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
    if (d < menor) menor = d;
  }
  return menor;
}

/**
 * Canto interno: corta o fim de `a` e o começo de `b` onde as duas curvas se cruzam (a interseção mais próxima do canto).
 * Amostra as duas e refina pelo parâmetro; `null` se não se cruzam.
 */
function cortar(a: Cubica, b: Cubica): [Cubica, Cubica] | null {
  const N = 32;
  const pa: XY[] = [];
  const pb: XY[] = [];
  for (let i = 0; i <= N; i++) {
    pa.push(pontoDaCubica(a, i / N));
    pb.push(pontoDaCubica(b, i / N));
  }
  for (let i = N - 1; i >= 0; i--) {
    for (let j = 0; j < N; j++) {
      const r = sub(pa[i + 1], pa[i]);
      const q = sub(pb[j + 1], pb[j]);
      const den = cruz(r, q);
      if (Math.abs(den) < 1e-12) continue;
      const w = sub(pb[j], pa[i]);
      const u = cruz(w, q) / den;
      const v = cruz(w, r) / den;
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const ta = (i + u) / N;
      const tb = (j + v) / N;
      const [a1] = dividir(a, ta);
      const [, b2] = dividir(b, tb);
      b2[0] = a1[3];
      return [a1, b2];
    }
  }
  return null;
}

/** Desloca uma cúbica `d` para a esquerda (negativo = direita), subdividindo até a curva nova ficar a `|d|` da original. */
function deslocarCubica(c: Cubica, d: number, nivel: number): Cubica[] | null {
  const t0 = tangenteNaPonta(c, false);
  const t3 = tangenteNaPonta(c, true);
  if (!t0 || !t3) return null;
  const q0 = somar(c[0], esc([-t0[1], t0[0]], d));
  const q3 = somar(c[3], esc([-t3[1], t3[0]], d));
  if (norma(sub(c[1], c[0])) < EPS && norma(sub(c[3], c[2])) < EPS) return [[q0, q0, q3, q3]]; // reta
  const f0 = 1 - d * curvaturaNaPonta(c, false);
  const f3 = 1 - d * curvaturaNaPonta(c, true);
  const q1 = somar(q0, esc(sub(c[1], c[0]), Math.max(f0, 0)));
  const q2 = sub(q3, esc(sub(c[3], c[2]), Math.max(f3, 0)));
  const cand: Cubica = [q0, q1, q2, q3];
  if (nivel >= NIVEL_MAX) return [cand];

  let erro = 0;
  if (f0 >= 0.1 && f3 >= 0.1) {
    const ref: XY[] = [];
    for (let i = 0; i <= 16; i++) ref.push(pontoDaCubica(c, i / 16));
    for (const u of [0.25, 0.5, 0.75]) erro = Math.max(erro, Math.abs(distanciaAoCaminho(pontoDaCubica(cand, u), ref, false) - Math.abs(d)));
  } else {
    erro = Infinity; // perto de cúspide: subdivide
  }
  if (erro <= Math.max(Math.abs(d) * 0.05, 1e-7)) return [cand];
  const [a, b] = dividir(c, 0.5);
  const ra = deslocarCubica(a, d, nivel + 1);
  const rb = deslocarCubica(b, d, nivel + 1);
  return ra && rb ? [...ra, ...rb] : null;
}

const alca = (ponto: XY, h: XY): XY | undefined => (dist(ponto, h) > EPS ? h : undefined);

function criarNo(ponto: XY, entrada?: XY, saida?: XY): NoCurva {
  const no: NoCurva = { ponto };
  if (entrada) no.entrada = entrada;
  if (saida) no.saida = saida;
  if (entrada && saida) no.modo = 'suave';
  return no;
}

/** Offset (em XY, `d` > 0 = esquerda) de uma curva de nós já no plano local; `null` se degenerou ou foi consumida pelo recuo. */
export function deslocarCurvaXY(nos: NoCurva[], fechada: boolean, d: number): NoCurva[] | null {
  if (!Number.isFinite(d) || d === 0 || nos.length < (fechada ? 3 : 2)) return null;
  const n = nos.length;
  const nSeg = fechada ? n : n - 1;
  const segs: Cubica[] = [];
  for (let i = 0; i < nSeg; i++) {
    const a = nos[i], b = nos[(i + 1) % n];
    segs.push([a.ponto, a.saida ?? a.ponto, b.entrada ?? b.ponto, b.ponto]);
  }
  const pecas: Cubica[][] = [];
  for (const s of segs) {
    const r = deslocarCubica(s, d, 0);
    if (!r || r.length === 0) return null;
    pecas.push(r);
  }

  const saida: NoCurva[] = [];
  const junta = (k: number): void => {
    // nó entre o segmento k-1 (anterior) e o k, no vértice original `nos[k % n]`
    const ia = (k - 1 + nSeg) % nSeg;
    const ib = k % nSeg;
    const ta = tangenteNaPonta(segs[ia], true);
    const tb = tangenteNaPonta(segs[ib], false);
    const canto = !!ta && !!tb && (Math.abs(cruz(ta, tb)) > LIMIAR_CANTO_SEN || ta[0] * tb[0] + ta[1] * tb[1] < 0);
    if (ta && tb && canto && cruz(ta, tb) * d > 0) {
      // canto interno: apara as duas curvas na interseção
      const ant = pecas[ia];
      const prox = pecas[ib];
      const c = cortar(ant[ant.length - 1], prox[0]);
      if (c) {
        ant[ant.length - 1] = c[0];
        prox[0] = c[1];
      }
    }
    const ant = pecas[ia];
    const prox = pecas[ib];
    const pa = ant[ant.length - 1];
    const pb = prox[0];
    const qa = pa[3], qb = pb[0];
    const ea = alca(qa, pa[2]);
    const sb = alca(qb, pb[1]);
    const marcar = (no: NoCurva): NoCurva => {
      if (no.entrada && no.saida) no.modo = canto ? 'livre' : 'suave';
      return no;
    };
    if (dist(qa, qb) < 1e-7 * (1 + Math.abs(d))) {
      saida.push(marcar(criarNo(qa, ea, sb)));
      return;
    }
    if (!canto) {
      const meio: XY = [(qa[0] + qb[0]) / 2, (qa[1] + qb[1]) / 2];
      const da = sub(meio, qa), db = sub(meio, qb);
      saida.push(marcar(criarNo(meio, ea && somar(ea, da), sb && somar(sb, db))));
      return;
    }
    if (ta && tb) {
      const den = cruz(ta, tb);
      if (Math.abs(den) > 1e-6) {
        const s = cruz(sub(qb, qa), tb) / den;
        const m: XY = somar(qa, esc(ta, s));
        if (finito(m) && dist(m, nos[k % n].ponto) <= Math.max(LIMITE_ESQUADRIA * Math.abs(d), EPS)) {
          // Extensão externa das tangentes até o encontro `m` em quinas reais: mantém as alças das curvas
          // intactas sem puxar a barriga da Bézier para dentro do canto (em nós suaves mantém 1 único nó).
          const extA = (m[0] - qa[0]) * ta[0] + (m[1] - qa[1]) * ta[1];
          const extB = (qb[0] - m[0]) * tb[0] + (qb[1] - m[1]) * tb[1];
          if (canto && extA > EPS && extB > EPS) {
            if (ea && dist(qa, m) > EPS) saida.push(criarNo(qa, ea));
            saida.push(criarNo(m));
            if (sb && dist(qb, m) > EPS) saida.push(criarNo(qb, undefined, sb));
            return;
          }
          const da = sub(m, qa), db = sub(m, qb);
          saida.push(marcar(criarNo(m, ea && somar(ea, da), sb && somar(sb, db))));
          return;
        }
      }
    }
    saida.push(criarNo(qa, ea), criarNo(qb, undefined, sb)); // chanfro
  };
  const interiores = (ps: Cubica[]): void => {
    for (let m = 0; m < ps.length - 1; m++) {
      const a = ps[m], b = ps[m + 1];
      saida.push(criarNo(a[3], alca(a[3], a[2]), alca(b[0], b[1])));
    }
  };

  if (fechada) {
    for (let k = 0; k < nSeg; k++) {
      junta(k);
      interiores(pecas[k]);
    }
  } else {
    saida.push(criarNo(pecas[0][0][0], undefined, alca(pecas[0][0][0], pecas[0][0][1])));
    for (let k = 0; k < nSeg; k++) {
      if (k > 0) junta(k);
      interiores(pecas[k]);
    }
    const ult = pecas[nSeg - 1][pecas[nSeg - 1].length - 1];
    saida.push(criarNo(ult[3], alca(ult[3], ult[2])));
  }

  if (saida.some((no) => !finito(no.ponto) || (no.entrada && !finito(no.entrada)) || (no.saida && !finito(no.saida)))) return null;
  return consumida(nos, saida, fechada, d) ? null : saida;
}

/** O recuo inverteu ou consumiu a curva? Algum ponto do resultado ficou bem mais perto da original que a distância pedida. */
function consumida(orig: NoCurva[], res: NoCurva[], fechada: boolean, d: number): boolean {
  const o = amostrarCurva(orig, fechada, 12) as XY[];
  const r = amostrarCurva(res, fechada, 12) as XY[];
  const minimo = Math.abs(d) * 0.8;
  const passo = Math.max(1, Math.ceil(r.length / 300));
  for (let i = 0; i < r.length; i += passo) {
    if (distanciaAoCaminho(r[i], o, fechada) < minimo) return true;
  }
  return false;
}

function horario(anel: XY[]): boolean {
  let s = 0;
  for (let i = 0; i < anel.length; i++) {
    const a = anel[i], b = anel[(i + 1) % anel.length];
    s += (b[0] - a[0]) * (b[1] + a[1]);
  }
  return s > 0;
}

/**
 * Offset de uma curva de Bézier (nós com alças) a `distancia` (> 0, unidade do espaço) do `lado` do sentido do traçado.
 * Aceita um `Espaco` ou um `PlanoLocal` já construído (ex.: SGL no elipsoide ou UTM no plano).
 * Fechada: `esquerda` = para dentro, `direita` = para fora, em qualquer sentido do anel. Devolve nós novos (com alças),
 * ou `null` se a entrada é inválida ou o recuo consome a curva.
 */
export function offsetCurva(nos: readonly NoCurva[], fechada: boolean, distancia: number, lado: LadoOffset, espacoOuPlano: Espaco | PlanoLocal): NoCurva[] | null {
  if (!Number.isFinite(distancia) || !(distancia > 0)) return null;
  if (!Array.isArray(nos) || nos.length < (fechada ? 3 : 2)) return null;
  const ok = (p: unknown): p is XY => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
  if (nos.some((no) => !no || !ok(no.ponto) || (no.entrada !== undefined && !ok(no.entrada)) || (no.saida !== undefined && !ok(no.saida)))) return null;

  const pl = 'planoLocal' in espacoOuPlano ? espacoOuPlano.planoLocal(nos[0].ponto) : espacoOuPlano;
  let xy: NoCurva[] = nos.map((no) => criarNo(pl.paraXY(no.ponto), no.entrada && pl.paraXY(no.entrada), no.saida && pl.paraXY(no.saida)));
  if (fechada && horario(amostrarCurva(xy, true, 8) as XY[])) {
    xy = [...xy].reverse().map((no) => {
      const novo: NoCurva = { ponto: no.ponto };
      if (no.saida) novo.entrada = no.saida;
      if (no.entrada) novo.saida = no.entrada;
      return novo;
    }); // anti-horário: esquerda = dentro
  }
  const r = deslocarCurvaXY(xy, fechada, lado === 'esquerda' ? distancia : -distancia);
  if (!r) return null;
  return r.map((no) => {
    const novo: NoCurva = { ponto: pl.deXY(no.ponto) };
    if (no.entrada) novo.entrada = pl.deXY(no.entrada);
    if (no.saida) novo.saida = pl.deXY(no.saida);
    if (no.modo) novo.modo = no.modo;
    return novo;
  });
}
