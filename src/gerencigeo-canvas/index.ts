/* ====================================================
   Canvas CAD - Módulo Cartográfico Avançado
   ==================================================== */

export * from './types';
export * from './utils';
export * from './mapa_config';
export * from './mapa_pontos_shapes';
export * from './layer_renderer_factory';
export * from './renderers/tile_renderer';
export * from './renderers/wms_renderer';
export * from './sigef_dados';
export { consultarSigefParcelas, pontoDoClique } from './sigef_consultor';
export * from './renderers/vector_lines_renderer';
export * from './renderers/vector_points_renderer';
export * from './renderers/vector_polygons_renderer';
export * from './renderers/grid_renderer';
export * from './renderers/feicoes_renderer';
export * from './renderers/feicoes_canvas_renderer';
export * from './renderers/feicoes_despachante';
export * from './renderers/renderizador_feicoes_tipos';
export * from './renderers/renderizador_formas';
export * from './renderers/canvas_formas_leaflet';
export * from './feature_lod';
export * from './rotulos';
export * from './motor';
export * from './feature_metricas';
export * from './layer_hit_test';
export * from './feature_caixa';
export * from './feature_selecao';
export * from './feature_popup';
export * from './feature_indice';
export * from './feature_simplificacao';
export * from './feature_cluster';
export * from './feature_edicao_ops';
export * from './feature_snap';
export * from './feature_editor_vertices';
export * from './feature_algoritmos';
export * from './feature_offset';
export * from './feature_offset_plano';
export * from './feature_offset_elipsoide';
export * from './feature_offset_curva';
export * from './feature_desenho';
export * from './feature_entrada_valores';
export * from './feature_desenho_controle';
export * from './feature_offset_controle';
export * from './feature_amostra';
export * from './feature_versoes';
export * from './feature_cursores';
export * from './feature_hud';
export * from './feature_visuais';
export * from './layer_manager';
export * from './mapa_core';
export * from './mapa_linhas';
export * from './mapa_marcadores';
export * from './canvas_interacao';
export type { EstadoCaixaSelecao } from './canvas_selecao_box';
export * from './mapa_controller';
export * from './feature_types';
export * from './feature_adapters';
export * from './dxf';
export * from './feature_concordancia';
export * from './feature_matriz';
export type { HachuraFeicao } from './motor/hachura';
export * from './feature_transformacoes';
export * from './feature_trava';
export * from './feature_comando';
export * from './cotas';
export {
  ELIPSOIDE_GRS80, ELIPSOIDE_SAD69, RAIO_MEDIO_GRS80, METROS_POR_GRAU_ESFERICO,
  geodesicoParaEcef, ecefParaGeodesico, sad69ParaSirgas, sirgasParaSad69, converterDatum,
  type Elipsoide, type OpcoesDatum, type RealizacaoSad69, type DatumGeodesico
} from './espaco/datum';
export {
  CALIBRACAO_ESPACIAL_PADRAO, sanearCalibracaoEspacial, ehDatumGeodesico, ehConvencaoAngulo, ehFormatoCoordenadaHud,
  anguloParaMatematico, matematicoParaAngulo,
  type CalibracaoEspacial, type ConvencaoAngulo, type FormatoCoordenadaHud
} from './espaco/calibracao';
export {
  LATITUDE_MAX_MERCATOR, TAMANHO_TILE_MERCATOR, CIRCUNFERENCIA_EQUADOR_M,
  escalaDoZoom, projetarMercator, projetarEm, latLonDoMundo, metrosPorPixel, tileDoPonto,
  type PontoMundo, type TileXYZ
} from './espaco/mercator';
export { FUSO_UTM_MIN, FUSO_UTM_MAX, lerFusoUtm, latLonValido, lerNumeroCoordenada } from './espaco/coordenadas';
export { ESPACO_GEOGRAFICO, ESPACO_PLANO, MM_POR_UNIDADE, deMm, paraMm, ehUnidadePrancha, type Espaco, type PlanoLocal, type TipoEspaco, type UnidadePrancha } from './espaco';
