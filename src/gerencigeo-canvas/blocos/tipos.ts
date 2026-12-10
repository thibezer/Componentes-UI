/*
 * Blocos paramétricos (L2, puro): contratos. Sem DOM, sem Leaflet, rodável em Node/SSR/Worker.
 *
 * Como no AutoCAD, o kit NÃO traz bloco pronto: traz as ferramentas para quem usa (o app) definir os seus. A DEFINIÇÃO é um
 * dado JSON (parâmetros, elementos, ações) que o app registra; a INSTÂNCIA é uma feição "mestre" (o ponto de inserção, ou a
 * linha/polígono guia) mais as feições "membros" geradas a partir da definição. Veja `docs/blocos-compostos.md`.
 *
 * Referencial local: x = leste, y = norte, em metros, com a origem no ponto de inserção (a 1ª coordenada da guia).
 */
import type { EstiloFeicao, Feicao, GeometriaFeicao, Par } from '../feature_types';
import type { Espaco } from '../espaco/espaco_tipos';

/** Geometria que o usuário controla: o ponto de inserção, uma linha-guia (eixo) ou um polígono-guia (contorno). */
export type TipoGuia = 'ponto' | 'linha' | 'poligono';

export type ValorParametro = number | string | boolean;
export type ValoresParametros = Record<string, ValorParametro>;

/**
 * Número literal ou fórmula (`"=largura * 0,2"`), avaliada com os valores dos parâmetros (ver `formula.ts`). Também aceita as
 * variáveis da guia (`@area`, `@profundidade`...) e condição: `se(@profundidade >= 12; 2; 1)` (separador `;`).
 */
export type Expr = string | number;

// ---------- parâmetros (as "paletas" Parameters do CAD) ----------

interface ParametroBase {
  id: string;
  rotulo?: string;
  /** Categoria de exibição no inspetor. */
  grupo?: string;
  dica?: string;
}

/** Linear: uma distância (ou fator, conforme a ação que o usa). Com `formula`, o valor é calculado e não aceita edição. */
export interface ParametroLinear extends ParametroBase {
  tipo: 'linear';
  padrao: number;
  min?: number;
  max?: number;
  passo?: number;
  unidade?: string;
  formula?: string;
}

/** Rotation: ângulo em graus, anti-horário a partir do leste. */
export interface ParametroRotacao extends ParametroBase {
  tipo: 'rotacao';
  padrao: number;
  min?: number;
  max?: number;
  passo?: number;
}

/** Flip: liga/desliga um espelhamento (a ação `inverter` diz o eixo). */
export interface ParametroInverter extends ParametroBase {
  tipo: 'inverter';
  padrao: boolean;
}

/** Visibility: um dos estados; cada elemento diz em quais estados aparece. */
export interface ParametroVisibilidade extends ParametroBase {
  tipo: 'visibilidade';
  estados: string[];
  padrao: string;
}

/** Lookup: escolhe uma linha da `tabela`; os valores da linha sobrescrevem os parâmetros que ela nomeia. */
export interface ParametroConsulta extends ParametroBase {
  tipo: 'consulta';
  /** Id da linha padrão da tabela. */
  padrao: string;
}

/**
 * Texto: valor livre (nome da rua, código da quadra, detalhe da placa...). Entra nos `nome`, nas `propriedades` e nos textos
 * dos elementos por `{id}`. Não participa das fórmulas.
 */
export interface ParametroTexto extends ParametroBase {
  tipo: 'texto';
  padrao: string;
  /** Tamanho máximo (padrão 120, no máximo 500). */
  maxCaracteres?: number;
}

/** Unidade em que a definição é escrita (coordenadas, distâncias, fórmulas, variáveis da guia). Os membros saem em metros. */
export type UnidadeBloco = 'm' | 'cm' | 'mm' | 'km' | 'ft' | 'in';

/** Parâmetro composto Point / XY: dois escalares `<id>_x` e `<id>_y` (lineares) com um ponto de controle. É açúcar da definição. */
export interface ParametroPonto extends ParametroBase {
  tipo: 'ponto' | 'xy';
  padrao: Par | { x: number; y: number };
  min?: number;
  max?: number;
  passo?: number;
}

/** Parâmetro composto Polar: `<id>_dist` (linear) e `<id>_ang` (rotação, graus) com um ponto de controle. É açúcar da definição. */
export interface ParametroPolar extends ParametroBase {
  tipo: 'polar';
  padrao: { distancia: number; angulo: number } | Par;
  min?: number;
  max?: number;
  passo?: number;
  anguloMin?: number;
  anguloMax?: number;
}

/** Ponto de controle (grip) ligado a dois parâmetros escalares. `ponto`/`xy`: posição (x, y); `polar`: distância e ângulo da base. */
export interface ControleBloco {
  id: string;
  tipo: 'ponto' | 'xy' | 'polar';
  /** `[x, y]` ou `[distância, ângulo]`: ids de parâmetros escalares existentes. */
  ids: [string, string];
  rotulo?: string;
}

export type ParametroBloco = ParametroLinear | ParametroRotacao | ParametroInverter | ParametroVisibilidade | ParametroConsulta | ParametroTexto;
export type TipoParametro = ParametroBloco['tipo'];

/** Block Properties Table / Lookup: uma variante do bloco. */
export interface LinhaTabela {
  id: string;
  rotulo?: string;
  /** `idDoParametro` → valor. */
  valores: ValoresParametros;
}

// ---------- elementos ----------

/** `'@guia'`: cópia da guia. `'@acao'`: a geometria vem de uma ação (`gera`); o elemento só dá o estilo, a camada e o nome. */
export type GeometriaElemento = GeometriaFeicao | '@guia' | '@acao';

/** Um objeto do bloco. Geometria fixa em coordenadas locais (metros, relativas ao `pontoBase`). */
export interface ElementoBloco {
  /** Papel do elemento (vira `grupo_papel` dos membros). `mestre` é reservado. */
  id: string;
  geometria: GeometriaElemento;
  camadaId?: string;
  /**
   * Nome do membro. `{chave}` vira a chave do item (`"Lote {chave}"` → `"Lote 03"`); `{n}` vira a posição sequencial (1..N)
   * dentro do elemento (`{n:3}` com zeros à esquerda, `{n+inicio}` ou `{n+10}` com deslocamento); `{id}` vira o valor do
   * parâmetro `id` (`"{nomeRua}"`); `{id:2}` fixa as casas decimais de um número; `{@area:1}` / `{@angulo:1}` usa uma variável
   * da guia. O mesmo vale para os textos das `propriedades` e para o `texto` de um elemento `Text`.
   */
  nome?: string;
  estilo?: EstiloFeicao;
  propriedades?: Record<string, unknown>;
  bloqueada?: boolean;
  /** Aparece só nestes estados de visibilidade (qualquer parâmetro `visibilidade` que o tenha serve). */
  estado?: string[];
  /**
   * Elemento de trabalho: existe para as ações (é fonte de um `dividir`, de um `deslocar-paralelo`...) mas NÃO vira feição.
   * Não gera membro, não ocupa camada e não aparece no mapa.
   */
  auxiliar?: boolean;
  /**
   * Fix (travado): as ações `mover`, `escalar`, `girar` e `inverter` ignoram o elemento. Ele continua sendo posicionado pela
   * instância (ponto de inserção, rotação e escala do bloco) e ainda pode ser fonte de `matriz`, `dividir` etc.
   */
  fixo?: boolean;
}

// ---------- ações (as "paletas" Actions do CAD) ----------

/** Move: desloca os elementos `valor × direcao` (metros, no referencial do bloco). */
export interface AcaoMover {
  tipo: 'mover';
  elementos: string[];
  parametro: string;
  direcao: Par;
}

/** Scale: o valor do parâmetro é o fator (em torno de `base`, padrão o ponto base). */
export interface AcaoEscalar {
  tipo: 'escalar';
  elementos: string[];
  parametro: string;
  base?: Par;
}

/** Rotate: o valor do parâmetro (graus) gira os elementos em torno de `base`. */
export interface AcaoGirar {
  tipo: 'girar';
  elementos: string[];
  parametro: string;
  base?: Par;
}

/** Flip: com o parâmetro `inverter` ligado, espelha os elementos pelo `eixo` que passa em `base`. */
export interface AcaoInverter {
  tipo: 'inverter';
  elementos: string[];
  parametro: string;
  eixo: 'horizontal' | 'vertical';
  base?: Par;
}

/**
 * Array: repete o elemento. `retangular`: `contagem` colunas a cada `passo` m (e `linhas` a cada `passoLinha` m).
 * `ao-longo-da-guia` (guia linha): uma cópia a cada `passo` m ao longo da linha, a partir de `inicio`, girada para
 * acompanhar a linha quando `alinhar` (padrão sim).
 */
export interface AcaoMatriz {
  tipo: 'matriz';
  elemento: string;
  modo: 'retangular' | 'ao-longo-da-guia';
  contagem?: Expr;
  passo: Expr;
  linhas?: Expr;
  passoLinha?: Expr;
  inicio?: Expr;
  alinhar?: boolean;
}

/** Extra do kit: paralela à guia (ou a um elemento) a `distancia` m, como o OFFSET. Num polígono, esquerda = dentro. */
export interface AcaoDeslocarParalelo {
  tipo: 'deslocar-paralelo';
  de: '@guia' | string;
  distancia: Expr;
  lados: Array<'esquerda' | 'direita'>;
  /** Elemento (geometria `'@acao'`) que recebe o resultado. */
  gera: string;
}

/** Extra do kit: divide o polígono em faixas, por quantidade (`partes`) ou por largura (`comprimento`). */
export interface AcaoDividir {
  tipo: 'dividir';
  de: '@guia' | string;
  partes?: Expr;
  comprimento?: Expr;
  /** Direção do eixo de divisão em graus (anti-horário do leste). Padrão: a do maior lado. */
  angulo?: Expr;
  /** Teto opcional de peças geradas pela ação (somando todas as fontes). */
  maximo?: Expr;
  gera: string;
}

/**
 * Extra do kit: gera um POLÍGONO a partir de uma linha, como uma rua (pista, calçada) a partir do eixo. A faixa tem `largura` m
 * e fica centrada a `deslocamento` m da linha (positivo = esquerda de quem anda do 1º ao último vértice; negativo = direita;
 * padrão 0, centrada). Nas quinas a junção é em mitra; se a ponta passar de `limiteMitra` vezes a meia-largura (padrão 4)
 * vira chanfro. As pontas são retas. Só linhas (a guia linha ou um elemento de linha).
 */
export interface AcaoCorredor {
  tipo: 'corredor';
  de: '@guia' | string;
  largura: Expr;
  deslocamento?: Expr;
  limiteMitra?: Expr;
  /** Elemento (geometria `'@acao'`) que recebe o polígono. */
  gera: string;
}

/**
 * Stretch: move `dx`/`dy` (no referencial do bloco, na unidade da definição) só os vértices que caem dentro da `janela`
 * `[x0, y0, x1, y1]` (também no referencial do bloco). Alças de curva são testadas uma a uma. Círculos: só o centro.
 */
export interface AcaoEsticar {
  tipo: 'esticar';
  elementos: string[];
  janela: [number, number, number, number];
  dx?: Expr;
  dy?: Expr;
}

/**
 * Polar Stretch: os vértices dentro da `janela` giram `angulo` graus em torno de `base` (padrão o ponto base) e se afastam
 * `distancia` da base (um vértice sobre a base só gira).
 */
export interface AcaoEsticarPolar {
  tipo: 'esticar-polar';
  elementos: string[];
  janela: [number, number, number, number];
  base?: Par;
  distancia?: Expr;
  angulo?: Expr;
}

export type AcaoBloco = AcaoEsticar | AcaoEsticarPolar | AcaoMover | AcaoEscalar | AcaoGirar | AcaoInverter | AcaoMatriz | AcaoDeslocarParalelo | AcaoDividir | AcaoCorredor;

// ---------- definição ----------

export interface DefinicaoBloco {
  /** Nome único no registro (vira `grupo_tipo`). */
  nome: string;
  /** Sobe a cada mudança da definição; instâncias antigas são regeradas. */
  versao: number;
  descricao?: string;
  unidade: UnidadeBloco;
  /** Ponto da definição (em coordenadas locais) que coincide com o ponto de inserção. */
  pontoBase: Par;
  guia: TipoGuia;
  comportamento: { escalaUniforme: boolean; permitirExplodir: boolean };
  parametros: ParametroBloco[];
  elementos: ElementoBloco[];
  acoes: AcaoBloco[];
  tabela?: LinhaTabela[];
  /** Pontos de controle (Point, Polar, XY) ligados a parâmetros escalares. */
  controles?: ControleBloco[];
  politicas: {
    /** Clicar num membro seleciona o bloco todo ou só o membro. */
    selecao: 'grupo' | 'membro';
    /** Excluir um membro isolado: recusado (padrão, os membros são derivados) ou permitido (volta na próxima regeração). */
    exclusaoMembro: 'recusar' | 'permitir';
  };
}

export interface ResultadoValidacao {
  ok: boolean;
  /** Cópia saneada da definição (só com `ok`). */
  definicao?: DefinicaoBloco;
  erros: string[];
}

// ---------- instância ----------

/** Posição do bloco no mapa quando a guia é um ponto (com guia linha ou polígono vale a identidade). */
export interface TransformacaoInstancia {
  /** Graus, anti-horário a partir do leste. */
  rotacao?: number;
  escalaX?: number;
  escalaY?: number;
  espelhoX?: boolean;
  espelhoY?: boolean;
}

/** Um objeto gerado pela definição, ainda sem id (a reconciliação o casa por `(elemento, chave)`). */
export interface MembroGerado {
  elemento: string;
  chave: string;
  geometria: GeometriaFeicao;
  camadaId?: string;
  nome?: string;
  estilo?: EstiloFeicao;
  propriedades?: Record<string, unknown>;
  bloqueada?: boolean;
}

export type MotivoErroBloco =
  | 'definicao-invalida'
  | 'guia-invalida'
  | 'limite-membros'
  | 'prazo-estourado'
  | 'acao-falhou'
  | 'saida-invalida'
  | 'chave-duplicada'
  | 'erro-inesperado';

export interface ErroBloco {
  ok: false;
  motivo: MotivoErroBloco;
  detalhe: string;
}

export interface EntradaAvaliacao {
  /** Geometria da guia, no espaço do mapa. */
  guia: GeometriaFeicao;
  /** Valores brutos (de fora): são saneados contra o esquema. */
  parametros?: unknown;
  xf?: TransformacaoInstancia;
}

export interface SucessoAvaliacao {
  ok: true;
  membros: MembroGerado[];
  /** Todos os parâmetros, já saneados (padrões aplicados, faixas respeitadas, fórmulas calculadas). */
  valores: ValoresParametros;
  avisos: string[];
}

export type ResultadoAvaliacao = SucessoAvaliacao | ErroBloco;

export interface OpcoesAvaliacao {
  /** Espaço das coordenadas (padrão: geográfico). */
  espaco?: Espaco;
  /** Máximo de membros por bloco (padrão 5000). */
  maxMembros?: number;
  /** Prazo cooperativo em ms (padrão 2000): checado entre ações e a cada lote de itens. */
  prazoMs?: number;
  /** Relógio injetável (teste e reprodução). */
  agora?: () => number;
}

/** Marcas gravadas em `propriedades` das feições do bloco (leitura tolerante: ver `marcas.ts`). */
export interface MarcasBloco {
  grupoId: string;
  /** Nome da definição. */
  tipo: string;
  /** `'mestre'` ou o id do elemento. */
  papel: string;
  chave?: string;
  versao?: number;
  params?: ValoresParametros;
  xf?: TransformacaoInstancia;
  /** Assinatura (geometria + parâmetros + versão) da última geração, só no mestre. */
  sig?: string;
  /** Hash por campo do que foi gerado por último (baseline do merge de 3 vias), só nos membros. */
  gerado?: Record<string, string>;
  /** Veio de dados gravados antes do kit conhecer blocos (sem `grupo_versao`). */
  legado: boolean;
}

export interface ResultadoReconciliacao {
  criados: Feicao[];
  atualizados: Feicao[];
  removidos: Array<{ camadaId: string; id: string }>;
  /** Membros bloqueados que a definição não gera mais: ficam (marcados `grupo_orfao`). Também estão em `atualizados`. */
  orfaos: Feicao[];
}
