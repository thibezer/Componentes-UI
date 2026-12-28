/* Entidades do DXF → primitivas em XY (ponto, polilinha, círculo, texto), com arcos amostrados e blocos expandidos. */

import { IDENTIDADE, matriz, multiplicar, type Matriz2D } from '../espaco/espaco_matriz';
import { numero, valor, type DocumentoDxf, type EntidadeBruta } from './leitor_pares';
import type { XY } from './sistema';

export type Forma =
  | { tipo: 'ponto'; p: XY }
  | { tipo: 'polilinha'; pontos: XY[]; fechada: boolean }
  | { tipo: 'circulo'; centro: XY; raio: number }
  | { tipo: 'texto'; p: XY; texto: string };

export interface Primitiva {
  forma: Forma;
  camada: string;
  entidade: string;
  /** ACI (1–255) ou cor verdadeira já em hex. */
  cor?: number | string;
  /** Altura (Z) da entidade, quando diferente de zero. */
  z?: number;
}

/** Segmentos por volta completa. */
const SEGMENTOS = 64;
const PROFUNDIDADE_BLOCOS = 8;
const LIMITE_INSERTS = 20000;
const LIMITE_VERTICES = 100000;
const RAD = Math.PI / 180;

const aplicar = (m: Matriz2D, [x, y]: XY): XY => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];

const finito = (p: XY): boolean => Number.isFinite(p[0]) && Number.isFinite(p[1]);

/** Arco de elipse: centro + eixo maior `u` e menor `v`, do parâmetro `t0` varrendo `varredura` radianos. */
function arco(c: XY, u: XY, v: XY, t0: number, varredura: number): XY[] {
  const n = Math.max(2, Math.min(SEGMENTOS * 2, Math.ceil((Math.abs(varredura) / (2 * Math.PI)) * SEGMENTOS)));
  return Array.from({ length: n + 1 }, (_, i): XY => {
    const t = t0 + (varredura * i) / n;
    return [c[0] + u[0] * Math.cos(t) + v[0] * Math.sin(t), c[1] + u[1] * Math.cos(t) + v[1] * Math.sin(t)];
  });
}

/** Vértices intermediários de um trecho com `bulge` (tangente de 1/4 do ângulo do arco). */
function trechoComBulge(a: XY, b: XY, bulge: number): XY[] {
  if (!Number.isFinite(bulge) || Math.abs(bulge) < 1e-9 || Math.abs(bulge) > 1e6) return [b];
  const k = (1 / bulge - bulge) / 4;
  const c: XY = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * k, (a[1] + b[1]) / 2 + (b[0] - a[0]) * k];
  const raio = Math.hypot(a[0] - c[0], a[1] - c[1]);
  const t0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
  const pontos = arco(c, [raio, 0], [0, raio], t0, 4 * Math.atan(bulge)).slice(1);
  pontos[pontos.length - 1] = b;
  return pontos;
}

function polilinha(vertices: Array<{ p: XY; bulge: number }>, fechada: boolean): Forma | null {
  if (vertices.length < 2 || vertices.length > LIMITE_VERTICES || !vertices.every((v) => finito(v.p))) return null;
  const pontos: XY[] = [vertices[0].p];
  const trechos = fechada ? vertices.length : vertices.length - 1;
  for (let i = 0; i < trechos; i++) {
    for (const p of trechoComBulge(pontos[pontos.length - 1], vertices[(i + 1) % vertices.length].p, vertices[i].bulge)) pontos.push(p);
    if (pontos.length > LIMITE_VERTICES) return null;
  }
  const igual = (a: XY, b: XY) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
  const volta = pontos.length > 3 && igual(pontos[0], pontos[pontos.length - 1]);
  if (volta) pontos.pop();
  return { tipo: 'polilinha', pontos, fechada: (fechada || volta) && pontos.length >= 3 };
}

/** B-spline (De Boor, racional quando há pesos). */
function spline(e: EntidadeBruta): Forma | null {
  const grau = numero(e, 71, 3);
  const nos: number[] = [];
  const pesos: number[] = [];
  const controle: XY[] = [];
  const ajuste: XY[] = [];
  for (const [c, v] of e.pares) {
    const n = Number(v);
    if (c === 40) nos.push(n);
    else if (c === 41) pesos.push(n);
    else if (c === 10) controle.push([n, NaN]);
    else if (c === 20 && controle.length) controle[controle.length - 1][1] = n;
    else if (c === 11) ajuste.push([n, NaN]);
    else if (c === 21 && ajuste.length) ajuste[ajuste.length - 1][1] = n;
  }
  const fechada = (numero(e, 70, 0) & 1) === 1;
  const n = controle.length;
  const valida = Number.isInteger(grau) && grau >= 1 && grau <= 10 && n > grau && n <= 2000 &&
    nos.length === n + grau + 1 && nos.every((k, i) => Number.isFinite(k) && (i === 0 || k >= nos[i - 1])) && controle.every(finito);
  if (!valida) return polilinha(ajuste.map((p) => ({ p, bulge: 0 })), fechada);

  const t0 = nos[grau];
  const t1 = nos[n];
  const passos = Math.min(2000, Math.max(16, (n - grau) * 12));
  const pontos: Array<{ p: XY; bulge: number }> = [];
  let k = grau;
  for (let i = 0; i <= passos; i++) {
    const t = t0 + ((t1 - t0) * i) / passos;
    while (k < n - 1 && t >= nos[k + 1]) k++;
    const d = Array.from({ length: grau + 1 }, (_, j) => {
      const q = controle[j + k - grau];
      const w = pesos.length === n && pesos[j + k - grau] > 0 ? pesos[j + k - grau] : 1;
      return [q[0] * w, q[1] * w, w];
    });
    for (let r = 1; r <= grau; r++) {
      for (let j = grau; j >= r; j--) {
        const ini = nos[j + k - grau];
        const den = nos[j + 1 + k - r] - ini;
        const a = den === 0 ? 0 : (t - ini) / den;
        d[j] = d[j].map((v, m) => (1 - a) * d[j - 1][m] + a * v);
      }
    }
    pontos.push({ p: [d[grau][0] / d[grau][2], d[grau][1] / d[grau][2]], bulge: 0 });
  }
  return polilinha(pontos, fechada);
}

/** Desfaz `\U+XXXX`, os códigos `%%` e a formatação do MTEXT. */
export function limparTexto(bruto: string, mtext = false): string {
  let s = bruto.replace(/\\U\+([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  s = s.replace(/%%([cdpuo%])/gi, (_, c: string) => ({ c: 'Ø', d: '°', p: '±', u: '', o: '', '%': '%' })[c.toLowerCase()] ?? '');
  if (mtext) {
    s = s.replace(/\\\\|\\[Pp~]|\\[LlOoKk]|\\[ACcFfHhQTWp][^;\\]*;|\\S([^;]*);|\\[{}]|[{}]/g, (m, fracao?: string) => {
      if (m === '\\\\') return '\\';
      if (m === '\\{' || m === '\\}') return m[1];
      if (m === '\\P' || m === '\\~') return ' ';
      return fracao === undefined ? '' : fracao.replace(/[\^#]/g, '/');
    });
  }
  return s.trim();
}

/** Forma em coordenadas do desenho (antes da transformação do bloco); `null` = inválida; `undefined` = sem suporte. */
function formaDe(e: EntidadeBruta): Forma | null | undefined {
  const xy = (cx = 10, cy = 20): XY => [numero(e, cx), numero(e, cy)];
  switch (e.tipo) {
    case 'POINT': {
      const p = xy();
      return finito(p) ? { tipo: 'ponto', p } : null;
    }
    case 'LINE':
      return polilinha([{ p: xy(), bulge: 0 }, { p: xy(11, 21), bulge: 0 }], false);
    case 'LWPOLYLINE': {
      const vs: Array<{ p: XY; bulge: number }> = [];
      for (const [c, v] of e.pares) {
        const n = v.trim() === '' ? NaN : Number(v);
        if (c === 10) vs.push({ p: [n, NaN], bulge: 0 });
        else if (c === 20 && vs.length) vs[vs.length - 1].p[1] = n;
        else if (c === 42 && vs.length) vs[vs.length - 1].bulge = n;
      }
      return polilinha(vs, (numero(e, 70, 0) & 1) === 1);
    }
    case 'POLYLINE': {
      const flags = numero(e, 70, 0);
      if (flags & (16 | 64)) return undefined; // malhas 3D
      const vs = (e.filhos ?? [])
        .filter((v) => !(numero(v, 70, 0) & 16)) // pontos de controle do ajuste
        .map((v) => ({ p: [numero(v, 10), numero(v, 20)] as XY, bulge: numero(v, 42, 0) }));
      return polilinha(vs, (flags & 1) === 1);
    }
    case 'CIRCLE': {
      const centro = xy();
      const raio = numero(e, 40);
      return finito(centro) && raio > 0 ? { tipo: 'circulo', centro, raio } : null;
    }
    case 'ARC': {
      const c = xy();
      const r = numero(e, 40);
      const a0 = numero(e, 50, 0);
      const a1 = numero(e, 51, 360);
      if (!finito(c) || !(r > 0) || !Number.isFinite(a0) || !Number.isFinite(a1)) return null;
      const varredura = ((((a1 - a0) % 360) + 360) % 360 || 360) * RAD;
      return { tipo: 'polilinha', pontos: arco(c, [r, 0], [0, r], a0 * RAD, varredura), fechada: false };
    }
    case 'ELLIPSE': {
      const c = xy();
      const u = xy(11, 21);
      const razao = numero(e, 40);
      const t0 = numero(e, 41, 0);
      const t1 = numero(e, 42, 2 * Math.PI);
      if (!finito(c) || !finito(u) || !(razao > 0) || !Number.isFinite(t0) || !Number.isFinite(t1) || !(Math.hypot(...u) > 0)) return null;
      const normal = numero(e, 230, 1) < 0 ? -1 : 1;
      let varredura = (t1 - t0) % (2 * Math.PI);
      if (varredura <= 1e-9) varredura += 2 * Math.PI;
      const pontos = arco(c, u, [-u[1] * razao * normal, u[0] * razao * normal], t0, varredura);
      const fechada = varredura > 2 * Math.PI - 1e-6;
      if (fechada) pontos.pop();
      return { tipo: 'polilinha', pontos, fechada };
    }
    case 'SPLINE':
      return spline(e);
    case 'TEXT':
    case 'MTEXT': {
      const mtext = e.tipo === 'MTEXT';
      const bruto = e.pares.filter(([c]) => c === 3).map(([, v]) => v).join('') + (valor(e, 1) ?? '');
      const texto = limparTexto(bruto, mtext);
      // TEXT alinhado (72/73 ≠ 0) usa o segundo ponto
      const alinhado = !mtext && (numero(e, 72, 0) || numero(e, 73, 0)) && finito(xy(11, 21));
      const p = alinhado ? xy(11, 21) : xy();
      return finito(p) && texto ? { tipo: 'texto', p, texto } : null;
    }
    default:
      return undefined;
  }
}

/** Aplica a matriz; círculo sob escala desigual vira polilinha. */
function transformar(f: Forma, m: Matriz2D): Forma {
  if (f.tipo === 'ponto' || f.tipo === 'texto') return { ...f, p: aplicar(m, f.p) };
  if (f.tipo === 'polilinha') return { ...f, pontos: f.pontos.map((p) => aplicar(m, p)) };
  const sx = Math.hypot(m.a, m.b);
  const sy = Math.hypot(m.c, m.d);
  if (Math.abs(sx - sy) <= 1e-9 * Math.max(sx, sy) && Math.abs(m.a * m.c + m.b * m.d) <= 1e-9 * sx * sy) {
    return { tipo: 'circulo', centro: aplicar(m, f.centro), raio: f.raio * sx };
  }
  const pontos = arco(f.centro, [f.raio, 0], [0, f.raio], 0, 2 * Math.PI).slice(0, -1).map((p) => aplicar(m, p));
  return { tipo: 'polilinha', pontos, fechada: true };
}

/** Entidades 2D com normal para baixo (OCS espelhado) têm o X invertido. LINE, POINT, ELLIPSE, SPLINE e MTEXT são WCS. */
const EM_OCS = new Set(['CIRCLE', 'ARC', 'LWPOLYLINE', 'POLYLINE', 'TEXT', 'INSERT']);
const ESPELHO_X = matriz(-1, 0, 0, 1, 0, 0);

function corDe(e: EntidadeBruta): number | string | undefined {
  const verdadeira = numero(e, 420);
  if (Number.isInteger(verdadeira) && verdadeira >= 0 && verdadeira <= 0xffffff) return '#' + verdadeira.toString(16).padStart(6, '0');
  const aci = numero(e, 62);
  return Number.isFinite(aci) ? aci : undefined;
}

export function extrairPrimitivas(doc: DocumentoDxf, limite: number): { primitivas: Primitiva[]; ignoradas: Record<string, number>; truncado: boolean } {
  const primitivas: Primitiva[] = [];
  const ignoradas: Record<string, number> = Object.create(null);
  let truncado = false;
  let inserts = 0;
  const ignorar = (tipo: string) => { ignoradas[tipo] = (ignoradas[tipo] ?? 0) + 1; };

  const percorrer = (lista: EntidadeBruta[], m: Matriz2D, heranca: { camada: string; cor?: number | string } | null, pilha: Set<string>) => {
    for (const e of lista) {
      if (primitivas.length >= limite) { truncado = true; return; }
      if (numero(e, 67, 0) === 1) continue; // espaço de papel
      const propria = valor(e, 8)?.trim() || '0';
      // dentro de bloco, a camada "0" e a cor ByBlock herdam as do INSERT
      const camada = heranca && propria === '0' ? heranca.camada : propria;
      const corPropria = corDe(e);
      const cor = heranca && corPropria === 0 ? heranca.cor : corPropria;
      const ocs = EM_OCS.has(e.tipo) && numero(e, 230, 1) < 0 ? multiplicar(m, ESPELHO_X) : m;

      if (e.tipo === 'INSERT') {
        const nome = valor(e, 2)?.trim() ?? '';
        const bloco = doc.blocos.get(nome);
        if (!bloco || pilha.has(nome) || pilha.size >= PROFUNDIDADE_BLOCOS) { ignorar('INSERT'); continue; }
        if (++inserts > LIMITE_INSERTS) { truncado = true; return; }
        const px = numero(e, 10, 0);
        const py = numero(e, 20, 0);
        const sx = numero(e, 41, 1);
        const sy = numero(e, 42, 1);
        const rot = numero(e, 50, 0) * RAD;
        if (![px, py, sx, sy, rot].every(Number.isFinite) || sx === 0 || sy === 0) { ignorar('INSERT'); continue; }
        const [cos, sen] = [Math.cos(rot), Math.sin(rot)];
        const local = multiplicar(
          matriz(cos * sx, sen * sx, -sen * sy, cos * sy, px, py),
          matriz(1, 0, 0, 1, -bloco.base[0], -bloco.base[1])
        );
        pilha.add(nome);
        percorrer(bloco.entidades, multiplicar(ocs, local), { camada, cor }, pilha);
        pilha.delete(nome);
        continue;
      }

      const forma = formaDe(e);
      if (!forma) { ignorar(e.tipo); continue; }
      const z = numero(e, e.tipo === 'LWPOLYLINE' ? 38 : 30, 0) || numero(e.filhos?.[0] ?? e, 30, 0);
      primitivas.push({ forma: transformar(forma, ocs), camada, entidade: e.tipo, cor, z: z || undefined });
    }
  };

  percorrer(doc.entidades, IDENTIDADE, null, new Set());
  return { primitivas, ignoradas, truncado };
}
