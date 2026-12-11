/**
 * Zoom em passos finos (como CAD/GIS). O padrão do Leaflet (`zoomSnap: 1`) arredonda cada giro da roda para um nível
 * inteiro, e um nível dobra a escala: o mapa "pula". Com 0,25 de passo, cada giro da roda anda cerca de meio nível (medido no Chrome/Windows) e as teclas +/- andam 0,5.
 * Funções que dependem do zoom (simplificação, clusters, densidade, pré-carga de tiles) aceitam valores fracionários.
 */
/**
 * Zoom máximo padrão do mapa CAD (`L.map` e camadas de tiles).
 * 28 (~0,5 mm/px no Brasil) permite aproximar o suficiente para editar vértices, divisas e detalhes finos.
 */
export const ZOOM_MAXIMO_MAPA = 28;

export const OPCOES_ZOOM_FINO = {
  zoomSnap: 0.25,
  zoomDelta: 0.5,
  wheelPxPerZoomLevel: 90
} as const;
