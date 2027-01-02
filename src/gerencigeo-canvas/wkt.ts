/*
 * Parser leve de WKT para extração segura de centroide (L2, puro, sem DOM/Leaflet).
 * Suporta POINT, LINESTRING, POLYGON, MULTIPOLYGON (incluindo variantes Z/M/ZM) e notação científica.
 * Ignora coordenadas Z/M (usa apenas os dois primeiros números X/Y de cada vértice) e não duplica
 * o vértice de fechamento de anéis.
 */

import { parseCoordenada, type CoordenadaGeo } from './espaco/coordenadas';

const NUMERO_WKT = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/;

/**
 * Extrai o centroide geográfico (Lat, Lon) de uma representação WKT.
 * No padrão WKT a ordem é X Y [Z] [M] (Lon Lat).
 */
export function extrairCentroDeWkt(wkt: string | null | undefined): CoordenadaGeo | null {
  if (!wkt || typeof wkt !== 'string') return null;

  // Coleta apenas os grupos de coordenadas mais internos (sem parênteses aninhados)
  const grupos = wkt.match(/\([^()]*\)/g);
  if (!grupos || grupos.length === 0) return null;

  let totalLat = 0;
  let totalLon = 0;
  let count = 0;

  for (const grupo of grupos) {
    const corpo = grupo.slice(1, -1).trim();
    if (!corpo) continue;
    const tuplas = corpo.split(',');
    const pontosGrupo: CoordenadaGeo[] = [];

    for (const tupla of tuplas) {
      const tokens = tupla.trim().split(/\s+/).filter(Boolean);
      if (tokens.length < 2) continue;
      if (!NUMERO_WKT.test(tokens[0]) || !NUMERO_WKT.test(tokens[1])) continue;
      const x = Number(tokens[0]);
      const y = Number(tokens[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;

      // Padrão WKT: X = Lon, Y = Lat; fallback apenas se (y, x) não couber e (x, y) couber
      const coord = parseCoordenada(y, x) || parseCoordenada(x, y);
      if (coord) pontosGrupo.push(coord);
    }

    // Remove o vértice de fechamento repetido em anéis fechados para não pesar em dobro
    if (pontosGrupo.length > 3) {
      const p0 = pontosGrupo[0];
      const pf = pontosGrupo[pontosGrupo.length - 1];
      if (p0.lat === pf.lat && p0.lon === pf.lon) pontosGrupo.pop();
    }

    for (const p of pontosGrupo) {
      totalLat += p.lat;
      totalLon += p.lon;
      count++;
    }
  }

  return count > 0 ? { lat: totalLat / count, lon: totalLon / count } : null;
}
