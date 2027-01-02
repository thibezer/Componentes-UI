/* Conversão entre o XY do desenho e [lat, lon]. */

import type { LatLonPar } from '../feature_types';
import { latLonParaUtmExato, utmParaLatLon } from '../espaco/utm';
import { ELIPSOIDE_GRS80, ELIPSOIDE_SAD69, METROS_POR_GRAU_ESFERICO, sad69ParaSirgas, sirgasParaSad69 } from '../espaco/datum';
import { latLonValido } from '../espaco/coordenadas';
import { metrosPorGrau } from '../feature_metricas';
import type { SistemaDxf } from './tipos';

export const METROS_POR_GRAU = METROS_POR_GRAU_ESFERICO;
export { latLonValido };

export type XY = [number, number];

export function sistemaValido(s: unknown): s is SistemaDxf {
  const v = s as SistemaDxf | null | undefined;
  if (!v || typeof v !== 'object') return false;
  if (v.tipo === 'geografico') return true;
  if (v.tipo === 'utm' && v.datum !== undefined && v.datum !== 'SIRGAS2000' && v.datum !== 'SAD69' && v.datum !== 'SAD69-classico') return false;
  if (v.tipo === 'utm') return Number.isInteger(v.fuso) && v.fuso >= 1 && v.fuso <= 60 && (v.hemisferio === 'N' || v.hemisferio === 'S');
  return v.tipo === 'local' && Array.isArray(v.origem) && latLonValido(v.origem) && Math.abs(v.origem[0]) < 89;
}

function realizacaoSad69De(sistema: { datum?: 'SIRGAS2000' | 'SAD69' | 'SAD69-classico' }) {
  return sistema.datum === 'SAD69-classico' ? 'SAD69-classico' : 'SAD69/96';
}

export function paraLatLon(p: XY, sistema: SistemaDxf, escala: number): LatLonPar | null {
  const [x, y] = p;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  let r: LatLonPar | null;
  if (sistema.tipo === 'geografico') r = [y, x];
  else if (sistema.tipo === 'utm') {
    const este = x * escala;
    const norte = y * escala;
    // desenho sem georreferência (valores pequenos ou este negativo) viraria um ponto inválido
    if (este <= 10000 || (sistema.hemisferio === 'S' && Math.abs(norte) <= 10000)) return null;
    const sad = sistema.datum === 'SAD69' || sistema.datum === 'SAD69-classico';
    r = utmParaLatLon(este, norte, sistema.fuso, sistema.hemisferio, sad ? ELIPSOIDE_SAD69 : ELIPSOIDE_GRS80);
    if (r && sad) r = sad69ParaSirgas(r[0], r[1], { realizacao: realizacaoSad69De(sistema) });
  } else {
    const [lat0, lon0] = sistema.origem;
    const mp = metrosPorGrau(lat0);
    r = [lat0 + (y * escala) / mp.lat, lon0 + (x * escala) / Math.max(mp.lng, 1)];
  }
  return latLonValido(r) ? r : null;
}

export function paraXY(p: unknown, sistema: SistemaDxf): XY | null {
  if (!latLonValido(p)) return null;
  const [lat, lon] = p;
  if (sistema.tipo === 'geografico') return [lon, lat];
  if (sistema.tipo === 'utm') {
    const sad = sistema.datum === 'SAD69' || sistema.datum === 'SAD69-classico';
    const [la, lo] = sad ? sirgasParaSad69(lat, lon, { realizacao: realizacaoSad69De(sistema) }) : [lat, lon];
    const u = latLonParaUtmExato(la, lo, sistema.fuso, sad ? ELIPSOIDE_SAD69 : ELIPSOIDE_GRS80);
    if (!u) return null;
    // o desenho inteiro fica num hemisfério só: o falso norte acompanha o do sistema, não o de cada ponto
    const ajuste = u.hemisferio === sistema.hemisferio ? 0 : sistema.hemisferio === 'S' ? 1e7 : -1e7;
    return [u.este, u.norte + ajuste];
  }
  const [lat0, lon0] = sistema.origem;
  const mp = metrosPorGrau(lat0);
  return [(lon - lon0) * Math.max(mp.lng, 1), (lat - lat0) * mp.lat];
}
