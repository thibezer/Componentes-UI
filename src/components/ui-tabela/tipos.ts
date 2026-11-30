/**
 * Tipos e interfaces de configuração para a Tabela Técnica de Alta Densidade (<ui-tabela>).
 */

export type DensidadeTabela = 'compacta' | 'normal' | 'relaxada';

export type ModoSelecaoTabela = 'unica' | 'multipla';

export type ModoTabela = 'app' | 'documento';

export interface TabelaEntradaDeclarativa<T = Record<string, any>> {
  colunas?: TabelaColuna<T>[];
  dados?: T[];
  rodape?: Record<string, any>[];
}

export interface TabelaColuna<T = any> {
  id: string;
  rotulo: string;
  largura?: string | number;
  larguraMinima?: string | number;
  larguraMaxima?: string | number;
  alinhamento?: 'esquerda' | 'centro' | 'direita' | 'left' | 'center' | 'right';
  /** Fixa a coluna na borda esquerda ou direita durante a rolagem horizontal (`position: sticky`). */
  fixa?: 'esquerda' | 'direita';
  /** Quando `true`, a coluna não é renderizada no cabeçalho/corpo nem considerada no filtro padrão. */
  oculta?: boolean;
  ordenavel?: boolean;
  /** Permite redimensionar a coluna pela alça e menu de contexto (padrão: `true`). */
  redimensionavel?: boolean;
  /** Classes CSS extras aplicadas no `<th>` e nas `<td>` desta coluna. */
  classe?: string;
  /**
   * Permite quebra de linha no texto da célula (`white-space: normal`).
   * No modo `documento` e na impressão, a quebra é ativada por padrão; defina `false` para mantê-la em linha única.
   */
  quebrarLinha?: boolean;
  tooltip?: string;
  /** Tipo do dado, usado só na ordenação local: `data` aceita Date, ISO e dd/mm/aaaa. Padrão: inferido pelo valor. */
  tipo?: 'texto' | 'numero' | 'data' | 'booleano';
  /** Comparador próprio para a ordenação local (sentido crescente; a direção é aplicada pela tabela). */
  comparador?: (a: any, b: any, itemA: T, itemB: T) => number;
  /** Texto pesquisável da célula (o filtro padrão olha o valor bruto); útil quando `render` formata o valor. */
  textoFiltro?: (valor: any, item: T) => string;
  /**
   * Conteúdo da célula: `HTMLElement` (botão, checkbox, campo...) ou texto (nunca HTML).
   * `index` é a posição **exibida** (muda ao ordenar e filtrar); `indiceDados` é a posição do item em `dados`
   * (estável). Para editar ou remover, prefira `item` ou `indiceDados` a `index`.
   * Na rolagem com virtualização, linhas que continuam visíveis não são renderizadas de novo.
   */
  render?: (valor: any, item: T, index: number, indiceDados: number) => HTMLElement | string;
}

export interface UISortDetail {
  idColuna: string | null;
  direcao: 'asc' | 'desc' | 'original';
}

export interface UIColumnResizeDetail {
  idColuna: string;
  largura: string;
}

export interface UIRowScrollOptions {
  comportamento?: 'smooth' | 'auto';
  selecionar?: boolean;
  /** Trata o valor apenas como índice da linha exibida, nunca como ID (evita ambiguidade com IDs numéricos). */
  porIndice?: boolean;
}

export interface UISelecaoRemovidaDetail {
  /** Item que estava selecionado e deixou de existir nos dados. */
  item: Record<string, any>;
}

export interface UISelecaoAlteradaDetail<T = Record<string, any>> {
  itens: T[];
  indices: number[];
  modo: ModoSelecaoTabela;
}

export interface UIFetchErroDetail {
  url: string;
  erro: string;
  /** Código HTTP quando a falha veio de uma resposta; undefined em falha de rede/JSON/render. */
  status?: number;
  origem: 'rede' | 'http' | 'json' | 'render';
}

/** Substitui o `fetch` do modo remoto (autenticação, interceptadores, mocks). */
export type TabelaFetcher = (url: string, init: RequestInit) => Promise<Response>;
