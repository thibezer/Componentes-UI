import { ehMultilinha, type GeometriaFeicao, type LatLonPar, type Par } from './feature_types';
import { amostrarCurva, nosDaGeometria, temAlcas } from './feature_curvas';
import { deslocarCurvaXY } from './feature_offset_curva';
import type { Espaco, PlanoLocal, XY } from './espaco/espaco_tipos';
import { fusoUtmNatural, latLonParaUtmExato, utmParaLatLon } from './espaco/utm';

/*
 * Offset paralelo no PLANO (cartesiano 2D puro ou projeção plana UTM SIRGAS 2000).
 * Sem DOM e sem Leaflet (roda em Node, SSR e Web Worker).
 */

export type LadoOffset = 'esquerda' | 'direita';
export type ModoOffsetCalculo = 'elipsoide' | 'plano';

export interface OpcoesOffsetPlano {
  /** Fuso UTM (1 a 60) quando a geometria é geográfica `[lat, lon]`. Sem ele, usa o fuso natural do primeiro vértice. */
  fusoUtm?: number;
  /** Espaço plano explícito (ex.: `ESPACO_PLANO` em mm da prancha). Quando informado, opera direto nele sem UTM. */
  espaco?: Espaco;
}

const dXY = (a: XY, b: XY): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** O anel em coordenadas cartesianas (`x` para direita, `y` para cima) está no sentido horário? */
export function orientacaoHorariaXY(anel: readonly XY[]): boolean {
  let s = 0;
  for (let i = 0; i < anel.length; i++) {
    const [x1, y1] = anel[i];
    const [x2, y2] = anel[(i + 1) % anel.length];
    s += (x2 - x1) * (y2 + y1);
  }
  return s > 0;
}

/** Algum par de arestas não adjacentes do polígono fechado se cruza (auto-interseção / laço)? */
export function temAutoIntersecaoXY(pts: readonly XY[]): boolean {
  const n = pts.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const minAx = Math.min(a[0], b[0]), maxAx = Math.max(a[0], b[0]);
    const minAy = Math.min(a[1], b[1]), maxAy = Math.max(a[1], b[1]);
    const rx = b[0] - a[0], ry = b[1] - a[1];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = pts[j];
      const d = pts[(j + 1) % n];
      if (Math.max(c[0], d[0]) < minAx || Math.min(c[0], d[0]) > maxAx ||
          Math.max(c[1], d[1]) < minAy || Math.min(c[1], d[1]) > maxAy) continue;
      const sx = d[0] - c[0], sy = d[1] - c[1];
      const den = rx * sy - ry * sx;
      if (Math.abs(den) < 1e-12) continue;
      const dx = c[0] - a[0], dy = c[1] - a[1];
      const u = (dx * sy - dy * sx) / den;
      const v = (dx * ry - dy * rx) / den;
      if (u > 1e-9 && u < 1 - 1e-9 && v > 1e-9 && v < 1 - 1e-9) return true;
    }
  }
  return false;
}

/**
 * Caminho paralelo a `dist` (> 0) do lado `lado` do sentido do traçado em coordenadas planas `(x, y)`.
 * Cada vértice é a interseção dos dois segmentos deslocados vizinhos; se quase paralelos (< 1°) ou se a
 * interseção foge a mais de `max(2,5 * dist, 1)` do vértice original, usa o ponto médio das pontas.
 * Para anéis fechados, recusa (`null`) quando alguma aresta inverte de sentido ou as bordas se cruzam.
 */
export function offsetParaleloPlanoXY(bruto: readonly XY[], dist: number, lado: LadoOffset, fechado: boolean): XY[] | null {
  if (!Number.isFinite(dist) || dist <= 0) return null;
  if (bruto.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return null;
  const pts = bruto.filter((p, i) => i === 0 || dXY(p, bruto[i - 1]) >= 1e-9);
  if (fechado && pts.length > 1 && dXY(pts[0], pts[pts.length - 1]) < 1e-9) pts.pop();
  const n = pts.length;
  if (n < (fechado ? 3 : 2)) return null;

  const sinal = lado === 'esquerda' ? 1 : -1;
  const nSeg = fechado ? n : n - 1;
  const segs: [XY, XY][] = [];
  for (let i = 0; i < nSeg; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const len = dXY(a, b);
    if (!Number.isFinite(len) || len < 1e-9) return null;
    const ox = (-(b[1] - a[1]) / len) * dist * sinal;
    const oy = ((b[0] - a[0]) / len) * dist * sinal;
    segs.push([[a[0] + ox, a[1] + oy], [b[0] + ox, b[1] + oy]]);
  }

  const canto = (s1: [XY, XY], s2: [XY, XY], orig: XY): XY => {
    const media = (): XY => [(s1[1][0] + s2[0][0]) / 2, (s1[1][1] + s2[0][1]) / 2];
    const l1 = dXY(s1[0], s1[1]);
    const l2 = dXY(s2[0], s2[1]);
    const dx1 = s1[1][0] - s1[0][0], dy1 = s1[1][1] - s1[0][1];
    const dx2 = s2[1][0] - s2[0][0], dy2 = s2[1][1] - s2[0][1];
    const den = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(den) < 1e-12 || Math.asin(Math.min(1, Math.abs(den) / (l1 * l2))) * (180 / Math.PI) < 1) return media();
    const t = ((s2[0][0] - s1[0][0]) * dy2 - (s2[0][1] - s1[0][1]) * dx2) / den;
    const p: XY = [s1[0][0] + t * dx1, s1[0][1] + t * dy1];
    return dXY(p, orig) > Math.max(2.5 * Math.abs(dist), 1) ? media() : p;
  };

  const saida: XY[] = [];
  if (fechado) {
    for (let i = 0; i < n; i++) saida.push(canto(segs[(i - 1 + n) % n], segs[i], pts[i]));
  } else {
    saida.push(segs[0][0]);
    for (let i = 1; i < n - 1; i++) saida.push(canto(segs[i - 1], segs[i], pts[i]));
    saida.push(segs[nSeg - 1][1]);
  }

  if (fechado) {
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], c = saida[i], d = saida[(i + 1) % n];
      if ((b[0] - a[0]) * (d[0] - c[0]) + (b[1] - a[1]) * (d[1] - c[1]) <= 0) return null;
    }
    if (temAutoIntersecaoXY(saida)) return null;
  }
  return saida;
}

/** Menor distância do ponto ao caminho plano e produto cruzado no segmento mais próximo (`cruzado > 0` = esquerda). */
export function maisProximoPlanoXY(pts: readonly XY[], p: XY, fechado: boolean): { dist: number; cruzado: number } | null {
  const n = fechado ? pts.length : pts.length - 1;
  let melhor: { dist: number; cruzado: number } | null = null;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const c = dx * dx + dy * dy;
    if (!(c > 0)) continue;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / c));
    const d = Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
    if (!melhor || d < melhor.dist) melhor = { dist: d, cruzado: dx * (p[1] - a[1]) - dy * (p[0] - a[0]) };
  }
  return melhor;
}

/** Ponto `p` dentro do polígono em coordenadas 2D genéricas (ray casting). */
export function pontoNoPoligonoXY(p: XY, anel: readonly XY[]): boolean {
  let dentro = false;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [xi, yi] = anel[i];
    const [xj, yj] = anel[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

/**
 * Plano cartográfico UTM (SIRGAS 2000 / GRS80) em torno de `ref`. Todas as contas usam `(este, norte)` em metros
 * com fuso e hemisfério fixados na referência, exatamente como um motor CAD UTM.
 */
export function planoLocalUtm(ref: LatLonPar, fusoForcado?: number): PlanoLocal {
  const fuso = Number.isInteger(fusoForcado) && fusoForcado! >= 1 && fusoForcado! <= 60
    ? fusoForcado!
    : fusoUtmNatural(ref[1]);
  const hemisferio: 'N' | 'S' = ref[0] < 0 ? 'S' : 'N';
  return {
    paraXY: (p: Par): XY => {
      const utm = latLonParaUtmExato(p[0], p[1], fuso);
      if (!utm) return [NaN, NaN];
      // Se um ponto cruzar ligeiramente o equador, mantém o mesmo referencial contínuo de norte do hemisfério de `ref`
      const norte = hemisferio === 'S' && utm.hemisferio === 'N'
        ? utm.norte + 10000000
        : hemisferio === 'N' && utm.hemisferio === 'S'
          ? utm.norte - 10000000
          : utm.norte;
      return [utm.este, norte];
    },
    deXY: (p: XY): Par => utmParaLatLon(p[0], p[1], fuso, hemisferio) ?? [NaN, NaN]
  };
}

/** Executa o offset paralelo sobre um `PlanoLocal` já definido (reutilizado por Plano e Elipsoide). */
export function offsetComPlanoLocal(
  g: GeometriaFeicao,
  distancia: number,
  lado: LadoOffset,
  obterPlano: (pts: readonly LatLonPar[]) => PlanoLocal
): GeometriaFeicao | null {
  if (!Number.isFinite(distancia) || distancia <= 0) return null;
  if (g.tipo === 'Circle') {
    const raio = g.raioMetros + (lado === 'esquerda' ? -distancia : distancia);
    return Number.isFinite(raio) && Number.isFinite(g.raioMetros) && raio > 0 ? { ...g, raioMetros: raio } : null;
  }

  const nos = nosDaGeometria(g);
  if (nos && temAlcas(nos) && (g.tipo === 'LineString' || g.tipo === 'Polygon')) {
    const fechada = g.tipo === 'Polygon';
    const pl = obterPlano(nos.map((n) => n.ponto));
    let xyNos = nos.map((n) => ({
      ponto: pl.paraXY(n.ponto),
      ...(n.entrada ? { entrada: pl.paraXY(n.entrada) } : {}),
      ...(n.saida ? { saida: pl.paraXY(n.saida) } : {}),
      ...(n.modo ? { modo: n.modo } : {})
    }));
    if (fechada && orientacaoHorariaXY(amostrarCurva(xyNos, true, 8) as XY[])) {
      xyNos = [...xyNos].reverse().map((n) => ({
        ponto: n.ponto,
        ...(n.saida ? { entrada: n.saida } : {}),
        ...(n.entrada ? { saida: n.entrada } : {}),
        ...(n.modo ? { modo: n.modo } : {})
      }));
    }
    const r = deslocarCurvaXY(xyNos, fechada, lado === 'esquerda' ? distancia : -distancia);
    if (!r) return null;
    const convertidos = r.map((n) => ({
      ponto: pl.deXY(n.ponto),
      ...(n.entrada ? { entrada: pl.deXY(n.entrada) } : {}),
      ...(n.saida ? { saida: pl.deXY(n.saida) } : {}),
      ...(n.modo ? { modo: n.modo } : {})
    }));
    const apoio = amostrarCurva(convertidos, fechada);
    return fechada ? { tipo: 'Polygon', aneis: [apoio], curva: convertidos } : { tipo: 'LineString', coordenadas: apoio, curva: convertidos };
  }

  if (g.tipo === 'LineString') {
    if (ehMultilinha(g) || g.coordenadas.length < 2) return null;
    const pl = obterPlano(g.coordenadas);
    const r = offsetParaleloPlanoXY(g.coordenadas.map((p) => pl.paraXY(p)), distancia, lado, false);
    return r ? { tipo: 'LineString', coordenadas: r.map((p) => pl.deXY(p)) } : null;
  }

  if (g.tipo === 'Polygon') {
    const anel = g.aneis[0];
    if (!anel || anel.length < 3 || g.aneis.length > 1) return null;
    const pl = obterPlano(anel);
    let pts = anel.map((p) => pl.paraXY(p));
    if (orientacaoHorariaXY(pts)) pts = [...pts].reverse();
    const r = offsetParaleloPlanoXY(pts, distancia, lado, true);
    return r ? { tipo: 'Polygon', aneis: [r.map((p) => pl.deXY(p))] } : null;
  }

  return null;
}

/**
 * Offset paralelo no **PLANO**:
 * - Se `opcoes.espaco` for informado (ex.: `ESPACO_PLANO` em mm da prancha), calcula direto nesse plano 2D.
 * - Caso contrário (`[lat, lon]` no mapa), projeta no plano cartográfico **UTM (SIRGAS 2000)** do fuso informado (ou natural).
 */
export function offsetPlano(
  g: GeometriaFeicao,
  distancia: number,
  lado: LadoOffset,
  opcoes: OpcoesOffsetPlano = {}
): GeometriaFeicao | null {
  const plano = (pts: readonly LatLonPar[]): PlanoLocal =>
    opcoes.espaco ? opcoes.espaco.planoLocal(pts[0]) : planoLocalUtm(pts[0], opcoes.fusoUtm);
  return offsetComPlanoLocal(g, distancia, lado, plano);
}

/** Calcula lado e distância usando um `PlanoLocal` já definido (reutilizado por Plano e Elipsoide). */
export function ladoEDistanciaComPlanoLocal(
  g: GeometriaFeicao,
  cursor: LatLonPar,
  obterPlano: (pts: readonly LatLonPar[]) => PlanoLocal,
  distanciaCirculo?: (centro: LatLonPar, ponto: LatLonPar) => number
): { lado: LadoOffset; distancia: number } | null {
  if (!Number.isFinite(cursor[0]) || !Number.isFinite(cursor[1])) return null;
  if (g.tipo === 'Circle') {
    if (!Number.isFinite(g.raioMetros) || !(g.raioMetros > 0) || !g.centro.every(Number.isFinite)) return null;
    let d: number;
    if (distanciaCirculo) {
      d = distanciaCirculo(g.centro, cursor);
    } else {
      const pl = obterPlano([g.centro]);
      d = dXY(pl.paraXY(g.centro), pl.paraXY(cursor));
    }
    const dif = d - g.raioMetros;
    return Number.isFinite(dif) && Math.abs(dif) > 1e-9 ? { lado: dif < 0 ? 'esquerda' : 'direita', distancia: Math.abs(dif) } : null;
  }
  if (g.tipo !== 'LineString' && g.tipo !== 'Polygon') return null;
  if (g.tipo === 'LineString' && (ehMultilinha(g) || g.coordenadas.length < 2)) return null;
  if (g.tipo === 'Polygon' && (g.aneis.length !== 1 || g.aneis[0].length < 3)) return null;

  const coords = g.tipo === 'LineString' ? g.coordenadas : g.aneis[0];
  const pl = obterPlano(coords);
  const pts = coords.map((c) => pl.paraXY(c));
  const cXY = pl.paraXY(cursor);
  const m = maisProximoPlanoXY(pts, cXY, g.tipo === 'Polygon');
  if (!m || !(m.dist > 1e-9)) return null;
  if (g.tipo === 'Polygon') return { lado: pontoNoPoligonoXY(cXY, pts) ? 'esquerda' : 'direita', distancia: m.dist };
  if (m.cruzado === 0) return null;
  return { lado: m.cruzado > 0 ? 'esquerda' : 'direita', distancia: m.dist };
}

/** Lado e distância perpendicular do cursor no **PLANO** (UTM para mapa, ou `opcoes.espaco` direto). */
export function ladoEDistanciaPlano(
  g: GeometriaFeicao,
  cursor: LatLonPar,
  opcoes: OpcoesOffsetPlano = {}
): { lado: LadoOffset; distancia: number } | null {
  const plano = (pts: readonly LatLonPar[]): PlanoLocal =>
    opcoes.espaco ? opcoes.espaco.planoLocal(pts[0]) : planoLocalUtm(pts[0], opcoes.fusoUtm);
  return ladoEDistanciaComPlanoLocal(g, cursor, plano, opcoes.espaco ? (a, b) => opcoes.espaco!.distancia(a, b) : undefined);
}
