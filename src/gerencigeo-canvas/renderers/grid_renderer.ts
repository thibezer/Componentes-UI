import L from 'leaflet';
import type { ILayerRenderer } from '../layer_renderer_factory';
import type { CanvasLayerDef, CanvasRenderContext } from '../types';
import { fusoUtmNatural, latLonParaUtmExato, utmParaLatLon } from '../espaco/utm';
import { ELIPSOIDE_GRS80, ELIPSOIDE_SAD69, converterDatum, type DatumGeodesico } from '../espaco/datum';
import { metrosPorPixel } from '../espaco/mercator';

const PASSOS_UTM_M = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000] as const;
const MAX_LINHAS_POR_EIXO = 80;
const AMOSTRAS_CURVA = 6;

function escolherPassoUtm(mpp: number, passoForcado?: number | null): number {
  if (typeof passoForcado === 'number' && Number.isFinite(passoForcado) && passoForcado > 0) {
    let p = passoForcado;
    while (mpp > 0 && p / mpp < 35) p *= 2;
    return p;
  }
  const alvoM = mpp * 100;
  for (const p of PASSOS_UTM_M) {
    if (p >= alvoM) return p;
  }
  return PASSOS_UTM_M[PASSOS_UTM_M.length - 1];
}

interface EstadoGrade {
  layerDef: CanvasLayerDef;
  context: CanvasRenderContext;
  updateGrid: () => void;
}

/**
 * Renderizador de grade UTM real (SIRGAS 2000 / GRS80).
 * Respeita `context.fusoUtm` (ou `zonaProjecao` / fuso natural do centro) e `context.gradeUtmPassoM`.
 * Amostra polilinhas via `utmParaLatLon` para acompanhar a convergência meridiana em qualquer zoom >= 6.
 */
export class GridLayerRenderer implements ILayerRenderer {
  private estados = new WeakMap<L.LayerGroup, EstadoGrade>();

  public render(layerDef: CanvasLayerDef, map: L.Map, context: CanvasRenderContext): L.LayerGroup {
    const group = L.layerGroup();
    const paneName = `pane-${layerDef.id}`;

    const estado: EstadoGrade = {
      layerDef,
      context,
      updateGrid: () => {
        group.clearLayers();
        const def = estado.layerDef;
        const ctx = estado.context;
        if (!def.visivel) return;

        const zoom = map.getZoom();
        if (!Number.isFinite(zoom) || zoom < 6) return;

        const bounds = map.getBounds();
        const center = map.getCenter();
        if (!bounds || !center || Math.abs(center.lat) > 83) return;

        const datum: DatumGeodesico = ctx.datum ?? 'SIRGAS2000';
        const alt = Number.isFinite(ctx.altitudeReferenciaM) ? ctx.altitudeReferenciaM! : 0;
        const sad = datum === 'SAD69' || datum === 'SAD69-classico';
        const elipsoide = sad ? ELIPSOIDE_SAD69 : ELIPSOIDE_GRS80;

        const [cLat, cLon] = sad
          ? converterDatum(center.lat, center.lng, 'SIRGAS2000', datum, alt)
          : [center.lat, center.lng];
        if (!Number.isFinite(cLat) || !Number.isFinite(cLon)) return;

        const fuso = ctx.fusoUtm === 'auto' || ctx.fusoUtm === undefined
          ? fusoUtmNatural(cLon)
          : ctx.fusoUtm;
        if (!Number.isInteger(fuso) || fuso < 1 || fuso > 60) return;

        const hemisferio: 'N' | 'S' = cLat < 0 ? 'S' : 'N';
        const cantos = [
          bounds.getSouthWest(),
          bounds.getSouthEast(),
          bounds.getNorthWest(),
          bounds.getNorthEast()
        ];

        let minE = Infinity, maxE = -Infinity, minN = Infinity, maxN = -Infinity;
        for (const c of cantos) {
          const [la, lo] = sad ? converterDatum(c.lat, c.lng, 'SIRGAS2000', datum, alt) : [c.lat, c.lng];
          const u = latLonParaUtmExato(la, lo, fuso, elipsoide);
          if (!u) continue;
          const n = hemisferio === 'S' && u.hemisferio === 'N'
            ? u.norte + 10_000_000
            : hemisferio === 'N' && u.hemisferio === 'S'
              ? u.norte - 10_000_000
              : u.norte;
          if (u.este < minE) minE = u.este;
          if (u.este > maxE) maxE = u.este;
          if (n < minN) minN = n;
          if (n > maxN) maxN = n;
        }
        if (!Number.isFinite(minE) || !Number.isFinite(minN)) return;

        const mpp = metrosPorPixel(center.lat, zoom);
        let passo = escolherPassoUtm(mpp, ctx.gradeUtmPassoM);
        while ((maxE - minE) / passo > MAX_LINHAS_POR_EIXO || (maxN - minN) / passo > MAX_LINHAS_POR_EIXO) {
          passo *= 2;
        }

        const estilo = {
          color: def.estilo.corPrimaria || 'rgba(0, 245, 160, 0.18)',
          weight: def.estilo.espessuraLinha || 0.6,
          interactive: false,
          pane: paneName
        };

        const startE = Math.ceil(minE / passo) * passo;
        for (let e = startE; e <= maxE; e += passo) {
          const pts: [number, number][] = [];
          for (let i = 0; i <= AMOSTRAS_CURVA; i++) {
            const n = minN + ((maxN - minN) * i) / AMOSTRAS_CURVA;
            const ll = utmParaLatLon(e, n, fuso, hemisferio, elipsoide);
            if (ll) {
              const pt = sad ? converterDatum(ll[0], ll[1], datum, 'SIRGAS2000', alt) : ll;
              if (Number.isFinite(pt[0]) && Number.isFinite(pt[1])) pts.push(pt);
            }
          }
          if (pts.length >= 2) L.polyline(pts, estilo).addTo(group);
        }

        const startN = Math.ceil(minN / passo) * passo;
        for (let n = startN; n <= maxN; n += passo) {
          const pts: [number, number][] = [];
          for (let i = 0; i <= AMOSTRAS_CURVA; i++) {
            const e = minE + ((maxE - minE) * i) / AMOSTRAS_CURVA;
            const ll = utmParaLatLon(e, n, fuso, hemisferio, elipsoide);
            if (ll) {
              const pt = sad ? converterDatum(ll[0], ll[1], datum, 'SIRGAS2000', alt) : ll;
              if (Number.isFinite(pt[0]) && Number.isFinite(pt[1])) pts.push(pt);
            }
          }
          if (pts.length >= 2) L.polyline(pts, estilo).addTo(group);
        }
      }
    };

    this.estados.set(group, estado);
    estado.updateGrid();
    map.on('zoomend moveend', estado.updateGrid);

    return group;
  }

  public update(layerDef: CanvasLayerDef, layerInstance: L.LayerGroup, _changes?: unknown, context?: CanvasRenderContext): void {
    const estado = this.estados.get(layerInstance);
    if (!estado) {
      if (!layerDef.visivel) layerInstance.clearLayers();
      return;
    }
    estado.layerDef = layerDef;
    if (context) estado.context = context;
    if (!layerDef.visivel) layerInstance.clearLayers();
    else estado.updateGrid();
  }

  public destroy(layerInstance: L.LayerGroup, map: L.Map): void {
    const estado = this.estados.get(layerInstance);
    if (estado) {
      map.off('zoomend moveend', estado.updateGrid);
      this.estados.delete(layerInstance);
    }
    layerInstance.clearLayers();
    if (map.hasLayer(layerInstance)) {
      map.removeLayer(layerInstance);
    }
  }
}
