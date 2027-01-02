/**
 * HUD de coordenadas do <ui-canvas-cad> (puro, sem DOM): fuso UTM válido e textos exibidos para a posição do cursor.
 * Sem fuso declarado (`zona-projecao`/`fuso`), cada ponto é convertido no seu fuso natural.
 */
import { latLonParaUtmExato, formatUTM } from '../../gerencigeo-canvas/utils';
import { ddParaDms } from '../../gerencigeo-canvas/dms';
import { ELIPSOIDE_SAD69, ELIPSOIDE_GRS80, converterDatum, type DatumGeodesico } from '../../gerencigeo-canvas/espaco/datum';
import { FUSO_UTM_MIN, FUSO_UTM_MAX, lerFusoUtm } from '../../gerencigeo-canvas/espaco/coordenadas';
import type { FormatoCoordenadaHud } from '../../gerencigeo-canvas/espaco/calibracao';

export { FUSO_UTM_MIN, FUSO_UTM_MAX, lerFusoUtm };

export interface TextosHudCoordenadas {
  /** `"24S"`, ou `"—"` fora da faixa UTM. */
  fuso: string;
  utm: string;
  geo: string;
}

export interface OpcoesHudCoordenadas {
  datum?: DatumGeodesico;
  formato?: FormatoCoordenadaHud;
  casasUtm?: number;
  casasGeo?: number;
  altitudeM?: number;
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
export function textosHudCoordenadas(
  lat: number,
  lon: number,
  fusoDeclarado?: number | null,
  opcoes?: OpcoesHudCoordenadas
): TextosHudCoordenadas | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const datum = opcoes?.datum ?? 'SIRGAS2000';
  const formato = opcoes?.formato ?? 'utm-geo';
  const casasUtm = opcoes?.casasUtm ?? 2;
  const casasGeo = opcoes?.casasGeo ?? 6;

  const [la, lo] = datum === 'SIRGAS2000' || datum === 'WGS84'
    ? [lat, lon]
    : converterDatum(lat, lon, 'SIRGAS2000', datum, opcoes?.altitudeM ?? 0);

  const elipsoide = datum === 'SAD69' || datum === 'SAD69-classico' ? ELIPSOIDE_SAD69 : ELIPSOIDE_GRS80;
  const utm = latLonParaUtmExato(la, lo, lerFusoUtm(fusoDeclarado) ?? undefined, elipsoide);
  const textoUtm = `E: ${formatUTM(utm?.este, casasUtm)} m | N: ${formatUTM(utm?.norte, casasUtm)} m`.replace(/— m/g, '—');
  const usarDms = formato === 'utm-dms' || formato === 'geo-dms';
  const textoGeo = usarDms
    ? `Lat: ${ddParaDms(la, 'lat', 2)} Lon: ${ddParaDms(lo, 'lon', 2)}`
    : `Lat: ${la.toFixed(casasGeo)}° Lon: ${lo.toFixed(casasGeo)}°`;

  return {
    fuso: utm ? `${utm.fuso}${utm.hemisferio}` : '—',
    utm: formato === 'geo-dd' || formato === 'geo-dms' ? '' : textoUtm,
    geo: formato === 'utm' ? '' : textoGeo
  };
}
