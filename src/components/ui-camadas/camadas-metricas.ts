/* ====================================================
   UI Camadas - Calculador de Métricas Geométricas
   Cálculo geodésico de distâncias e áreas para feições
   ==================================================== */

import { FeicaoItem } from './tipos';
import { areaMetros2, distanciaMetros } from '../../gerencigeo-canvas/feature_metricas';
import type { LatLonPar } from '../../gerencigeo-canvas/feature_types';

/*
 * Medidas no elipsoide GRS80 (SIRGAS 2000 / WGS-84), as mesmas do núcleo (`feature_metricas`): antes eram feitas numa
 * esfera de raio equatorial, com erro de +0,4% a +0,7% em área e distância.
 *
 * Ordem das coordenadas: `[lat, lon]` (padrão Leaflet). Um conjunto em GeoJSON `[lon, lat]` só é reconhecido quando não há
 * ambiguidade (algum primeiro valor com |v| > 90 e todos os segundos com |v| ≤ 90); fora disso vale `[lat, lon]`.
 */

const ehPar = (p: unknown): p is [number, number] =>
  Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);

/** Pontos válidos em `[lat, lon]`, invertendo o conjunto todo se ele estiver, sem ambiguidade, em `[lon, lat]`. */
function paresLatLon(coords: unknown[]): LatLonPar[] {
  const validos: LatLonPar[] = [];
  for (const p of coords) if (ehPar(p)) validos.push([p[0], p[1]]);
  const lonLat = validos.some((p) => Math.abs(p[0]) > 90) && validos.every((p) => Math.abs(p[1]) <= 90);
  return lonLat ? validos.map((p) => [p[1], p[0]]) : validos;
}

/**
 * Distância geodésica em metros entre duas coordenadas `[lat, lon]` (ou `[lon, lat]` sem ambiguidade); 0 se inválidas.
 */
export function calcularDistanciaPontos(p1: [number, number], p2: [number, number]): number {
  if (!ehPar(p1) || !ehPar(p2)) return 0;
  const pts = paresLatLon([p1, p2]);
  if (pts.length < 2 || Math.abs(pts[0][0]) > 90 || Math.abs(pts[1][0]) > 90) return 0;
  const dist = distanciaMetros(pts[0], pts[1]);
  return Number.isFinite(dist) ? dist : 0;
}

/**
 * Calcula o comprimento total de uma linha de coordenadas em metros
 */
export function calcularComprimentoLinha(coords: unknown): number {
  if (!Array.isArray(coords) || coords.length === 0) return 0;

  // Suporte a MultiLineString: [ [ [lat,lon], ... ], [ ... ] ]
  if (Array.isArray(coords[0]) && Array.isArray(coords[0][0])) {
    return coords.reduce((acc, subLine) => acc + calcularComprimentoLinha(subLine), 0);
  }

  const pts = paresLatLon(coords);
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = distanciaMetros(pts[i - 1], pts[i]);
    if (Number.isFinite(d)) total += d;
  }
  return total;
}

/**
 * Área (m²) de um único anel, aberto ou fechado, no elipsoide. Vértices inválidos são ignorados.
 */
export function calcularAreaAnelSimples(coords: unknown): number {
  if (!Array.isArray(coords)) return 0;
  const anel = paresLatLon(coords);
  // o ponto de fechamento repetido não muda a área, mas sai para não pesar na latitude média
  if (anel.length > 3 && anel[0][0] === anel[anel.length - 1][0] && anel[0][1] === anel[anel.length - 1][1]) anel.pop();
  if (anel.length < 3) return 0;
  const area = areaMetros2([anel]);
  return Number.isFinite(area) ? area : 0;
}

/**
 * Calcula a área de um polígono em m² com suporte a:
 * - Anel simples: [ [lat,lon], [lat,lon], ... ]
 * - Polygon GeoJSON com furos (anel exterior menos furos): [ [exterior], [furo1], [furo2] ]
 * - MultiPolygon GeoJSON: [ [ [exterior], [furo] ], [ [exterior] ] ]
 */
export function calcularAreaPoligono(coords: unknown): number {
  if (!Array.isArray(coords) || coords.length === 0) return 0;

  // 1. Caso seja anel simples: [ [lat,lon], ... ] onde coords[0] é um par [lat,lon]
  if (Array.isArray(coords[0]) && typeof coords[0][0] === 'number') {
    return calcularAreaAnelSimples(coords);
  }

  // 2. Se coords[0][0] for um array, podemos ter:
  //    - Polygon: coords[0] é um anel [ [lat,lon], ... ], portanto coords[0][0] é [lat,lon]
  //    - MultiPolygon: coords[0] é um Polygon [ [ [lat,lon], ... ] ]
  if (Array.isArray(coords[0]) && Array.isArray(coords[0][0])) {
    // MultiPolygon detectado: coords[0][0][0] é um par de coordenadas (array)
    if (Array.isArray(coords[0][0][0])) {
      return coords.reduce((acc, subPoligono) => acc + calcularAreaPoligono(subPoligono), 0);
    }

    // Polygon padrão com anéis: [anelExterior, ...furos]
    // O primeiro anel (índice 0) é o anel exterior; os demais (índices 1..n) são furos/holes
    const areaExterior = calcularAreaAnelSimples(coords[0]);
    let areaFuros = 0;
    for (let i = 1; i < coords.length; i++) {
      areaFuros += calcularAreaAnelSimples(coords[i]);
    }

    return Math.max(0, areaExterior - areaFuros);
  }

  return 0;
}

/**
 * Formata métrica resumida para lista de feições selecionadas
 */
export function formatarMetricaFeicoes(feicoes: FeicaoItem[]): string {
  if (!feicoes || feicoes.length === 0) return '';

  const tipoDe = (f: FeicaoItem) => f.type || f.geometryType;
  const poligonos = feicoes.filter((f) => {
    const t = tipoDe(f);
    return t === 'Polygon' || t === 'MultiPolygon';
  });
  if (poligonos.length > 0) {
    const areaM2 = poligonos.reduce(
      (acc, f) => acc + (calcularAreaPoligono(f.coordinates) || 0),
      0
    );
    if (areaM2 >= 10000) {
      const ha = (areaM2 / 10000).toLocaleString('pt-BR', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 2
      });
      return `${ha} ha`;
    }
    return `${Math.round(areaM2).toLocaleString('pt-BR')} m²`;
  }

  const linhas = feicoes.filter((f) => {
    const t = tipoDe(f);
    return t === 'LineString' || t === 'MultiLineString';
  });
  if (linhas.length > 0) {
    const lenM = linhas.reduce(
      (acc, f) => acc + (calcularComprimentoLinha(f.coordinates) || 0),
      0
    );
    if (lenM >= 1000) {
      const km = (lenM / 1000).toLocaleString('pt-BR', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 2
      });
      return `${km} km`;
    }
    return `${Math.round(lenM).toLocaleString('pt-BR')} m`;
  }

  return '';
}
