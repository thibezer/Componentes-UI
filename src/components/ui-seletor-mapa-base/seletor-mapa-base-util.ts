/* ====================================================
   UI Seletor de Mapa Base - Funções puras (sem DOM)
   Contagem, direção do popover e miniatura a partir de um tile real
   ==================================================== */

import type { MapaBaseItem } from './tipos';

/** Tile XYZ (Web Mercator). */
export interface TileXYZ {
  z: number;
  x: number;
  y: number;
}

/** Centro padrão das miniaturas: mundo inteiro, zoom 2. */
export const CENTRO_MINIATURA_PADRAO = { lat: 0, lng: 0, zoom: 2 } as const;
const ZOOM_MINIATURA_MAX = 19;
const LAT_MERCATOR_MAX = 85.05112878;

/** `"1 opção"`, `"7 opções"`; contagem inválida vira 0. */
export function textoContagem(n: number): string {
  const total = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  return `${total} ${total === 1 ? 'opção' : 'opções'}`;
}

/**
 * Para onde o popover abre: para baixo se couber abaixo do gatilho, senão para o lado com mais espaço.
 * Valores não finitos são tratados como 0.
 */
export function decidirAbertura(espacoAcima: number, espacoAbaixo: number, alturaPopover: number): 'cima' | 'baixo' {
  const acima = Number.isFinite(espacoAcima) ? espacoAcima : 0;
  const abaixo = Number.isFinite(espacoAbaixo) ? espacoAbaixo : 0;
  const altura = Number.isFinite(alturaPopover) ? Math.max(0, alturaPopover) : 0;
  if (abaixo >= altura) return 'baixo';
  return acima > abaixo ? 'cima' : 'baixo';
}

/** Lê `"lat,lng"` ou `"lat,lng,zoom"`; inválido devolve `null`. */
export function lerCentroMiniatura(valor: string | null | undefined): { lat: number; lng: number; zoom: number } | null {
  if (typeof valor !== 'string' || !valor.trim()) return null;
  const partes = valor.split(',').map((p) => Number(p.trim()));
  if (partes.length < 2 || partes.length > 3) return null;
  const [lat, lng, zoomBruto] = partes;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const zoom = partes.length === 3 ? zoomBruto : CENTRO_MINIATURA_PADRAO.zoom;
  if (!Number.isFinite(zoom)) return null;
  return { lat, lng, zoom: Math.min(ZOOM_MINIATURA_MAX, Math.max(0, Math.round(zoom))) };
}

/** Tile que contém o ponto no zoom dado (latitude limitada à faixa do Web Mercator). */
export function tileDoPonto(lat: number, lng: number, zoom: number): TileXYZ {
  const z = Number.isFinite(zoom) ? Math.min(ZOOM_MINIATURA_MAX, Math.max(0, Math.round(zoom))) : CENTRO_MINIATURA_PADRAO.zoom;
  const n = 2 ** z;
  const latSegura = Number.isFinite(lat) ? Math.min(LAT_MERCATOR_MAX, Math.max(-LAT_MERCATOR_MAX, lat)) : 0;
  const lngSegura = Number.isFinite(lng) ? Math.min(180, Math.max(-180, lng)) : 0;
  const rad = (latSegura * Math.PI) / 180;
  const limitar = (v: number) => Math.min(n - 1, Math.max(0, Math.floor(v)));
  return {
    z,
    x: limitar(((lngSegura + 180) / 360) * n),
    y: limitar(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n)
  };
}

function ehUrlHttp(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

/** Preenche um modelo XYZ (`{z}`, `{x}`, `{y}`, `{s}` → `a`, `{r}` → vazio). Só aceita http(s). */
export function preencherModeloTile(modelo: string | undefined, tile: TileXYZ): string | null {
  if (typeof modelo !== 'string' || !ehUrlHttp(modelo)) return null;
  return modelo
    .replace(/\{z\}/g, String(tile.z))
    .replace(/\{x\}/g, String(tile.x))
    .replace(/\{y\}/g, String(tile.y))
    .replace(/\{s\}/g, 'a')
    .replace(/\{r\}/g, '');
}

/** URL da miniatura: `thumbnailUrl` se houver, senão o tile real de `tileUrl`; `null` sem nenhuma válida. */
export function urlMiniatura(item: MapaBaseItem | undefined, tile: TileXYZ): string | null {
  if (!item) return null;
  if (typeof item.thumbnailUrl === 'string' && ehUrlHttp(item.thumbnailUrl)) return item.thumbnailUrl;
  return preencherModeloTile(item.tileUrl, tile);
}
