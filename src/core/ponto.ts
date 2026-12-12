/*
 * Validação e normalização central de pontos (camada L1, puro, sem DOM).
 *
 * Aditivo: nada no kit usa isto ainda (Lote 1 do protocolo Kit ↔ App). Existe para substituir, aos poucos, as
 * checagens de `NaN`/`Infinity` espalhadas e o frágil `if (!lat || !lon)`, que descarta a coordenada 0.
 *
 * Contrato herdado do app (não mudar): longitude chega como `lon` ou `lng`, com `lon` vencendo; par é `[lat, lon]`.
 * Nenhuma função aqui lança: entrada hostil devolve `false`/`null`.
 */

/** Ponto geográfico normalizado: sempre `lat` e `lon` finitos. */
export interface PontoLatLon {
  lat: number;
  lon: number;
}

/** `true` só para número finito (0 e negativos valem; `NaN`, `±Infinity` e strings não). */
export function ehNumeroFinito(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Número finito vindo de número ou string numérica ("-47.9"); senão `null`. O 0 é válido. */
export function paraNumeroFinito(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const t = v.trim();
    if (t === '') return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** `true` para um array de exatamente 2 números finitos. */
export function ehPar(v: unknown): v is [number, number] {
  return Array.isArray(v) && v.length === 2 && ehNumeroFinito(v[0]) && ehNumeroFinito(v[1]);
}

/** Lê um par de um array de 2 ou 3 itens (posição GeoJSON com altitude). Devolve só os 2 primeiros ou `null`. */
export function lerPar(v: unknown): [number, number] | null {
  if (!Array.isArray(v) || v.length < 2 || v.length > 3) return null;
  const a = v[0];
  const b = v[1];
  return ehNumeroFinito(a) && ehNumeroFinito(b) ? [a, b] : null;
}

/** Faixa geográfica: `lat` em [-90, 90] e `lon` em [-180, 180], ambos finitos. (0, 0) é válido. */
export function ehLatLonValido(lat: unknown, lon: unknown): boolean {
  return ehNumeroFinito(lat) && ehNumeroFinito(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

/**
 * Normaliza para `{ lat, lon }`. Aceita `{ lat, lon }`, `{ lat, lng }` (Leaflet) e `[lat, lon]`. Strings numéricas
 * são convertidas. Com `lon` e `lng` juntos, `lon` vence (como o app); se `lon` é inválido, tenta `lng`.
 * Não valida a faixa geográfica (use `ehLatLonValido`). Nunca lança, nunca muta a entrada.
 */
export function normalizarPonto(bruto: unknown): PontoLatLon | null {
  try {
    if (Array.isArray(bruto)) {
      const par = lerPar(bruto);
      return par ? { lat: par[0], lon: par[1] } : null;
    }
    if (bruto === null || typeof bruto !== 'object') return null;
    const o = bruto as { lat?: unknown; lon?: unknown; lng?: unknown };
    const lat = paraNumeroFinito(o.lat);
    if (lat === null) return null;
    const lon = paraNumeroFinito(o.lon) ?? paraNumeroFinito(o.lng);
    return lon === null ? null : { lat, lon };
  } catch {
    return null;
  }
}

/*
 * Tipos base (Lote 3, só tipos, zero runtime). Os tipos antigos continuam exportados pelos seus módulos, sem mudança;
 * `ponto-tipos.test.ts` prova em tempo de compilação que eles têm exatamente a forma destes.
 */

/** Ponto em um plano de pixels/mundo/mm: `{ x, y }`. Forma comum de `PontoPx`, `PontoPixel` e `PontoMundo`. */
export interface PontoXY {
  x: number;
  y: number;
}

/** Par de coordenadas `[a, b]`. No espaço geográfico é `[lat, lon]`; no plano é `[x, y]`. Forma de `Par`, `LatLonPar` e `XY`. */
export type ParNumeros = [number, number];
