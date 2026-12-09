/* ====================================================
   UI Camadas - Tipos e Interfaces
   Painel de Camadas Hierárquico para GIS e CAD
   ==================================================== */

export type TipoGeometriaFeicao = 'Point' | 'LineString' | 'Polygon' | 'MultiPoint' | 'MultiLineString' | 'MultiPolygon' | string;

export type StatusGeometriaFeicao = 'oficial' | 'previa' | 'rascunho' | string;

export interface FeicaoEstilo {
  cor?: string;
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  opacity?: number;
  fillOpacity?: number;
  dashArray?: string;
  [key: string]: unknown;
}

export type CoordenadasGeoJSON =
  | [number, number]
  | [number, number][]
  | [number, number][][]
  | [number, number][][][]
  | number[]
  | number[][]
  | number[][][]
  | number[][][][]
  | unknown;

export interface FeicaoItem {
  id: string;
  name: string;
  layerId: string;
  type?: TipoGeometriaFeicao;
  geometryType?: string;
  visible?: boolean;
  locked?: boolean;
  color?: string;
  style?: FeicaoEstilo;
  category?: string;
  status?: StatusGeometriaFeicao;
  coordinates?: CoordenadasGeoJSON;
  properties?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface CamadaItem {
  id: string;
  name: string;
  color?: string;
  visible?: boolean;
  locked?: boolean;
  opacity?: number;
  strokeWidth?: number;
  dashArray?: string;
  order?: number;
  count?: number;
  description?: string;
  parentId?: string | null;
  children?: CamadaItem[];
  isGroup?: boolean;
  [key: string]: unknown;
}

export interface MapaBaseItem {
  id: string;
  nome: string;
  descricao?: string;
  thumbnailUrl?: string;
  icone?: string;
}

/** @deprecated Tipo mantido apenas para compatibilidade de contrato com `UICamadasOpcoes.abaAtiva`. */
export type AbaPainelCamadas = 'camadas' | 'inspecao' | 'equipe';

export interface UICamadasOpcoes {
  camadas?: CamadaItem[];
  feicoes?: FeicaoItem[];
  mapasBase?: MapaBaseItem[];
  mapaBaseAtivo?: string;
  camadaAtivaId?: string;
  /** @deprecated Sem efeito visual na versão atual do painel. */
  abaAtiva?: AbaPainelCamadas;
  colapsavel?: boolean;
  colapsado?: boolean;
  flutuante?: boolean;
  mostrarMapasBase?: boolean;
  mostrarRodape?: boolean;
  mostrarBusca?: boolean;
  densidade?: 'compacto' | 'normal';
}

export interface DetalheEventoCamada {
  camadaId: string;
  camada?: CamadaItem;
}

export interface DetalheEventoVisibilidadeCamada {
  camadaId: string;
  visivel: boolean;
}

export interface DetalheEventoBloqueioCamada {
  camadaId: string;
  bloqueado: boolean;
}

export interface DetalheEventoOpacidadeCamada {
  camadaId: string;
  opacidade: number;
}

export interface DetalheEventoCorCamada {
  camadaId: string;
  cor: string;
}

export interface DetalheEventoTracadoCamada {
  camadaId: string;
  strokeWidth: number;
  dashArray: string;
}

export interface DetalheEventoSelecaoCamadas {
  camadasIds: string[];
  camadas: CamadaItem[];
}

export interface DetalheEventoRenomearCamada {
  camadaId: string;
  novoNome: string;
}

export interface DetalheEventoMoverHierarquiaCamada {
  camadaId: string;
  novoParentId: string | null;
  parentAnteriorId?: string | null;
  camada?: CamadaItem;
}

export interface DetalheEventoFeicao {
  feicaoId: string;
  feicao?: FeicaoItem;
}

export interface DetalheEventoVisibilidadeFeicao {
  feicaoId: string;
  visivel: boolean;
}

export interface DetalheEventoBloqueioFeicao {
  feicaoId: string;
  bloqueado: boolean;
}

export interface DetalheEventoRenomearFeicao {
  feicaoId: string;
  novoNome: string;
}

export interface DetalheEventoMoverFeicao {
  feicaoId: string;
  camadaOrigemId: string;
  camadaDestinoId: string;
  feicao: FeicaoItem;
}

/**
 * O que uma mutação de feição (`adicionarFeicao`, `atualizarFeicao`, `removerFeicao`, `definirFeicoes`) alterou.
 * Permite ao painel atualizar só as linhas afetadas em vez de redesenhar a árvore inteira.
 */
export interface MudancaFeicoes {
  /** Camadas cujas feições mudaram (`''` = feição sem camada), ou `'todas'` (troca da lista inteira). */
  camadas: ReadonlySet<string> | 'todas';
  /** Ids de feições cuja linha precisa ser refeita (as demais linhas da camada continuam como estão). */
  idsAlterados: ReadonlySet<string>;
  /** A seleção mudou nesta mutação (o rodapé precisa ser atualizado mesmo sem seleção restante). */
  selecaoAfetada: boolean;
}

/** Por que o painel desistiu da atualização incremental e redesenhou tudo. */
export type MotivoRenderCompleto =
  | 'arvore-nao-renderizada'
  | 'busca-ativa'
  | 'edicao-inline'
  | 'camada-orfa'
  | 'camada-fora-do-dom'
  | 'drawer-aberto'
  | 'ids-duplicados';

/** Situação de uma camada afetada por uma mutação de feição. */
export interface SituacaoCamadaAfetada {
  /** A camada existe em `host.camadas`. */
  existeNoModelo: boolean;
  /** O grupo da camada está desenhado na árvore. */
  renderizadaNoDom: boolean;
  /** O drawer de configurações dessa camada está aberto (ele mostra a contagem de feições). */
  drawerAberto: boolean;
}

export interface EntradaDecisaoIncremental {
  arvoreRenderizada: boolean;
  buscaAtiva: boolean;
  editandoCamada: boolean;
  editandoFeicao: boolean;
  idsDuplicados: boolean;
  camadasAfetadas: readonly SituacaoCamadaAfetada[];
}

export type DecisaoAtualizacao = { incremental: true } | { incremental: false; motivo: MotivoRenderCompleto };

export interface DetalheEventoAcaoMassa {
  feicoesIds: string[];
  feicoes: FeicaoItem[];
  acao: 'visibilidade' | 'bloqueio' | 'cor' | 'mover' | 'excluir' | 'limpar';
  valor?: unknown;
}

/** `ui-bloco-expandido`: a linha de um bloco paramétrico foi expandida ou recolhida. */
export interface DetalheEventoBlocoExpandido {
  grupoId: string;
  mestreId: string | null;
  expandido: boolean;
}

/** `ui-bloco-visibilidade`: o olho da linha do bloco vale para o grupo todo (mestre + membros, de qualquer camada). */
export interface DetalheEventoVisibilidadeBloco {
  grupoId: string;
  mestreId: string;
  /** Mestre primeiro. */
  feicoesIds: string[];
  visivel: boolean;
}

/** `ui-bloco-bloqueio`: bloquear o mestre bloqueia os membros (o app repassa ao canvas pelo mestre). */
export interface DetalheEventoBloqueioBloco {
  grupoId: string;
  mestreId: string;
  feicoesIds: string[];
  bloqueado: boolean;
}
