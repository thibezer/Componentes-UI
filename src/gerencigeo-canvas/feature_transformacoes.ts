/*
 * Girar, espelhar, escalar, aparar e estender (L2, puro). As contas são feitas no plano local em metros do espaço, então
 * valem para o mapa e para a prancha. Entrada inválida devolve `null`; nada aqui lança.
 */

import { moverNos } from './feature_curvas';
import { criarLinha, ehMultilinha, type GeometriaFeicao, type LatLonPar } from './feature_types';
import type { Espaco, XY } from './espaco/espaco_tipos';
import { ESPACO_GEOGRAFICO } from './espaco/espaco_geografico';

export type Transformacao =
  | { tipo: 'girar'; centro: LatLonPar; graus: number }
  /** Desloca `dx` para leste e `dy` para norte, medidos no plano local de `centro`. */
  | { tipo: 'mover'; centro: LatLonPar; dx: number; dy: number }
  | { tipo: 'escalar'; centro: LatLonPar; fator: number }
  /** Espelha em relação à reta que passa por `a` e `b`. */
  | { tipo: 'espelhar'; a: LatLonPar; b: LatLonPar };

const par = (p: unknown): p is LatLonPar => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);

/** Cópia transformada; no espaço geográfico, `graus` positivo gira no sentido anti-horário. */
export function transformarGeometria(g: GeometriaFeicao, op: Transformacao, espaco: Espaco = ESPACO_GEOGRAFICO): GeometriaFeicao | null {
  if (!g || !op) return null;
  const ref = op.tipo === 'espelhar' ? op.a : op.centro;
  if (!par(ref)) return null;
  const plano = espaco.planoLocal(ref);
  let em: (x: number, y: number) => XY;
  if (op.tipo === 'girar') {
    if (!Number.isFinite(op.graus)) return null;
    const r = (op.graus * Math.PI) / 180;
    const [c, s] = [Math.cos(r), Math.sin(r)];
    em = (x, y) => [x * c - y * s, x * s + y * c];
  } else if (op.tipo === 'mover') {
    const { dx, dy } = op;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
    em = (x, y) => [x + dx, y + dy];
  } else if (op.tipo === 'escalar') {
    if (!(op.fator > 0) || !Number.isFinite(op.fator)) return null;
    em = (x, y) => [x * op.fator, y * op.fator];
  } else {
    if (op.tipo !== 'espelhar' || !par(op.b)) return null;
    const [dx, dy] = plano.paraXY(op.b);
    const n = dx * dx + dy * dy;
    if (!(n > 1e-12)) return null;
    em = (x, y) => {
      const k = (2 * (x * dx + y * dy)) / n;
      return [k * dx - x, k * dy - y];
    };
  }
  const t = (p: LatLonPar): LatLonPar => {
    const [x, y] = plano.paraXY(p);
    return plano.deXY(em(x, y));
  };
  switch (g.tipo) {
    case 'Point': return { tipo: 'Point', coordenada: t(g.coordenada) };
    case 'Text': return { ...g, coordenada: t(g.coordenada) };
    case 'Circle': return { tipo: 'Circle', centro: t(g.centro), raioMetros: g.raioMetros * (op.tipo === 'escalar' ? op.fator : 1) };
    case 'LineString': {
      const partes = (g.partes && g.partes.length > 1 ? g.partes : [g.coordenadas]).map((p) => p.map(t));
      const linha = criarLinha(partes);
      return g.curva ? { ...linha, curva: moverNos(g.curva, t) } : linha;
    }
    case 'Polygon': {
      const poligono: GeometriaFeicao = { tipo: 'Polygon', aneis: g.aneis.map((a) => a.map(t)) };
      return g.curva ? { ...poligono, curva: moverNos(g.curva, t) } : poligono;
    }
    default: return null;
  }
}

/** Traços de uma geometria que servem de limite para aparar/estender (círculo amostrado). */
export function tracosDeCorte(g: GeometriaFeicao, espaco: Espaco = ESPACO_GEOGRAFICO): LatLonPar[][] {
  if (g.tipo === 'LineString') return g.partes && g.partes.length > 1 ? g.partes : [g.coordenadas];
  if (g.tipo === 'Polygon') return g.aneis.filter((a) => a.length > 1).map((a) => [...a, a[0]]);
  if (g.tipo !== 'Circle' || !(g.raioMetros > 0)) return [];
  const plano = espaco.planoLocal(g.centro);
  return [Array.from({ length: 73 }, (_, i) => plano.deXY([g.raioMetros * Math.cos((i * Math.PI) / 36), g.raioMetros * Math.sin((i * Math.PI) / 36)]))];
}

/** Parâmetros `t` (ao longo de a→b) e `u` (ao longo de c→d) do cruzamento das retas; `null` se paralelas. */
function cruzar(a: XY, b: XY, c: XY, d: XY): { t: number; u: number } | null {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const den = rx * sy - ry * sx;
  if (!(Math.abs(den) > 1e-12)) return null;
  return { t: ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u: ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den };
}

/** Traço único que pode ser aparado/estendido: linha simples ou polígono sem furo. */
function tracoDe(g: GeometriaFeicao): { pontos: LatLonPar[]; fechado: boolean } | null {
  if (g?.tipo === 'LineString' && !ehMultilinha(g) && g.coordenadas.length >= 2) return { pontos: g.coordenadas, fechado: false };
  if (g?.tipo === 'Polygon' && g.aneis.length === 1 && g.aneis[0].length >= 3) return { pontos: g.aneis[0], fechado: true };
  return null;
}

/**
 * Apaga o trecho clicado entre os dois cruzamentos vizinhos (ou entre um cruzamento e a ponta). Devolve as linhas que
 * sobram (1 ou 2), ou `null` se nada cruza o traço. Polígono aparado vira linha e precisa de dois cruzamentos.
 * A curva Bézier, se houver, vira os vértices amostrados.
 */
export function apararTraco(
  g: GeometriaFeicao, cortes: readonly LatLonPar[][], clique: LatLonPar, espaco: Espaco = ESPACO_GEOGRAFICO
): GeometriaFeicao[] | null {
  const traco = tracoDe(g);
  if (!traco || !par(clique) || !Array.isArray(cortes)) return null;
  const plano = espaco.planoLocal(clique);
  const pts = (traco.fechado ? [...traco.pontos, traco.pontos[0]] : traco.pontos).map((p) => plano.paraXY(p));
  const limites = cortes.map((c: LatLonPar[]) => c.map((p) => plano.paraXY(p)));
  const fim = pts.length - 1;

  // posição ao longo do traço = índice do segmento + fração
  const cruzes: number[] = [];
  let posClique = 0;
  let menor = Infinity;
  for (let i = 0; i < fim; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const n = dx * dx + dy * dy;
    const f = n > 0 ? Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / n)) : 0; // o clique é a origem do plano
    const d = Math.hypot(a[0] + f * dx, a[1] + f * dy);
    if (d < menor) { menor = d; posClique = i + f; }
    for (const l of limites) {
      for (let j = 0; j + 1 < l.length; j++) {
        const x = cruzar(a, b, l[j], l[j + 1]);
        if (x && x.t >= -1e-9 && x.t <= 1 + 1e-9 && x.u >= -1e-9 && x.u <= 1 + 1e-9) cruzes.push(i + Math.max(0, Math.min(1, x.t)));
      }
    }
  }
  cruzes.sort((a, b) => a - b);
  const unicas = cruzes.filter((c, i) => i === 0 || c - cruzes[i - 1] > 1e-7)
    // nas pontas de uma linha aberta não há o que cortar
    .filter((c) => traco.fechado ? c < fim - 1e-7 : c > 1e-7 && c < fim - 1e-7);
  if (unicas.length < (traco.fechado ? 2 : 1)) return null;

  const antes = [...unicas].reverse().find((c) => c < posClique);
  const depois = unicas.find((c) => c >= posClique);
  const ponto = (s: number): LatLonPar => {
    const i = Math.min(fim - 1, Math.floor(s));
    const f = s - i;
    return plano.deXY([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]);
  };
  const original = traco.fechado ? [...traco.pontos, traco.pontos[0]] : traco.pontos;
  const trecho = (de: number, ate: number): LatLonPar[] => {
    const saida = [Number.isInteger(de) ? original[de] : ponto(de)];
    for (let i = Math.floor(de) + 1; i < ate - 1e-9; i++) saida.push(original[i]);
    saida.push(Number.isInteger(ate) ? original[ate] : ponto(ate));
    return saida;
  };

  if (traco.fechado) {
    const de = depois ?? unicas[0];
    const ate = antes ?? unicas[unicas.length - 1];
    if (ate > de) return [criarLinha([trecho(de, ate)])];
    return [criarLinha([[...trecho(de, fim), ...trecho(0, ate).slice(1)]])];
  }
  const sobras: GeometriaFeicao[] = [];
  if (antes !== undefined) sobras.push(criarLinha([trecho(0, antes)]));
  if (depois !== undefined) sobras.push(criarLinha([trecho(depois, fim)]));
  return sobras;
}

/**
 * Prolonga a ponta da linha mais próxima do clique, na direção do último segmento, até o primeiro limite encontrado.
 * `null` se não há limite à frente.
 */
export function estenderTraco(
  g: GeometriaFeicao, cortes: readonly LatLonPar[][], clique: LatLonPar, espaco: Espaco = ESPACO_GEOGRAFICO
): GeometriaFeicao | null {
  const traco = tracoDe(g);
  if (!traco || traco.fechado || !par(clique) || !Array.isArray(cortes)) return null;
  const plano = espaco.planoLocal(clique);
  const pts = traco.pontos.map((p) => plano.paraXY(p));
  const n = pts.length;
  const noInicio = Math.hypot(...pts[0]) < Math.hypot(...pts[n - 1]);
  const ponta = noInicio ? pts[0] : pts[n - 1];
  const anterior = noInicio ? pts[1] : pts[n - 2];
  let melhor = Infinity;
  for (const corte of cortes) {
    const l = corte.map((p: LatLonPar) => plano.paraXY(p));
    for (let j = 0; j + 1 < l.length; j++) {
      const x = cruzar(anterior, ponta, l[j], l[j + 1]);
      if (x && x.t > 1 + 1e-7 && x.u >= -1e-9 && x.u <= 1 + 1e-9 && x.t < melhor) melhor = x.t;
    }
  }
  if (!Number.isFinite(melhor)) return null;
  const novo = plano.deXY([anterior[0] + (ponta[0] - anterior[0]) * melhor, anterior[1] + (ponta[1] - anterior[1]) * melhor]);
  const coordenadas = [...traco.pontos];
  coordenadas[noInicio ? 0 : n - 1] = novo;
  return criarLinha([coordenadas]);
}
