/* SAD69 ⇄ SIRGAS 2000 (translação geocêntrica oficial do IBGE, R.PR 1/2005). Puro. */

export interface Elipsoide {
  a: number;
  f: number;
}

export const ELIPSOIDE_GRS80: Elipsoide = { a: 6378137, f: 1 / 298.257222101 };
/** Elipsoide do SAD69 (GRS67 modificado). */
export const ELIPSOIDE_SAD69: Elipsoide = { a: 6378160, f: 1 / 298.25 };

const DESLOCAMENTO = [-67.35, 3.88, -38.22] as const; // SAD69 → SIRGAS 2000, em metros
const RAD = Math.PI / 180;

function transladar(lat: number, lon: number, de: Elipsoide, para: Elipsoide, sinal: 1 | -1): [number, number] {
  const e2 = de.f * (2 - de.f);
  const phi = lat * RAD;
  const n = de.a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
  const x = n * Math.cos(phi) * Math.cos(lon * RAD) + sinal * DESLOCAMENTO[0];
  const y = n * Math.cos(phi) * Math.sin(lon * RAD) + sinal * DESLOCAMENTO[1];
  const z = n * (1 - e2) * Math.sin(phi) + sinal * DESLOCAMENTO[2];

  const e2b = para.f * (2 - para.f);
  const p = Math.hypot(x, y);
  let phi2 = Math.atan2(z, p * (1 - e2b));
  for (let i = 0; i < 4; i++) {
    const s = Math.sin(phi2);
    const n2 = para.a / Math.sqrt(1 - e2b * s * s);
    phi2 = Math.atan2(z + e2b * n2 * s, p);
  }
  return [phi2 / RAD, Math.atan2(y, x) / RAD];
}

export const sad69ParaSirgas = (lat: number, lon: number): [number, number] => transladar(lat, lon, ELIPSOIDE_SAD69, ELIPSOIDE_GRS80, 1);
export const sirgasParaSad69 = (lat: number, lon: number): [number, number] => transladar(lat, lon, ELIPSOIDE_GRS80, ELIPSOIDE_SAD69, -1);
