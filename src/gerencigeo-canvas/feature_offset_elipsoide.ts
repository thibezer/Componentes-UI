import type { GeometriaFeicao, LatLonPar, Par } from './feature_types';
import { distanciaMetros } from './feature_metricas';
import { ladoEDistanciaComPlanoLocal, offsetComPlanoLocal, type LadoOffset } from './feature_offset_plano';
import type { PlanoLocal, XY } from './espaco/espaco_tipos';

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

const GRS80_A = 6378137.0;
const GRS80_F = 1 / 298.257222101;
const GRS80_E2 = GRS80_F * (2 - GRS80_F);
const GRS80_B = GRS80_A * (1 - GRS80_F);
const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

/** Converte `[lat, lon]` (graus) e `altitudeM` (m) para cartesianas geocêntricas ECEF `(X, Y, Z)` no GRS80. */
export function geodesicoParaEcef(lat: number, lon: number, altitudeM = 0): [number, number, number] {
  const phi = lat * RAD;
  const lam = lon * RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const n = GRS80_A / Math.sqrt(1 - GRS80_E2 * sinPhi * sinPhi);
  const h = Number.isFinite(altitudeM) ? altitudeM : 0;
  return [
    (n + h) * cosPhi * Math.cos(lam),
    (n + h) * cosPhi * Math.sin(lam),
    (n * (1 - GRS80_E2) + h) * sinPhi
  ];
}

/** Converte cartesianas geocêntricas ECEF `(X, Y, Z)` para `[lat, lon, altitudeM]` no elipsoide GRS80. */
export function ecefParaGeodesico(x: number, y: number, z: number): [number, number, number] {
  const p = Math.hypot(x, y);
  const lon = Math.atan2(y, x);
  if (p < 1e-10) {
    const latPolo = z >= 0 ? 90 : -90;
    return [latPolo, lon * DEG, Math.abs(z) - GRS80_B];
  }
  let lat = Math.atan2(z, p * (1 - GRS80_E2));
  let h = 0;
  for (let i = 0; i < 8; i++) {
    const sinLat = Math.sin(lat);
    const n = GRS80_A / Math.sqrt(1 - GRS80_E2 * sinLat * sinLat);
    const cosLat = Math.cos(lat);
    h = Math.abs(cosLat) > 1e-12 ? p / cosLat - n : Math.abs(z) / Math.abs(sinLat) - n * (1 - GRS80_E2);
    const denom = n + h;
    lat = Math.atan2(z, p * (1 - GRS80_E2 * (denom !== 0 ? n / denom : 1)));
  }
  return [lat * DEG, lon * DEG, h];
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

  const phi0 = lat0 * RAD;
  const lam0 = lon0 * RAD;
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
  return ladoEDistanciaComPlanoLocal(g, cursor, (pts) => criarPlanoSgl(pts, alt, opcoes.referenciasAltitude), distanciaMetros);
}
