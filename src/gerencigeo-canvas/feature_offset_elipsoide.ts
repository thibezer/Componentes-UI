import { geodesicoParaEcef, ecefParaGeodesico } from './espaco/datum';
import type { GeometriaFeicao, LatLonPar, Par } from './feature_types';
import { distanciaMetros } from './feature_metricas';
import { ladoEDistanciaComPlanoLocal, offsetComPlanoLocal, type LadoOffset } from './feature_offset_plano';
import type { PlanoLocal, XY } from './espaco/espaco_tipos';

export { geodesicoParaEcef, ecefParaGeodesico };

/*
 * Offset paralelo no ELIPSOIDE GRS80 (SIRGAS 2000) via Sistema Geodésico Local (SGL),
 * conforme Manual Técnico para o Georreferenciamento de Imóveis Rurais (INCRA/SIGEF, 2ª Ed., itens 3.8.1 e 3.8.2):
 * converte para geocêntricas 3D (ECEF), centra o plano local (e, n, u) na média das coordenadas dos vértices
 * de referência, calcula a paralela no SGL e devolve em coordenadas geodésicas [lat, lon].
 * Sem DOM e sem Leaflet (roda em Node, SSR e Web Worker).
 */

/** Altitude elipsoidal de um vértice de referência: `[lat, lon, altitudeM]`. */
export type ReferenciaAltitude = readonly [number, number, number];

export interface OpcoesOffsetElipsoide {
  /** Altitude elipsoidal média de referência (em metros, padrão `0`). */
  altitudeM?: number;
  /**
   * Altitude de cada vértice de referência (`[lat, lon, altitudeM]`). Quando o vértice da geometria coincide com uma
   * referência (tolerância ~1 mm), o SGL usa a altitude dele (Manual SIGEF 3.3 e 3.8.1); sem coincidência, usa a média
   * das referências; sem referências, `altitudeM`.
   */
  referenciasAltitude?: readonly ReferenciaAltitude[];
}

const TOL_COINCIDENCIA_GRAUS = 1e-8;

/** Resolve a altitude de um ponto a partir das referências (vértice coincidente, senão média, senão `padrao`). */
function criarResolvedorAltitude(refs: readonly ReferenciaAltitude[] | undefined, padrao: number): (p: Par) => number {
  const validas = (refs ?? []).filter((r) => r.length >= 3 && Number.isFinite(r[0]) && Number.isFinite(r[1]) && Number.isFinite(r[2]));
  if (validas.length === 0) return () => padrao;
  const media = validas.reduce((s, r) => s + r[2], 0) / validas.length;
  return (p: Par): number => {
    for (const r of validas) {
      if (Math.abs(r[0] - p[0]) <= TOL_COINCIDENCIA_GRAUS && Math.abs(r[1] - p[1]) <= TOL_COINCIDENCIA_GRAUS) return r[2];
    }
    return media;
  };
}

/**
 * Cria o plano topográfico local SGL (eixo X = leste, eixo Y = norte geodésico) com origem na média das
 * coordenadas geocêntricas dos pontos de referência, segundo a formulação oficial do INCRA/SIGEF.
 */
export function criarPlanoSgl(
  pontos: readonly LatLonPar[],
  altitudeM = 0,
  referenciasAltitude?: readonly ReferenciaAltitude[]
): PlanoLocal {
  const validos = pontos.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  const lista = validos.length > 0 ? validos : [[0, 0] as LatLonPar];
  const padrao = Number.isFinite(altitudeM) ? altitudeM : 0;
  const altDe = criarResolvedorAltitude(referenciasAltitude, padrao);

  let sx = 0, sy = 0, sz = 0;
  for (const p of lista) {
    const [x, y, z] = geodesicoParaEcef(p[0], p[1], altDe(p));
    sx += x;
    sy += y;
    sz += z;
  }
  const x0 = sx / lista.length;
  const y0 = sy / lista.length;
  const z0 = sz / lista.length;
  const [lat0, lon0] = ecefParaGeodesico(x0, y0, z0);

  const phi0 = lat0 * (Math.PI / 180);
  const lam0 = lon0 * (Math.PI / 180);
  const sp = Math.sin(phi0), cp = Math.cos(phi0);
  const sl = Math.sin(lam0), cl = Math.cos(lam0);

  return {
    paraXY: (p: Par): XY => {
      if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) return [NaN, NaN];
      const [x, y, z] = geodesicoParaEcef(p[0], p[1], altDe(p));
      const dx = x - x0, dy = y - y0, dz = z - z0;
      const e = -sl * dx + cl * dy;
      const n = -sp * cl * dx - sp * sl * dy + cp * dz;
      return [e, n];
    },
    deXY: (p: XY): Par => {
      if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) return [NaN, NaN];
      const e = p[0], n = p[1];
      const x = x0 - sl * e - sp * cl * n;
      const y = y0 + cl * e - sp * sl * n;
      const z = z0 + cp * n;
      const [lat, lon] = ecefParaGeodesico(x, y, z);
      return [lat, lon];
    }
  };
}

/**
 * Offset paralelo no **ELIPSOIDE GRS80 (SGL)** em metros reais sobre o terreno.
 * Para linha e polígono (inclusive curvas de Bézier), projeta no SGL centrado na média dos vértices;
 * para círculo, ajusta o raio geodésico.
 */
export function offsetElipsoide(
  g: GeometriaFeicao,
  distancia: number,
  lado: LadoOffset,
  opcoes: OpcoesOffsetElipsoide = {}
): GeometriaFeicao | null {
  const alt = opcoes.altitudeM ?? 0;
  return offsetComPlanoLocal(g, distancia, lado, (pts) => criarPlanoSgl(pts, alt, opcoes.referenciasAltitude));
}

/** Lado e distância perpendicular do cursor em metros reais no **ELIPSOIDE GRS80 (SGL)**. */
export function ladoEDistanciaElipsoide(
  g: GeometriaFeicao,
  cursor: LatLonPar,
  opcoes: OpcoesOffsetElipsoide = {}
): { lado: LadoOffset; distancia: number } | null {
  const alt = opcoes.altitudeM ?? 0;
  // Tolerância de 5 mm para não atribuir lado espúrio devido à flecha geodésica em cliques exatos sobre um paralelo
  const r = ladoEDistanciaComPlanoLocal(g, cursor, (pts) => criarPlanoSgl(pts, alt, opcoes.referenciasAltitude), (a, b) => distanciaMetros(a, b, alt));
  return r && r.distancia > 5e-3 ? r : null;
}
