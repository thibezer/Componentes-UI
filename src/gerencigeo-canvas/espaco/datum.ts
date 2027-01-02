/*
 * Elipsoides, conversão geodésica ⇄ ECEF e transformações de datum (L2, puro).
 * Parâmetros oficiais IBGE R.PR 1/2005:
 *   - SAD69/96 (realização mais recente): (-67.35, +3.88, -38.22) m
 *   - SAD69 clássico (realização 1969):   (-66.87, +4.37, -38.52) m
 */

export interface Elipsoide {
  a: number;
  f: number;
}

export const ELIPSOIDE_GRS80: Elipsoide = Object.freeze({ a: 6378137, f: 1 / 298.257222101 });
/** Elipsoide do SAD69 (GRS67 modificado). */
export const ELIPSOIDE_SAD69: Elipsoide = Object.freeze({ a: 6378160, f: 1 / 298.25 });

/** Raio médio autálico aproximado do GRS80 (m), usado no fator de escala por altitude `(R + h) / R`. */
export const RAIO_MEDIO_GRS80 = 6371008.8;
/** Constante esférica equatorial (m/°), mantida apenas como referência/legado explícito. */
export const METROS_POR_GRAU_ESFERICO = 111320;

export type RealizacaoSad69 = 'SAD69/96' | 'SAD69-classico';
export type DatumGeodesico = 'SIRGAS2000' | 'WGS84' | 'SAD69' | 'SAD69-classico';

const DESLOCAMENTO_SAD69_96 = [-67.35, 3.88, -38.22] as const;
const DESLOCAMENTO_SAD69_CLASSICO = [-66.87, 4.37, -38.52] as const;
const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

export interface OpcoesDatum {
  /** Altitude elipsoidal (m). Padrão `0`. */
  altitudeM?: number;
  /** Realização do SAD69 (padrão `'SAD69/96'`, R.PR 1/2005 IBGE). */
  realizacao?: RealizacaoSad69;
}

/** Converte `[lat, lon]` (graus) e `altitudeM` (m) para cartesianas geocêntricas ECEF `(X, Y, Z)`. */
export function geodesicoParaEcef(
  lat: number,
  lon: number,
  altitudeM = 0,
  elipsoide: Elipsoide = ELIPSOIDE_GRS80
): [number, number, number] {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [NaN, NaN, NaN];
  const e2 = elipsoide.f * (2 - elipsoide.f);
  const phi = lat * RAD;
  const lam = lon * RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const n = elipsoide.a / Math.sqrt(1 - e2 * sinPhi * sinPhi);
  const h = Number.isFinite(altitudeM) ? altitudeM : 0;
  return [
    (n + h) * cosPhi * Math.cos(lam),
    (n + h) * cosPhi * Math.sin(lam),
    (n * (1 - e2) + h) * sinPhi
  ];
}

/** Converte cartesianas geocêntricas ECEF `(X, Y, Z)` para `[lat, lon, altitudeM]`. */
export function ecefParaGeodesico(
  x: number,
  y: number,
  z: number,
  elipsoide: Elipsoide = ELIPSOIDE_GRS80
): [number, number, number] {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return [NaN, NaN, NaN];
  const e2 = elipsoide.f * (2 - elipsoide.f);
  const b = elipsoide.a * (1 - elipsoide.f);
  const p = Math.hypot(x, y);
  const lon = Math.atan2(y, x);
  if (p < 1e-10) {
    return [z >= 0 ? 90 : -90, lon * DEG, Math.abs(z) - b];
  }
  let lat = Math.atan2(z, p * (1 - e2));
  let h = 0;
  for (let i = 0; i < 8; i++) {
    const sinLat = Math.sin(lat);
    const cosLat = Math.cos(lat);
    const n = elipsoide.a / Math.sqrt(1 - e2 * sinLat * sinLat);
    h = Math.abs(cosLat) > 1e-12 ? p / cosLat - n : Math.abs(z) / Math.abs(sinLat) - n * (1 - e2);
    const denom = n + h;
    lat = Math.atan2(z, p * (1 - e2 * (denom !== 0 ? n / denom : 1)));
  }
  return [lat * DEG, lon * DEG, h];
}

function deslocamentoDe(realizacao: RealizacaoSad69): readonly [number, number, number] {
  return realizacao === 'SAD69-classico' ? DESLOCAMENTO_SAD69_CLASSICO : DESLOCAMENTO_SAD69_96;
}

function transladar(
  lat: number,
  lon: number,
  de: Elipsoide,
  para: Elipsoide,
  sinal: 1 | -1,
  opcoes?: OpcoesDatum
): [number, number] {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [NaN, NaN];
  const d = deslocamentoDe(opcoes?.realizacao ?? 'SAD69/96');
  const h = Number.isFinite(opcoes?.altitudeM) ? opcoes!.altitudeM! : 0;
  const [x, y, z] = geodesicoParaEcef(lat, lon, h, de);
  const [lat2, lon2] = ecefParaGeodesico(x + sinal * d[0], y + sinal * d[1], z + sinal * d[2], para);
  return [lat2, lon2];
}

export const sad69ParaSirgas = (lat: number, lon: number, opcoes?: OpcoesDatum): [number, number] =>
  transladar(lat, lon, ELIPSOIDE_SAD69, ELIPSOIDE_GRS80, 1, opcoes);

export const sirgasParaSad69 = (lat: number, lon: number, opcoes?: OpcoesDatum): [number, number] =>
  transladar(lat, lon, ELIPSOIDE_GRS80, ELIPSOIDE_SAD69, -1, opcoes);

/**
 * Converte `[lat, lon]` entre `SIRGAS2000`, `WGS84`, `SAD69` (96) e `SAD69-classico`.
 * Observação: a diferença geométrica entre elipsoides WGS84 e GRS80/SIRGAS2000 é < 0,1 mm.
 */
export function converterDatum(
  lat: number,
  lon: number,
  de: DatumGeodesico,
  para: DatumGeodesico,
  altitudeM = 0
): [number, number] {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [NaN, NaN];
  const norm = (d: DatumGeodesico) => (d === 'WGS84' ? 'SIRGAS2000' : d);
  const origem = norm(de);
  const destino = norm(para);
  if (origem === destino) return [lat, lon];

  let sirgas: [number, number];
  if (origem === 'SIRGAS2000') sirgas = [lat, lon];
  else if (origem === 'SAD69-classico') sirgas = sad69ParaSirgas(lat, lon, { altitudeM, realizacao: 'SAD69-classico' });
  else sirgas = sad69ParaSirgas(lat, lon, { altitudeM, realizacao: 'SAD69/96' });

  if (destino === 'SIRGAS2000') return sirgas;
  if (destino === 'SAD69-classico') return sirgasParaSad69(sirgas[0], sirgas[1], { altitudeM, realizacao: 'SAD69-classico' });
  return sirgasParaSad69(sirgas[0], sirgas[1], { altitudeM, realizacao: 'SAD69/96' });
}
