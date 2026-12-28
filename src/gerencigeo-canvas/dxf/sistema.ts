/* Conversão entre o XY do desenho e [lat, lon]. */

import type { LatLonPar } from '../feature_types';
import { latLonParaUtmExato, utmParaLatLon } from '../espaco/utm';
import { ELIPSOIDE_GRS80, ELIPSOIDE_SAD69, sad69ParaSirgas, sirgasParaSad69 } from '../espaco/datum';
import type { SistemaDxf } from './tipos';

export const METROS_POR_GRAU = 111320;

export type XY = [number, number];

export function sistemaValido(s: unknown): s is SistemaDxf {
  const v = s as SistemaDxf | null | undefined;
  if (!v || typeof v !== 'object') return false;
  if (v.tipo === 'geografico') return true;
  if (v.tipo === 'utm' && v.datum !== undefined && v.datum !== 'SIRGAS2000' && v.datum !== 'SAD69') return false;
  if (v.tipo === 'utm') return Number.isInteger(v.fuso) && v.fuso >= 1 && v.fuso <= 60 && (v.hemisferio === 'N' || v.hemisferio === 'S');
  return v.tipo === 'local' && Array.isArray(v.origem) && latLonValido(v.origem) && Math.abs(v.origem[0]) < 89;
}

export function latLonValido(p: unknown): p is LatLonPar {
  return Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;
}

export function paraLatLon(p: XY, sistema: SistemaDxf, escala: number): LatLonPar | null {
  const [x, y] = p;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  let r: LatLonPar | null;
  if (sistema.tipo === 'geografico') r = [y, x];
  else if (sistema.tipo === 'utm') {
    const este = x * escala;
    const norte = y * escala;
    // desenho sem georreferência (valores pequenos) viraria um ponto perto do polo
    if (Math.abs(este) <= 10000 || (sistema.hemisferio === 'S' && Math.abs(norte) <= 10000)) return null;
    const sad = sistema.datum === 'SAD69';
    r = utmParaLatLon(este, norte, sistema.fuso, sistema.hemisferio, sad ? ELIPSOIDE_SAD69 : ELIPSOIDE_GRS80);
    if (r && sad) r = sad69ParaSirgas(r[0], r[1]);
  }
  else {
    const [lat0, lon0] = sistema.origem;
    r = [lat0 + (y * escala) / METROS_POR_GRAU, lon0 + (x * escala) / (METROS_POR_GRAU * Math.cos((lat0 * Math.PI) / 180))];
  }
  return latLonValido(r) ? r : null;
}

export function paraXY(p: unknown, sistema: SistemaDxf): XY | null {
  if (!latLonValido(p)) return null;
  const [lat, lon] = p;
  if (sistema.tipo === 'geografico') return [lon, lat];
  if (sistema.tipo === 'utm') {
    const sad = sistema.datum === 'SAD69';
    const [la, lo] = sad ? sirgasParaSad69(lat, lon) : [lat, lon];
    const u = latLonParaUtmExato(la, lo, sistema.fuso, sad ? ELIPSOIDE_SAD69 : ELIPSOIDE_GRS80);
    if (!u) return null;
    // o desenho inteiro fica num hemisfério só: o falso norte acompanha o do sistema, não o de cada ponto
    const ajuste = u.hemisferio === sistema.hemisferio ? 0 : sistema.hemisferio === 'S' ? 1e7 : -1e7;
    return [u.este, u.norte + ajuste];
  }
  const [lat0, lon0] = sistema.origem;
  return [(lon - lon0) * METROS_POR_GRAU * Math.cos((lat0 * Math.PI) / 180), (lat - lat0) * METROS_POR_GRAU];
}
