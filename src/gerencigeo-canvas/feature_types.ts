/*
 * Modelo único de feição do canvas CAD (Fase 0 da migração do MapEngine).
 * Coordenadas internas sempre em [lat, lon], já normalizadas.
 */

import type { HachuraFeicao } from './motor/hachura';
import type { JuncaoTraco, TerminacaoTraco, TipoLinha } from './motor/tipos-linha';

export type TipoFeicao = 'Point' | 'LineString' | 'Polygon' | 'Circle' | 'Text';

export type StatusGeometria = 'oficial' | 'previa';

/**
 * Par de coordenadas de um espaço (ver `espaco/espaco_tipos.ts`): no geográfico (padrão) é `[lat, lon]`; no plano da
 * prancha, `[x, y]` em mm com y para baixo. Os algoritmos que só fazem aritmética de pares servem aos dois.
 */
export type Par = [number, number];

/** [lat, lon]: o par do espaço geográfico (apelido de `Par`). */
export type LatLonPar = Par;

/**
 * Nó de uma curva de Bézier cúbica; `entrada`/`saida` são as alças em coordenadas absolutas (sem alça = canto).
 * Na linha e no polígono, `curva` é a fonte do desenho e `coordenadas`/`aneis` guardam os vértices amostrados
 * sobre ela, que alimentam métricas, snap e seleção. Veja `feature_curvas.ts`.
 */
export interface NoCurva {
  ponto: LatLonPar;
  entrada?: LatLonPar;
  saida?: LatLonPar;
  /**
   * Como as duas alças se comportam quando uma delas é arrastada: `simetrico` (a outra é o espelho),
   * `suave` (a outra fica alinhada, mas mantém o próprio comprimento) ou `livre` (independentes).
   * Ausente = deduzido das alças (`tipoDoNo`). Sem alças o nó é de canto e o modo não vale.
   */
  modo?: ModoNo;
}

export type ModoNo = 'simetrico' | 'suave' | 'livre';

export type GeometriaFeicao =
  | { tipo: 'Point'; coordenada: LatLonPar }
  /**
   * Linha. Multiparte (MultiLineString): `partes` traz todas (2 ou mais) e `coordenadas` repete a primeira, de modo que
   * quem só conhece `coordenadas` continua vendo uma linha válida. Use `partesDaLinha` para ler sempre todas as partes.
   */
  | { tipo: 'LineString'; coordenadas: LatLonPar[]; partes?: LatLonPar[][]; curva?: NoCurva[] }
  /**
   * O primeiro anel é o externo; os demais são furos. Anéis ficam abertos (sem repetir o primeiro vértice).
   * `curva` (só com um anel) descreve o contorno como Bézier fechada; `aneis[0]` guarda os vértices de apoio.
   */
  | { tipo: 'Polygon'; aneis: LatLonPar[][]; curva?: NoCurva[] }
  | { tipo: 'Circle'; centro: LatLonPar; raioMetros: number }
  | { tipo: 'Text'; coordenada: LatLonPar; texto: string };

export type GeometriaLinha = Extract<GeometriaFeicao, { tipo: 'LineString' }>;

/** Todas as partes da linha (uma só quando é simples). */
export function partesDaLinha(g: GeometriaLinha): LatLonPar[][] {
  return g.partes && g.partes.length > 1 ? g.partes : [g.coordenadas];
}

export function ehMultilinha(g: GeometriaFeicao): boolean {
  return g.tipo === 'LineString' && !!g.partes && g.partes.length > 1;
}

/** Monta a linha a partir das partes já válidas: uma parte vira linha simples; duas ou mais, multiparte. */
export function criarLinha(partes: LatLonPar[][]): GeometriaLinha {
  return partes.length > 1
    ? { tipo: 'LineString', coordenadas: partes[0], partes }
    : { tipo: 'LineString', coordenadas: partes[0] };
}

export interface EstiloFeicao {
  /** Hachura de polígono/círculo; `null` desliga a da camada. */
  hachura?: HachuraFeicao | null;
  corPreenchimento?: string;
  opacidadePreenchimento?: number;
  corTraco?: string;
  espessuraTraco?: number;
  /** Tracejado explícito ("6 4"), no formato do SVG/Leaflet. Vence `tipoLinha`. */
  dashArray?: string;
  /**
   * Tracejado em metros do mundo ("3 2" = traço de 3 m, vão de 2 m; vários pares são aceitos). Diferente de `dashArray`
   * (px de tela), o desenho acompanha o zoom como uma sinalização de verdade. Vence `dashArray` e `tipoLinha`.
   * Só o renderizador Canvas aplica; o Leaflet de reserva mostra linha contínua.
   */
  dashMetros?: string;
  /**
   * Espessura do traço em metros do mundo (ex.: 0,15): em px vira `metros / (m por px)` a cada zoom, com mínimo de 0,5 px.
   * Vence `espessuraTraco`; selecionada, ganha +2 px. Só o renderizador Canvas aplica (o Leaflet usa `espessuraTraco`).
   */
  espessuraMetros?: number;
  /**
   * Setas de sentido ao longo da linha (chevrons no sentido do traçado), em px de tela: `true` usa 90 px entre setas e
   * 5 px de tamanho. Úteis para mostrar o sentido de um eixo. Só linhas; só o renderizador Canvas aplica.
   */
  setasSentido?: boolean | { intervaloPx?: number; tamanhoPx?: number };
  /**
   * Tipo de linha estilo CAD (`'tracejada'`, `'traco-ponto'`, `'centro'`...); ver `TIPOS_LINHA`. Os nomes do AutoCAD
   * (`'Dashed'`, `'Hidden'`, `'Center'`...) também são aceitos. Padrão: contínua.
   */
  tipoLinha?: TipoLinha;
  /** Escala do tipo de linha (o LTSCALE do CAD): multiplica traços e vãos. Padrão 1, limitada a [0,05; 100]. */
  escalaTipoLinha?: number;
  /** Deslocamento do início do tracejado, em px (`dashOffset`). */
  deslocamentoTracejado?: number;
  /** Opacidade do traço, de 0 a 1 (padrão 1); independente de `opacidadePreenchimento`. */
  opacidadeTraco?: number;
  /** Pontas do traço: `'arredondada'` (padrão), `'reta'` ou `'quadrada'`. */
  terminacaoTraco?: TerminacaoTraco;
  /** Cantos do traço: `'arredondada'` (padrão), `'chanfrada'` ou `'angular'`. */
  juncaoTraco?: JuncaoTraco;
  /**
   * Alça de escala: com a feição selecionada, aparece um quadradinho na borda (a `raioM` metros do `centro`). Arrastar
   * mostra um círculo de prévia e, ao soltar, o componente dispara `cad-feicao-escalada` `{ camadaId, id, centro, raioM }`;
   * quem refaz a feição no tamanho novo é o consumidor. Limites: `minM`/`maxM` (padrão 0,05 a 5000 m).
   */
  alcaEscala?: { centro: LatLonPar; raioM: number; minM?: number; maxM?: number };
  icone?: string;
  tamanhoIcone?: number;
  /**
   * Ponto sem ícone: teto do diâmetro em metros. De perto vale `tamanhoIcone` (px); de longe, quando esses metros
   * ocupam menos px, o ponto encolhe junto com o desenho (ex.: o tronco no centro de uma copa).
   */
  tamanhoIconeMaxM?: number;
  rotacaoIcone?: number;
  mostrarRotulo?: boolean;
  campoRotulo?: string;
  /**
   * Rótulo estilo CAD/GIS (só o renderizador Canvas): linhas levam o texto ao longo do traço e girado, áreas no ponto mais
   * interior (só se o texto cabe), pontos ao lado do símbolo; rótulos que se sobrepõem são omitidos (vence a maior
   * `prioridadeRotulo`). Tamanho da fonte em px (6 a 72, padrão 12).
   */
  tamanhoRotulo?: number;
  /** Cor do texto do rótulo (padrão escuro). */
  corRotulo?: string;
  /** Cor do contorno em volta das letras (padrão branco) e sua largura em px (0 desliga; padrão 3). */
  corHaloRotulo?: string;
  larguraHaloRotulo?: number;
  /** Ponto: onde o rótulo fica (`'auto'` tenta direita, esquerda, acima, abaixo...; padrão). */
  posicaoRotulo?: 'auto' | 'centro' | 'acima' | 'abaixo' | 'esquerda' | 'direita';
  /** Quem tem número maior escolhe o espaço primeiro quando rótulos disputam o mesmo lugar (padrão 0). */
  prioridadeRotulo?: number;
  /** Zoom mínimo em que o rótulo aparece (padrão 0). */
  zoomMinRotulo?: number;
  /** Linha: o texto acompanha o ângulo do traço (padrão `true`); `false` = sempre horizontal. */
  alinharRotuloALinha?: boolean;
  /** Texto: contorno claro/escuro em volta para legibilidade sobre o satélite. */
  halo?: boolean;
  /** Texto: tamanho da fonte em px. */
  tamanhoFonte?: number;
  /** Texto: cor do fundo do selo (etiqueta). Com ela, o selo substitui o `halo`. Só hex, rgb/hsl ou nome de cor. */
  corFundo?: string;
  /** Texto: cor da borda do selo (1 px). */
  corBorda?: string;
  /** Texto: opacidade do fundo do selo, de 0 a 1 (padrão 0,85); a borda e o texto ficam opacos. */
  opacidadeFundo?: number;
  /** Texto: raio dos cantos do selo em px (padrão 4). */
  raioBorda?: number;
  /** Ponto sem ícone: cor do contorno, separada do preenchimento (`corPreenchimento`) e de `corTraco`. */
  corContorno?: string;
  /** Ponto sem ícone: espessura do contorno em px (0 = sem contorno). */
  espessuraContorno?: number;
}

export interface Feicao {
  id: string;
  camadaId: string;
  geometria: GeometriaFeicao;
  estilo?: EstiloFeicao;
  propriedades: Record<string, unknown>;
  bloqueada?: boolean;
  /** Oficial ou prévia; ver `feature_versoes.ts` (também lido de `propriedades.status`/`tipo_geometria`). */
  status?: StatusGeometria;
  /** Agrupa a geometria oficial e as prévias da mesma coisa. Sem isto, a feição é a própria entidade. */
  entidadeId?: string;
  /** Foi removida: some de tudo (desenho, seleção, snap, versões) e encerra edição/popup. */
  excluida?: boolean;
  /**
   * Oculta, mas existe: não é desenhada nem selecionada (clique, caixa, laço, hit-test, hover) e não atrai snap,
   * não entra em `ajustarTudo`; segue nos dados (`obterFeicoes`, atualizações), não encerra edição e conta na
   * regra oficial × prévia como qualquer outra.
   */
  oculta?: boolean;
}
