/*
 * Catálogo único de tolerâncias e épsilons (camada L1, só constantes, zero imports).
 *
 * Aditivo (Lote 2 do protocolo Kit ↔ App): os módulos continuam com as constantes locais de hoje, com os mesmos
 * valores. Este arquivo documenta e centraliza os valores; `tolerancias.test.ts` falha se algum módulo divergir
 * do catálogo. A adoção pelos módulos virá em lote próprio, sem mudar nenhum valor.
 */

/** Tolerâncias em pixels de tela (distância de captura/seleção). */
export const TOLERANCIA_PX = {
  /** Captura (snap) de vértice/aresta ao desenhar/editar. */
  snap: 10,
  /** Clique em feição no renderizador Canvas. */
  cliqueFeicao: 8,
  /** Hit-test de linha. */
  linha: 6,
  /** Hit-test de ponto. */
  ponto: 4,
  /** Amostragem de curva. */
  amostra: 6,
  /** Molde de arraste do editor de vértices. */
  molde: 7,
  /** Simplificação de linhas/polígonos. */
  simplificacao: 1.2,
  /** Simplificação no motor de formas. */
  motorFormas: 1.2,
  /** Guias inteligentes da prancha. */
  guiaPrancha: 4,
  /** Transbordo da caixa no editor da prancha. */
  transbordoPrancha: 0.5,
} as const;

/** Épsilons numéricos (comparação de ponto flutuante, não de tela). */
export const EPSILON = {
  /** Geometria de corredores, offset de curva e eixos. */
  geometria: 1e-9,
  /** Alinhamento de alças de curva Bézier. */
  alinhamentoCurva: 1e-6,
  /** Determinante de matriz afim (singular abaixo disto). */
  determinante: 1e-12,
} as const;
