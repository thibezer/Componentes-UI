/*
 * Contrato único de calibração espacial do mapa CAD (L2, puro, sem DOM/Leaflet).
 * Permite ao aplicativo utilizador calibrar datum, fuso UTM (fixo ou automático), altitude de referência,
 * convenção angular, formato de exibição do HUD, tolerâncias de snap/hit-test e grade UTM real.
 */

import type { DatumGeodesico } from './datum';
import { lerFusoUtm } from './coordenadas';

export type ConvencaoAngulo = 'matematico' | 'azimute';
export type FormatoCoordenadaHud = 'utm-geo' | 'utm-dms' | 'geo-dd' | 'geo-dms' | 'utm';

export interface CalibracaoEspacial {
  /** Datum / sistema de referência de exibição e exportação padrão (os dados internos permanecem em SIRGAS 2000). */
  datum: DatumGeodesico;
  /** Fuso UTM fixo (`1..60`) ou `'auto'` para usar sempre o fuso natural de cada ponto. */
  fusoUtm: number | 'auto';
  /** Altitude elipsoidal média de referência (m) usada nas medições lineares, áreas, cotas e offset SGL. */
  altitudeReferenciaM: number;
  /** Convenção de ângulos da linha de comando: `'matematico'` (0°=Leste anti-horário) ou `'azimute'` (0°=Norte horário). */
  convencaoAngulo: ConvencaoAngulo;
  /** Formato de exibição do HUD de coordenadas. */
  formatoHud: FormatoCoordenadaHud;
  /** Casas decimais das coordenadas UTM no HUD (0..6). */
  casasUtm: number;
  /** Casas decimais das coordenadas geográficas DD no HUD (0..10). */
  casasGeo: number;
  /** Tolerância do snap magnético em pixels (1..64). */
  toleranciaSnapPx: number;
  /** Tolerância de hit-test/hover em pixels (1..48). */
  toleranciaHitPx: number;
  /** Passo fixo da grade UTM real em metros (`null` = automático conforme zoom). */
  gradeUtmPassoM: number | null;
}

export const CALIBRACAO_ESPACIAL_PADRAO: Readonly<CalibracaoEspacial> = Object.freeze({
  datum: 'SIRGAS2000',
  fusoUtm: 'auto',
  altitudeReferenciaM: 0,
  convencaoAngulo: 'matematico',
  formatoHud: 'utm-geo',
  casasUtm: 2,
  casasGeo: 6,
  toleranciaSnapPx: 10,
  toleranciaHitPx: 8,
  gradeUtmPassoM: null
});

const DATUNS_VALIDOS: ReadonlySet<string> = new Set(['SIRGAS2000', 'WGS84', 'SAD69', 'SAD69-classico']);
const FORMATOS_HUD_VALIDOS: ReadonlySet<string> = new Set(['utm-geo', 'utm-dms', 'geo-dd', 'geo-dms', 'utm']);

export function ehDatumGeodesico(v: unknown): v is DatumGeodesico {
  return typeof v === 'string' && DATUNS_VALIDOS.has(v);
}

export function ehConvencaoAngulo(v: unknown): v is ConvencaoAngulo {
  return v === 'matematico' || v === 'azimute';
}

export function ehFormatoCoordenadaHud(v: unknown): v is FormatoCoordenadaHud {
  return typeof v === 'string' && FORMATOS_HUD_VALIDOS.has(v);
}

/** Valida e mescla uma calibração parcial sobre a base; valores inválidos preservam o valor da base. */
export function sanearCalibracaoEspacial(
  parcial: Partial<CalibracaoEspacial> | null | undefined,
  base: CalibracaoEspacial = CALIBRACAO_ESPACIAL_PADRAO
): CalibracaoEspacial {
  if (!parcial || typeof parcial !== 'object') return { ...base };
  const s: CalibracaoEspacial = { ...base };

  if ('datum' in parcial && ehDatumGeodesico(parcial.datum)) s.datum = parcial.datum;
  if ('fusoUtm' in parcial) {
    if (parcial.fusoUtm === 'auto' || parcial.fusoUtm === null) {
      s.fusoUtm = 'auto';
    } else {
      const f = lerFusoUtm(parcial.fusoUtm);
      if (f !== null) s.fusoUtm = f;
    }
  }
  if ('altitudeReferenciaM' in parcial && typeof parcial.altitudeReferenciaM === 'number' && Number.isFinite(parcial.altitudeReferenciaM)) {
    s.altitudeReferenciaM = Math.max(-500, Math.min(20000, parcial.altitudeReferenciaM));
  }
  if ('convencaoAngulo' in parcial && ehConvencaoAngulo(parcial.convencaoAngulo)) s.convencaoAngulo = parcial.convencaoAngulo;
  if ('formatoHud' in parcial && ehFormatoCoordenadaHud(parcial.formatoHud)) s.formatoHud = parcial.formatoHud;
  if ('casasUtm' in parcial && typeof parcial.casasUtm === 'number' && Number.isFinite(parcial.casasUtm)) {
    s.casasUtm = Math.max(0, Math.min(6, Math.trunc(parcial.casasUtm)));
  }
  if ('casasGeo' in parcial && typeof parcial.casasGeo === 'number' && Number.isFinite(parcial.casasGeo)) {
    s.casasGeo = Math.max(0, Math.min(10, Math.trunc(parcial.casasGeo)));
  }
  if ('toleranciaSnapPx' in parcial && typeof parcial.toleranciaSnapPx === 'number' && Number.isFinite(parcial.toleranciaSnapPx)) {
    s.toleranciaSnapPx = Math.max(1, Math.min(64, parcial.toleranciaSnapPx));
  }
  if ('toleranciaHitPx' in parcial && typeof parcial.toleranciaHitPx === 'number' && Number.isFinite(parcial.toleranciaHitPx)) {
    s.toleranciaHitPx = Math.max(1, Math.min(48, parcial.toleranciaHitPx));
  }
  if ('gradeUtmPassoM' in parcial) {
    if (parcial.gradeUtmPassoM === null) {
      s.gradeUtmPassoM = null;
    } else if (typeof parcial.gradeUtmPassoM === 'number' && Number.isFinite(parcial.gradeUtmPassoM) && parcial.gradeUtmPassoM > 0) {
      s.gradeUtmPassoM = parcial.gradeUtmPassoM;
    }
  }
  return s;
}

/** Converte um ângulo na convenção informada para o ângulo matemático (0° = Leste, anti-horário). */
export function anguloParaMatematico(anguloGraus: number, convencao: ConvencaoAngulo): number {
  if (!Number.isFinite(anguloGraus)) return NaN;
  return convencao === 'azimute' ? (90 - anguloGraus) : anguloGraus;
}

/** Converte um ângulo matemático (0° = Leste, anti-horário) para a convenção informada (`[0, 360)`). */
export function matematicoParaAngulo(anguloGraus: number, convencao: ConvencaoAngulo): number {
  if (!Number.isFinite(anguloGraus)) return NaN;
  const raw = convencao === 'azimute' ? (90 - anguloGraus) : anguloGraus;
  return ((raw % 360) + 360) % 360;
}
