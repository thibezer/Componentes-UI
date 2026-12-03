/**
 * HUD de coordenadas do <ui-canvas-cad> (puro, sem DOM): fuso UTM válido e textos exibidos para a posição do cursor.
 * Sem fuso declarado (`zona-projecao`/`fuso`), cada ponto é convertido no seu fuso natural.
 */
import { latLonParaUtm, formatUTM } from '../../gerencigeo-canvas/utils';

export const FUSO_UTM_MIN = 1;
export const FUSO_UTM_MAX = 60;

/** Fuso UTM de um atributo ou propriedade: inteiro de 1 a 60 (`"22"`, `"22S"`, `22.7` → 22); senão `null`. */
export function lerFusoUtm(valor: unknown): number | null {
  let n: number;
  if (typeof valor === 'number') n = Number.isFinite(valor) ? Math.trunc(valor) : NaN;
  else if (typeof valor === 'string') n = parseInt(valor.trim(), 10);
  else return null;
  return Number.isInteger(n) && n >= FUSO_UTM_MIN && n <= FUSO_UTM_MAX ? n : null;
}

export interface TextosHudCoordenadas {
  /** `"24S"`, ou `"—"` fora da faixa UTM. */
  fuso: string;
  utm: string;
  geo: string;
}

/** Textos do HUD com o cursor fora do mapa. */
export const TEXTOS_HUD_VAZIO: Readonly<TextosHudCoordenadas> = Object.freeze({
  fuso: '—',
  utm: 'E: — | N: —',
  geo: 'Lat: — Lon: —'
});

/** `"Zoom: 14"`, `"Zoom: 14.5"` (no máximo 1 casa); zoom inválido vira `"Zoom: —"`. */
export function textoZoomHud(zoom: unknown): string {
  if (typeof zoom !== 'number' || !Number.isFinite(zoom)) return 'Zoom: —';
  const arredondado = Math.round(zoom * 10) / 10;
  return `Zoom: ${Number.isInteger(arredondado) ? arredondado.toFixed(0) : arredondado.toFixed(1)}`;
}

/** Textos do HUD; `null` se a posição não for finita. `fusoDeclarado` inválido ou ausente = fuso natural do ponto. */
export function textosHudCoordenadas(lat: number, lon: number, fusoDeclarado?: number | null): TextosHudCoordenadas | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const utm = latLonParaUtm(lat, lon, lerFusoUtm(fusoDeclarado) ?? undefined);
  return {
    fuso: utm ? `${utm.fuso}${utm.hemisferio}` : '—',
    utm: `E: ${formatUTM(utm?.este, 2)} m | N: ${formatUTM(utm?.norte, 2)} m`.replace(/— m/g, '—'),
    geo: `Lat: ${lat.toFixed(6)}° Lon: ${lon.toFixed(6)}°`
  };
}
