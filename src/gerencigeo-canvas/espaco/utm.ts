/*
 * Projeção UTM SIRGAS 2000 / GRS80 (conversão direta e inversa pura, sem DOM nem Leaflet).
 * Usada pelo modo plano cartográfico do offset e pelos utilitários de coordenadas.
 */

import { ELIPSOIDE_GRS80, type Elipsoide } from './datum';

export interface CoordenadaUTM {
  este: number;
  norte: number;
  fuso: number;
  hemisferio: 'N' | 'S';
}

const UTM_K0 = 0.9996;

/** Fuso UTM natural (1 a 60) para uma longitude em graus decimais (`NaN` se não finita). */
export function fusoUtmNatural(lon: number): number {
  if (!Number.isFinite(lon)) return NaN;
  const lonNorm = ((((lon + 180) % 360) + 360) % 360) - 180;
  return Math.max(1, Math.min(60, Math.floor((lonNorm + 180) / 6) + 1));
}

/**
 * Converte latitude e longitude (graus decimais SIRGAS 2000 / WGS-84) para UTM sem arredondamento prematuro.
 */
export function latLonParaUtmExato(lat: number, lon: number, fusoForcado?: number, elipsoide: Elipsoide = ELIPSOIDE_GRS80): CoordenadaUTM | null {
  const GRS80_A = elipsoide.a;
  const GRS80_E2 = elipsoide.f * (2 - elipsoide.f);
  const GRS80_EP2 = GRS80_E2 / (1 - GRS80_E2);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 84 || Math.abs(lon) > 180) {
    return null;
  }

  const fuso = Number.isInteger(fusoForcado) && fusoForcado! >= 1 && fusoForcado! <= 60
    ? fusoForcado!
    : fusoUtmNatural(lon);

  const lon0 = (fuso * 6 - 183) * (Math.PI / 180);
  const phi = lat * (Math.PI / 180);
  const lambda = lon * (Math.PI / 180);

  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const tanPhi = Math.tan(phi);

  const n = GRS80_A / Math.sqrt(1 - GRS80_E2 * sinPhi * sinPhi);
  const t = tanPhi * tanPhi;
  const c = GRS80_EP2 * cosPhi * cosPhi;
  // Normaliza Δλ para [-π, π] para evitar explosão numérica no antimeridiano com `fusoForcado`
  let dLon = lambda - lon0;
  while (dLon > Math.PI) dLon -= 2 * Math.PI;
  while (dLon < -Math.PI) dLon += 2 * Math.PI;
  const a = dLon * cosPhi;

  const e4 = GRS80_E2 * GRS80_E2;
  const e6 = e4 * GRS80_E2;
  const m = GRS80_A * (
    (1 - GRS80_E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi
    - (3 * GRS80_E2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi)
    + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi)
    - (35 * e6 / 3072) * Math.sin(6 * phi)
  );

  const a2 = a * a;
  const a3 = a2 * a;
  const a4 = a2 * a2;
  const a5 = a4 * a;
  const a6 = a3 * a3;

  const este = UTM_K0 * n * (
    a
    + (1 - t + c) * a3 / 6
    + (5 - 18 * t + t * t + 72 * c - 58 * GRS80_EP2) * a5 / 120
  ) + 500000;

  let norte = UTM_K0 * (
    m + n * tanPhi * (
      a2 / 2
      + (5 - t + 9 * c + 4 * c * c) * a4 / 24
      + (61 - 58 * t + t * t + 600 * c - 330 * GRS80_EP2) * a6 / 720
    )
  );

  const hemisferio: 'N' | 'S' = lat < 0 ? 'S' : 'N';
  if (lat < 0) norte += 10000000;

  return { este, norte, fuso, hemisferio };
}

/**
 * Converte coordenadas planas UTM (SIRGAS 2000 / GRS80) de volta para `[lat, lon]` em graus decimais.
 */
export function utmParaLatLon(
  este: number,
  norte: number,
  fuso: number,
  hemisferio: 'N' | 'S' = 'S',
  elipsoide: Elipsoide = ELIPSOIDE_GRS80
): [number, number] | null {
  const GRS80_A = elipsoide.a;
  const GRS80_E2 = elipsoide.f * (2 - elipsoide.f);
  const GRS80_EP2 = GRS80_E2 / (1 - GRS80_E2);
  if (!Number.isFinite(este) || !Number.isFinite(norte) || !Number.isInteger(fuso) || fuso < 1 || fuso > 60) {
    return null;
  }
  const x = este - 500000;
  const y = hemisferio === 'S' ? norte - 10000000 : norte;
  const m = y / UTM_K0;

  const e2 = GRS80_E2;
  const e4 = e2 * e2;
  const e6 = e4 * e2;
  const mu = m / (GRS80_A * (1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256));

  const raiz = Math.sqrt(1 - e2);
  const e1 = (1 - raiz) / (1 + raiz);
  const e12 = e1 * e1;
  const e13 = e12 * e1;
  const e14 = e12 * e12;

  const phi1 = mu
    + (3 * e1 / 2 - 27 * e13 / 32) * Math.sin(2 * mu)
    + (21 * e12 / 16 - 55 * e14 / 32) * Math.sin(4 * mu)
    + (151 * e13 / 96) * Math.sin(6 * mu)
    + (1097 * e14 / 512) * Math.sin(8 * mu);

  const sin1 = Math.sin(phi1);
  const cos1 = Math.cos(phi1);
  const tan1 = Math.tan(phi1);
  if (Math.abs(cos1) < 1e-12) return null;

  const w2 = 1 - e2 * sin1 * sin1;
  const n1 = GRS80_A / Math.sqrt(w2);
  const r1 = (GRS80_A * (1 - e2)) / (w2 * Math.sqrt(w2));
  const c1 = GRS80_EP2 * cos1 * cos1;
  const t1 = tan1 * tan1;
  const d = x / (n1 * UTM_K0);

  const d2 = d * d;
  const d3 = d2 * d;
  const d4 = d2 * d2;
  const d5 = d4 * d;
  const d6 = d3 * d3;

  const latRad = phi1 - ((n1 * tan1) / r1) * (
    d2 / 2
    - (5 + 3 * t1 + 10 * c1 - 4 * c1 * c1 - 9 * GRS80_EP2) * d4 / 24
    + (61 + 90 * t1 + 298 * c1 + 45 * t1 * t1 - 252 * GRS80_EP2 - 3 * c1 * c1) * d6 / 720
  );

  const lon0 = (fuso * 6 - 183) * (Math.PI / 180);
  const lonRad = lon0 + (
    d
    - (1 + 2 * t1 + c1) * d3 / 6
    + (5 - 2 * c1 + 28 * t1 - 3 * c1 * c1 + 8 * GRS80_EP2 + 24 * t1 * t1) * d5 / 120
  ) / cos1;

  const lat = (latRad * 180) / Math.PI;
  let lon = (lonRad * 180) / Math.PI;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90) return null;
  lon = ((((lon + 180) % 360) + 360) % 360) - 180;
  return [lat, lon];
}
