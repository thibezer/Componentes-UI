/*
 * Parsing e validação de coordenadas geográficas e fuso UTM (L2, puro, fonte única).
 */

import type { LatLonPar } from '../feature_types';
import { dmsParaDd } from '../dms';

export const FUSO_UTM_MIN = 1;
export const FUSO_UTM_MAX = 60;

export interface CoordenadaGeo {
  lat: number;
  lon: number;
}

/** Fuso UTM de um atributo ou propriedade: inteiro de 1 a 60 (`"22"`, `"22S"`, `22.7` → 22); senão `null`. */
export function lerFusoUtm(valor: unknown): number | null {
  let n: number;
  if (typeof valor === 'number') n = Number.isFinite(valor) ? Math.trunc(valor) : NaN;
  else if (typeof valor === 'string') n = parseInt(valor.trim(), 10);
  else return null;
  return Number.isInteger(n) && n >= FUSO_UTM_MIN && n <= FUSO_UTM_MAX ? n : null;
}

/** Valida se `p` é um par `[lat, lon]` finito dentro de `[-90, 90] × [-180, 180]`. */
export function latLonValido(p: unknown): p is LatLonPar {
  return Array.isArray(p) && p.length >= 2
    && typeof p[0] === 'number' && typeof p[1] === 'number'
    && Number.isFinite(p[0]) && Number.isFinite(p[1])
    && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;
}

/** Decimal com ponto ou vírgula (`-23.5`, `-23,5`, `+46`); notação de milhar ou texto extra não entram. */
const DECIMAL_COORDENADA = /^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/;

/** Número de uma coordenada: finito, decimal em texto ou DMS respeitando o eixo. */
export function lerNumeroCoordenada(val: unknown, eixo?: 'lat' | 'lon'): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
  if (typeof val !== 'string') return NaN;
  const t = val.trim();
  if (DECIMAL_COORDENADA.test(t)) return Number(t.replace(',', '.'));
  const dms = dmsParaDd(t, eixo);
  return dms === null ? NaN : dms;
}

/**
 * Converte e valida coordenadas geográficas (Lat/Lon) em graus decimais.
 * - Aceita DMS respeitando eixo (`N/S` só em lat, `L/O/E/W` só em lon)
 * - Trata vírgula decimal brasileira
 * - Filtra NaN, Infinity e Null Island (0, 0) salvo `opcoes.aceitarOrigem`
 * - Rejeita coordenadas planas métricas fora de `±90 / ±180`
 */
export function parseCoordenada(rawLat: unknown, rawLon: unknown, opcoes?: { aceitarOrigem?: boolean }): CoordenadaGeo | null {
  if (rawLat === null || rawLat === undefined || rawLon === null || rawLon === undefined) {
    return null;
  }

  const lat = lerNumeroCoordenada(rawLat, 'lat');
  const lon = lerNumeroCoordenada(rawLon, 'lon');

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return null;
  }

  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    console.warn(`[gerencigeo-canvas] Coordenada fora do limite geográfico WGS-84 (Lat: ${lat}, Lon: ${lon}). Parece ser projeção UTM plana.`);
    return null;
  }

  if (lat === 0 && lon === 0 && !opcoes?.aceitarOrigem) {
    return null;
  }

  return { lat, lon };
}

/** Formata valor numérico UTM em pt-BR; entradas não finitas (`NaN`, `Infinity`, `null`, `undefined`) viram `'—'`. */
export function formatUTM(val: number | null | undefined, casas = 3): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  const c = Number.isFinite(casas) ? Math.max(0, Math.min(10, Math.trunc(casas))) : 3;
  return val.toLocaleString('pt-BR', {
    minimumFractionDigits: c,
    maximumFractionDigits: c
  });
}
