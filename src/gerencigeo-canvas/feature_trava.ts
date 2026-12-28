/*
 * Trava de direção do desenho (L2, puro, sem DOM): ortogonal (90°) e polar (45°, 30°...), como F8/F10 dos CAD.
 * `null` = desligada.
 */

import type { LatLonPar } from './feature_types';
import { restringirAngulo } from './feature_edicao_nos';

export type PassoTrava = number | null;

export const PASSO_ORTO = 90;
export const PASSO_POLAR = 45;

/** Entrada hostil → passo em (0, 180] graus ou `null`. */
export function normalizarPasso(valor: unknown): PassoTrava {
  return typeof valor === 'number' && Number.isFinite(valor) && valor > 0 && valor <= 180 ? valor : null;
}

export function rotuloTrava(passo: PassoTrava): string {
  if (passo === null) return '';
  return passo === PASSO_ORTO ? 'Orto' : `Polar ${passo}°`;
}

/** F8 alterna o orto e F10 o polar; `undefined` = a tecla não é de trava. */
export function passoDaTecla(tecla: string, atual: PassoTrava): PassoTrava | undefined {
  if (tecla === 'F8') return atual === PASSO_ORTO ? null : PASSO_ORTO;
  if (tecla === 'F10') return atual !== null && atual !== PASSO_ORTO ? null : PASSO_POLAR;
  return undefined;
}

/** `coord` presa à direção permitida a partir de `ancora` (sem trava ou sem âncora, a própria `coord`). */
export function aplicarTrava(ancora: LatLonPar | null, coord: LatLonPar, passo: PassoTrava): LatLonPar {
  return ancora && passo !== null ? restringirAngulo(ancora, coord, passo) : coord;
}
