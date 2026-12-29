import L from 'leaflet';
import type { CanvasLayerDef } from './types';
import { SUBDOMINIOS_TILES_PADRAO, URL_TILES_PADRAO } from './renderers/tile_renderer';

/** Pré-carrega os tiles da camada base informada; sem camada, ou com ela oculta, não faz requisição nenhuma. */
export function preCarregarTilesRegiao(map: L.Map | null, bounds: L.LatLngBounds, camada?: CanvasLayerDef): void {
  if (!map || !camada || camada.tipo !== 'tile' || !camada.visivel) return;

  const currentZoom = Math.floor(map.getZoom());
  const minZoom = Math.max(currentZoom, 12);
  const maxZoom = Math.min(currentZoom + 1, 19);

  const expandedBounds = bounds.pad(0.2);
  const url = camada.dados?.url || URL_TILES_PADRAO;
  const sub = camada.dados?.subdomains || SUBDOMINIOS_TILES_PADRAO;
  const subdomains: ArrayLike<string> = sub.length ? sub : SUBDOMINIOS_TILES_PADRAO;
  let tileCount = 0;
  const MAX_TILES = 32;

  for (let z = minZoom; z <= maxZoom && tileCount < MAX_TILES; z++) {
    const nw = expandedBounds.getNorthWest();
    const se = expandedBounds.getSouthEast();

    const tileMinX = lonToTileX(nw.lng, z);
    const tileMaxX = lonToTileX(se.lng, z);
    const tileMinY = latToTileY(nw.lat, z);
    const tileMaxY = latToTileY(se.lat, z);

    for (let x = tileMinX; x <= tileMaxX && tileCount < MAX_TILES; x++) {
      for (let y = tileMinY; y <= tileMaxY && tileCount < MAX_TILES; y++) {
        const subdomain = subdomains[(x + y) % subdomains.length];
        let endereco: string;
        try {
          endereco = L.Util.template(url, { r: '', ...camada.dados, s: subdomain, x, y, z });
        } catch {
          return; // URL com variável que só o Leaflet da camada conhece: sem pré-carga
        }

        const img = new Image();
        img.src = endereco;
        tileCount++;
      }
    }
  }
}

function lonToTileX(lon: number, zoom: number): number {
  return Math.floor(((lon + 180) / 360) * Math.pow(2, zoom));
}

function latToTileY(lat: number, zoom: number): number {
  const latRad = (lat * Math.PI) / 180;
  return Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) *
      Math.pow(2, zoom)
  );
}
