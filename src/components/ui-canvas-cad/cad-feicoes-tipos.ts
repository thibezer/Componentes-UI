/**
 * Contratos públicos do gerenciador de feições do <ui-canvas-cad>.
 * Responsabilidade única: tipos de entrada/saída (opções, lotes, resultados) sem lógica.
 */
import type { LayerStyleDef } from '../../gerencigeo-canvas/types';
import type { Feicao } from '../../gerencigeo-canvas/feature_types';
import type { MotivoRecusaEdicao } from '../../gerencigeo-canvas/feature_edicao_ops';
import type { OpcaoHud } from '../../gerencigeo-canvas/feature_hud';
import type { OpcaoVisual } from '../../gerencigeo-canvas/feature_visuais';
import type { InfoAlcaEditor } from '../../gerencigeo-canvas/feature_editor_vertices';
import type { InfoRotuloOffset } from '../../gerencigeo-canvas/feature_offset_controle';
import type { DetalheEscala } from '../../gerencigeo-canvas/alca_escala';
import type { UsuarioRemoto } from '../../gerencigeo-canvas/feature_cursores';
import type { EditorVertices } from '../../gerencigeo-canvas/feature_editor_vertices';
import type { ControleDesenho } from '../../gerencigeo-canvas/feature_desenho_controle';
import type { ControleOffset } from '../../gerencigeo-canvas/feature_offset_controle';

export const TIPO_CAMADA_FEICOES = 'feicoes';

export interface OpcoesCamadaFeicoes {
  nome?: string;
  zIndex?: number;
  opacidade?: number;
  interativo?: boolean;
  estilo?: Partial<LayerStyleDef>;
}

/** Opções de `aplicarLote` / `atualizarFeicao`. */
export interface OpcoesLote extends OpcoesCamadaFeicoes {
  /**
   * Em atualizações, `propriedades` informadas SUBSTITUEM as atuais (o padrão é mesclar, e chaves apagadas
   * pelo consumidor ficam para trás). Sem `propriedades` no item, nada muda.
   */
  substituirPropriedades?: boolean;
}

/** Itens de atualização: `id` aponta a feição; o resto é mesclado como em `atualizarFeicao`. */
export type AtualizacaoFeicao = Record<string, any> & { id: string };

export interface LoteFeicoes {
  adicionar?: unknown[];
  atualizar?: AtualizacaoFeicao[];
  remover?: string[];
}

export interface ResultadoLote {
  adicionadas: number;
  atualizadas: number;
  removidas: number;
  /** Ids (ou posições, quando não há id) recusados: geometria inválida, feição inexistente numa atualização, camada que não é de feições. */
  recusadas: string[];
}

export interface ResultadoFeicoes {
  /** Quantas feições entraram na camada. */
  aceitas: number;
  /** Ids (ou posições, quando não há id) das feições recusadas por geometria inválida. */
  recusadas: string[];
}

/** Opções do popup da feição. */
export interface OpcoesPopup {
  /** A ação "copiar" grava as coordenadas na área de transferência (padrão `true`); `cad-feicao-acao` sai de qualquer jeito. */
  copiarParaAreaDeTransferencia?: boolean;
}

/** Barra de cada ferramenta do canvas: `'padrao'` (a do kit), `'nenhum'` ou função que devolve a UI própria. */
export interface HudsCad {
  edicao?: OpcaoHud<EditorVertices>;
  desenho?: OpcaoHud<ControleDesenho>;
  offset?: OpcaoHud<ControleOffset>;
}

/**
 * Desenho dos elementos visuais do canvas. Cada um: `'padrao'` (o do kit), `'nenhum'` (o app desenha o seu, lendo estado e
 * eventos) ou uma função que devolve o elemento do app (`null` = o padrão daquele item).
 */
export interface VisuaisCad {
  /** Alças da edição de vértices (nós, pontos médios, alças de curva). */
  alcasEdicao?: OpcaoVisual<InfoAlcaEditor>;
  /** Rótulo de distância que acompanha o cursor no offset. */
  rotuloOffset?: OpcaoVisual<InfoRotuloOffset>;
  /** Alça de escala (`estilo.alcaEscala`) das feições selecionadas. */
  alcaEscala?: OpcaoVisual<DetalheEscala>;
  /** Cursores de outros operadores. */
  cursoresRemotos?: OpcaoVisual<UsuarioRemoto>;
  /** Caixa de seleção por arraste (só `'padrao'` ou `'nenhum'`; o estado sai em `cad-caixa-selecao`). */
  caixaSelecao?: 'padrao' | 'nenhum';
}

export interface ResultadoFerramenta {
  ok: boolean;
  motivo?: 'ferramenta-invalida' | 'sem-mapa' | 'sem-camada' | 'camada-invalida' | 'camada-bloqueada'
    | 'sem-selecao' | 'feicao-bloqueada' | 'bloco' | 'inexistente' | 'ocupado';
}

/** Por que uma feição não se move (`cad-movimento-recusado`, `ResultadoMoverFeicoes`). */
export type MotivoRecusaMovimento = 'camada-bloqueada' | 'feicao-bloqueada' | 'bloco' | 'inexistente';

export interface RecusaMovimento {
  camadaId: string;
  id: string;
  motivo: MotivoRecusaMovimento;
}

/** Contagem do que mudou de lugar: feições comuns (`moverFeicoes`); o patch `inverso` desfaz tudo de uma vez (`desfazerBloco`). */
export type ResultadoMoverFeicoes =
  | {
    ok: true;
    movidas: Array<{ camadaId: string; id: string }>;
    recusadas: RecusaMovimento[];
    lesteM: number;
    norteM: number;
    inverso: { camadas: Record<string, { adicionar: Feicao[]; remover: string[] }> };
  }
  | { ok: false; motivo: MotivoRecusaMovimento | 'sem-feicoes' | 'deslocamento-invalido' | 'sem-deslocamento' | 'geometria-invalida'; recusadas: RecusaMovimento[] };

export interface ResultadoEdicao {
  ok: boolean;
  motivo?: MotivoRecusaEdicao | 'inexistente' | 'sem-mapa' | 'sem-selecao';
}
