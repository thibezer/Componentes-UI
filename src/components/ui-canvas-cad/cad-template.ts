import { leafletCss } from '../../core/leaflet-style';
import estilos from './ui-canvas-cad.css?inline';

export function obterTemplateCanvasCAD(): string {
  return `
    <style>
      ${leafletCss}
      ${estilos}
    </style>
    <div class="cad-root" id="cad-root" part="base" role="region" aria-label="Mapa CAD">
      <div class="cad-map-container" id="cad-map-container" part="viewport"></div>
      <div class="qgis-layer-panel collapsed" id="qgis-layer-panel" part="camadas">
        <div class="layer-panel-header">
          <div class="layer-panel-title">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
            Camadas
          </div>
          <button class="layer-panel-close" id="btn-close-layers" type="button" title="Fechar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div class="layer-panel-body" id="layers-list-container"></div>
      </div>
      <div class="cad-sr-only" id="cad-status" role="status" aria-live="polite" aria-atomic="true"></div>
      <div class="cad-aviso" id="cad-aviso" part="aviso" aria-hidden="true" hidden></div>
      <div class="cad-quick-toolbar" part="barra-rapida" role="toolbar" aria-label="Controles do mapa">
        <button class="cad-btn-tool" id="btn-toggle-layers" part="botao-camadas" type="button" title="Camadas">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
        </button>
        <button class="cad-btn-tool" id="btn-zoom-extents" part="botao-enquadrar" type="button" title="Enquadrar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="22" y1="12" x2="18" y2="12"/><line x1="6" y1="12" x2="2" y2="12"/><line x1="12" y1="6" x2="12" y2="2"/><line x1="12" y1="22" x2="12" y2="18"/></svg>
        </button>
        <button class="cad-btn-tool" id="btn-toggle-snap" part="botao-snap" type="button" title="Snap (S) — Alt desliga temporariamente" aria-pressed="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3v8a6 6 0 0 0 12 0V3"/><line x1="6" y1="7" x2="10" y2="7"/><line x1="14" y1="7" x2="18" y2="7"/></svg>
        </button>
        <button class="cad-btn-tool" id="btn-clear-selection" part="botao-limpar-selecao" type="button" title="Limpar seleção">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="3 3"/><line x1="9" y1="9" x2="15" y2="15"/><line x1="15" y1="9" x2="9" y2="15"/></svg>
        </button>
      </div>
      <div class="cad-coordenadas-hud" id="cad-coordenadas-hud" part="hud-coordenadas" aria-hidden="true">
        <span class="cad-coord-fuso" id="cad-coord-fuso" part="hud-fuso">—</span>
        <span class="cad-coord-utm" id="cad-coord-utm" part="hud-utm">E: — | N: —</span>
        <span class="cad-coord-geo" id="cad-coord-geo" part="hud-geo">Lat: — Lon: —</span>
        <span class="cad-coord-zoom" id="cad-coord-zoom" part="hud-zoom">Zoom: —</span>
      </div>
    </div>
  `;
}
