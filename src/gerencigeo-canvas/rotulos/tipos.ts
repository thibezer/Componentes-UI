/*
 * Contratos do motor de rótulos (L2, puro: sem DOM, sem Leaflet). Entra a geometria em pixels de mundo já projetada
 * (a mesma que o motor das formas entrega) e sai cada rótulo com posição, ângulo e tamanho no canvas.
 */

/** Onde o rótulo de um PONTO fica em relação a ele (`auto`: tenta direita, esquerda, acima, abaixo e as diagonais). */
export type PosicaoRotulo = 'auto' | 'centro' | 'acima' | 'abaixo' | 'esquerda' | 'direita';

export interface EstiloRotulo {
  /** Tamanho da fonte em px. */
  tamanhoPx: number;
  /** Família (lista CSS) e peso da fonte, as duas partes do `ctx.font` que não são o tamanho. */
  familia: string;
  peso: string;
  cor: string;
  /** Contorno claro/escuro em volta das letras (o "buffer" do QGIS). Largura 0 desliga. */
  corHalo: string;
  larguraHaloPx: number;
  posicao: PosicaoRotulo;
  /** Maior vence a disputa por espaço; empate: ordem de entrada. */
  prioridade: number;
  /** Zoom mínimo para o rótulo aparecer. */
  zoomMin: number;
  /** Linhas: acompanhar o ângulo do traço (padrão). Falso: sempre horizontal. */
  alinharALinha: boolean;
}

export type TipoRotulo = 'ponto' | 'linha' | 'area';

export interface EntradaRotulo {
  id: string;
  texto: string;
  tipo: TipoRotulo;
  /**
   * Pixels de MUNDO no zoom da vista. Ponto: `[[x, y]]`. Linha: uma parte por trecho `[x0, y0, x1, y1...]`. Área: um
   * array por anel (o primeiro é o externo, os demais são furos). Círculo: `[[x, y]]` + `raioPx`.
   */
  partes: Float64Array[];
  /** Círculo: raio em px. Ponto: meia-largura do símbolo (obstáculo e afastamento do rótulo). */
  raioPx: number;
  estilo: EstiloRotulo;
}

export interface RotuloPosicionado {
  entrada: EntradaRotulo;
  /** Centro do texto em px do canvas (já descontada a origem). */
  x: number;
  y: number;
  /** Radianos, sempre em (-π/2, π/2]: o texto nunca fica de cabeça para baixo. */
  angulo: number;
  largura: number;
  altura: number;
}

export interface ConfigLayout {
  /** Pixels de mundo do canto superior esquerdo do canvas. */
  origemX: number;
  origemY: number;
  larguraPx: number;
  alturaPx: number;
  zoom: number;
  /** Largura do texto em px (injetada: o motor é puro). */
  medir: (texto: string, estilo: EstiloRotulo) => number;
  /** Teto de rótulos tentados por quadro (padrão 3000). */
  limite?: number;
}
