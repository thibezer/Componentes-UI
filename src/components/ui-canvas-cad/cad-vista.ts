/* Vista inicial do mapa pelos atributos `centro="lat,lon"` e `zoom`. Valor ausente ou inválido mantém a vista atual. */

import { ZOOM_MAXIMO_MAPA } from '../../gerencigeo-canvas/zoom_opcoes';

export function lerCentro(valor: string | null): [number, number] | null {
  const partes = (valor ?? '').trim().split(/[\s,;]+/).filter(Boolean);
  if (partes.length !== 2) return null;
  const [lat, lon] = partes.map(Number);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
}

export function lerZoom(valor: string | null): number | null {
  const n = valor === null || valor.trim() === '' ? NaN : Number(valor);
  return Number.isFinite(n) && n >= 0 && n <= ZOOM_MAXIMO_MAPA ? n : null;
}

interface MapaComVista {
  getCenter(): unknown;
  getZoom(): number;
  setView(centro: never, zoom: number, opcoes?: { animate: boolean }): unknown;
}

export function aplicarVista(mapa: MapaComVista | null | undefined, host: Element): void {
  const centro = lerCentro(host.getAttribute('centro'));
  const zoom = lerZoom(host.getAttribute('zoom'));
  if (!mapa || (!centro && zoom === null)) return;
  mapa.setView((centro ?? mapa.getCenter()) as never, zoom ?? mapa.getZoom(), { animate: false });
}
