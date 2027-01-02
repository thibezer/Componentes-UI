import type { JuncaoTraco, TerminacaoTraco, TipoLinha } from './motor/tipos-linha';

export type ScaleMode = 'screen' | 'world';

export type CanvasLayerCategory = 'base' | 'wms' | 'levantamento' | 'referencia' | 'anotacoes' | 'custom';

export type CanvasLayerType = 'tile' | 'wms' | 'vetorial-linhas' | 'vetorial-pontos' | 'vetorial-poligonos' | 'grid' | string;

export interface LayerStyleDef {
  /** Hachura padrão das áreas da camada. */
  hachura?: import('./motor/hachura').HachuraFeicao | null;
  corPrimaria?: string;
  corSecundaria?: string;
  espessuraLinha?: number;
  tamanhoMarcador?: number;
  estiloMarcador?: 'circle' | 'square' | 'cross' | 'circle-dot' | 'triangle' | 'diamond' | string;
  dashArray?: string;
  /** Tracejado padrão da camada em metros do mundo ("3 2"); ver `EstiloFeicao.dashMetros`. Vence o `dashArray` da camada. */
  dashMetros?: string;
  /** Tipo de linha padrão das feições da camada (estilo CAD); a feição pode trocar o seu. */
  tipoLinha?: TipoLinha;
  /** Escala do tipo de linha padrão da camada (LTSCALE). */
  escalaTipoLinha?: number;
  /** Opacidade padrão do traço das feições da camada, de 0 a 1. */
  opacidadeLinha?: number;
  /** Pontas padrão do traço das feições da camada. */
  terminacaoLinha?: TerminacaoTraco;
  /** Cantos padrão do traço das feições da camada. */
  juncaoLinha?: JuncaoTraco;
  scaleMode?: ScaleMode;
  /** Dimensão métrica no terreno em metros quando scaleMode === 'world' */
  dimensaoMetros?: number;
}

export interface PopupAcaoCAD {
  id: string;
  rotulo: string;
  variante?: 'primary' | 'secondary' | 'destrutivo';
}

export interface DestacarElementoOpcoes {
  pan?: boolean;
  zoom?: number;
  duracaoMs?: number;
  cor?: string;
}

export interface CanvasLayerDef {
  id: string;
  nome: string;
  categoria: CanvasLayerCategory;
  tipo: CanvasLayerType;
  visivel: boolean;
  opacidade: number;
  zIndex: number;
  interativo: boolean;
  bloqueada?: boolean;
  minZoom?: number;
  maxZoom?: number;
  estilo: LayerStyleDef;
  acoes?: PopupAcaoCAD[];
  /** Dados ou URL associados à camada */
  dados?: any;
}

export interface CanvasLayerState {
  id: string;
  visivel: boolean;
  opacidade: number;
  zIndex: number;
  bloqueada?: boolean;
  estilo?: Partial<LayerStyleDef>;
}

export interface CanvasGraphicScale {
  markerScaleMultiplier: number;
  lineScaleMultiplier: number;
  scaleModeGlobal?: ScaleMode;
}

/** Entidade pontual geométrica primitiva (agnóstica a domínio) */
export interface PontoCAD {
  id: string | number;
  lat: number;
  lon: number;
  estilo?: string;
  grupoId?: string | number;
  grupoKey?: string | number;
  ordem?: number;
  indice?: number;
  metadados?: Record<string, any>;
  acoes?: PopupAcaoCAD[];
  [key: string]: any;
}

/** Entidade de conexão linear entre nós primitivos (agnóstica a domínio) */
export interface ConexaoCAD {
  origemId: string | number;
  destinoId: string | number;
  tipoLinha?: 'continua' | 'tracejada';
  estilo?: Record<string, any>;
  acoes?: PopupAcaoCAD[];
  [key: string]: any;
}

/** Entidade de área/polígono geométrica (agnóstica a domínio) */
export interface PoligonoCAD {
  id: string | number;
  coordenadas?: number[][] | [number, number][];
  wkt?: string;
  estilo?: Record<string, any>;
  acoes?: PopupAcaoCAD[];
  [key: string]: any;
}

/** Parte genérica de um ponto (agnóstica a domínio): identidade, posição e ações de popup. */
export interface PontoBase {
  id: number | string;
  lat?: number;
  lon?: number;
  acoes?: PopupAcaoCAD[];
}

/** Campos de domínio do GerenciGeo/SIGEF (levantamento, vértice, matrícula, confrontante). */
export interface PontoSigef {
  tipo_ponto?: string;
  tipo?: string;
  nome_vertice?: string;
  ignorar_poligono?: number;
  ordem_caminhamento?: number;
  confrontante_id?: number;
  nome_confrontante?: string;
  nome_propriedade?: string;
  matricula_id?: number;
  planilha_origem?: string;
  este?: number;
  norte?: number;
  altitude?: number;
}

/** Forma exportada inalterada: `PontoBase` + `PontoSigef` (ver `src/core/ponto-forma-legada.test.ts`). */
export interface Ponto extends PontoBase, PontoSigef {}

export interface Segmento {
  id?: number | string;
  matricula_id?: number | string;
  ponto_inicio_id: number;
  ponto_fim_id: number;
  confrontante_id?: number | string;
  anuencia_assinada?: number;
  tipo_limite_sigef?: string;
  tipo_limite?: string;
  metodo_posicionamento_sigef?: string;
  metodo_posicionamento?: string;
}

export interface BancoPonto extends Ponto {
  codigo_completo?: string;
  este?: number;
  norte?: number;
  altitude?: number;
  metodo_posicionamento?: string;
  tipo_limite?: string;
  confrontante_descritivo?: string;
  matricula_id?: number;
  planilha_origem?: string;
}

export interface Confrontante {
  id?: number | string;
  nome?: string;
  nome_propriedade?: string;
  poligono_wkt?: string;
  pontos?: Ponto[];
}

export interface MapaConfiguracoes {
  perimetroWeight: number;
  fechamentoWeight: number;
  vizinhoWeight: number;
  bancoWeight: number;
  markerSizeBase: number;
  markerStyleM?: string;
  markerSizeM?: number;
  markerStyleP?: string;
  markerSizeP?: number;
  markerStyleV?: string;
  markerSizeV?: number;
  enableAnimations: boolean;
  preferCanvas: boolean;
  crosshair?: boolean;
  satOpacity?: number;
  /** @deprecated Sem efeito. O snap agora é do `<ui-canvas-cad>` (`definirSnap`, tecla S, botão). */
  magnetSnap?: boolean;
  scaleMode?: ScaleMode;
}

export interface CanvasRenderContext {
  pontos?: Ponto[];
  segmentos?: Segmento[];
  bancoPontos?: BancoPonto[];
  confrontantes?: Confrontante[];
  config: MapaConfiguracoes;
  graphicScale: CanvasGraphicScale;
  apiBaseUrl?: string;
  modoSequencial?: boolean;
  chaveGrupo?: string;
  zonaProjecao?: number;
  onMarkerClick?: (pontoId: string | number, isVizinho?: boolean, elemento?: any, coords?: { lat: number; lon: number }) => void;
  onSegmentoClick?: (segmentoId: string | number, segmento: any, coords?: { lat: number; lon: number }) => void;
  selectedSegmentoId?: string | number | null;
  onLayerAction?: (action: string, detail: any) => void;
  onPopupAcao?: (acaoId: string, elementoId: string | number, elemento: any) => void;
  /** Regra de oficial × prévia das camadas de feições (uma por componente). */
  regraVersoes?: import('./feature_versoes').RegraVersoes;
  /** Qual renderizador desenha as camadas de feições (atributo `renderizador` do componente). Ausente = `leaflet`. */
  renderizador?: () => 'leaflet' | 'canvas';
  /** Perfil de qualidade vigente (atributo `qualidade` do componente). Ausente = `alta` (comportamento de sempre). */
  qualidade?: () => import('./qualidade').PerfilQualidade;
  /** Rótulos das feições visíveis (atributo `sem-rotulos` do componente desliga todos). Ausente = visíveis. */
  rotulosVisiveis?: () => boolean;
  /** Fuso UTM explícito (`1..60`) ou `'auto'` (fuso natural da vista/ponto). Usado pela grade UTM real. */
  fusoUtm?: number | 'auto';
  /** Passo fixo da grade UTM real em metros (`null` = automático conforme zoom). */
  gradeUtmPassoM?: number | null;
  /** Datum geodésico calibrado (usado pela grade UTM real). Ausente = `'SIRGAS2000'`. */
  datum?: import('./espaco/datum').DatumGeodesico;
  /** Altitude elipsoidal média de referência (m) usada em conversões de datum e métricas derivadas. */
  altitudeReferenciaM?: number;
  /** Aceita a coordenada (0, 0) exata também nos renderizadores legados. */
  aceitarOrigem?: boolean;
}
