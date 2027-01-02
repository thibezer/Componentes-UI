/*
 * Projeção Web Mercator (EPSG:3857, tiles de 256 px) — fonte única pura (L2, sem DOM/Leaflet).
 * Reutilizada por `motor/geometria-px.ts`, `feature_lod.ts`, `tile_preloader.ts` e `ui-seletor-mapa-base`.
 */

import type { LatLonPar } from '../feature_types';

export const LATITUDE_MAX_MERCATOR = 85.0511287798;
export const TAMANHO_TILE_MERCATOR = 256;
export const CIRCUNFERENCIA_EQUADOR_M = 40075016.685578488;

export interface PontoMundo {
  x: number;
  y: number;
}

export interface TileXYZ {
  z: number;
  x: number;
  y: number;
}

export const escalaDoZoom = (zoom: number): number => TAMANHO_TILE_MERCATOR * 2 ** zoom;

/** Pixels de mundo da latitude/longitude no zoom, gravados em `saida[i]` (x) e `saida[i + 1]` (y). Não lança. */
export function projetarEm(saida: Float64Array, i: number, lat: number, lon: number, escala: number): void {
  const la = lat > LATITUDE_MAX_MERCATOR ? LATITUDE_MAX_MERCATOR : lat < -LATITUDE_MAX_MERCATOR ? -LATITUDE_MAX_MERCATOR : lat;
  const sen = Math.sin((la * Math.PI) / 180);
  saida[i] = ((lon + 180) / 360) * escala;
  saida[i + 1] = (0.5 - Math.log((1 + sen) / (1 - sen)) / (4 * Math.PI)) * escala;
}

/** Web Mercator (EPSG:3857, tiles de 256 px) em pixels do mundo no zoom. Entradas inválidas dão NaN. */
export function projetarMercator(lat: number, lon: number, zoom: number): PontoMundo {
  const escala = escalaDoZoom(zoom);
  const la = Math.max(-LATITUDE_MAX_MERCATOR, Math.min(LATITUDE_MAX_MERCATOR, lat));
  const sen = Math.sin((la * Math.PI) / 180);
  return {
    x: ((lon + 180) / 360) * escala,
    y: (0.5 - Math.log((1 + sen) / (1 - sen)) / (4 * Math.PI)) * escala
  };
}

/** Inverso de `projetarEm`/`projetarMercator`: pixels de mundo no zoom → `[lat, lon]`. */
export function latLonDoMundo(x: number, y: number, zoom: number): LatLonPar {
  const e = escalaDoZoom(zoom);
  return [(Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / e))) * 180) / Math.PI, (x / e) * 360 - 180];
}

/** Metros por pixel na latitude e no zoom. */
export function metrosPorPixel(lat: number, zoom: number): number {
  const la = Math.max(-LATITUDE_MAX_MERCATOR, Math.min(LATITUDE_MAX_MERCATOR, lat));
  return (CIRCUNFERENCIA_EQUADOR_M * Math.cos((la * Math.PI) / 180)) / escalaDoZoom(zoom);
}

/** Índice do tile XYZ (0..2^z - 1) que contém o ponto no zoom dado. */
export function tileDoPonto(lat: number, lon: number, zoom: number, zoomMax = 28): TileXYZ {
  const z = Number.isFinite(zoom) ? Math.min(zoomMax, Math.max(0, Math.floor(zoom))) : 0;
  const n = 2 ** z;
  const latSegura = Number.isFinite(lat) ? Math.min(LATITUDE_MAX_MERCATOR, Math.max(-LATITUDE_MAX_MERCATOR, lat)) : 0;
  const lonSegura = Number.isFinite(lon) ? Math.min(180, Math.max(-180, lon)) : 0;
  const sen = Math.sin((latSegura * Math.PI) / 180);
  const limitar = (v: number) => Math.min(n - 1, Math.max(0, Math.floor(v)));
  return {
    z,
    x: limitar(((lonSegura + 180) / 360) * n),
    y: limitar((0.5 - Math.log((1 + sen) / (1 - sen)) / (4 * Math.PI)) * n)
  };
}
