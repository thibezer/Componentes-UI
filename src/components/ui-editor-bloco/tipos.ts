/** Contratos do `<ui-editor-bloco>`: o editor visual trabalha sobre o MESMO JSON de definição do motor de blocos. */
import type { ResultadoValidacao } from '../../gerencigeo-canvas/blocos';

export type SecaoEditor = 'geral' | 'parametros' | 'elementos' | 'acoes';
export type SecaoLista = Exclude<SecaoEditor, 'geral'>;

export interface SelecaoEditor {
  secao: SecaoEditor;
  /** Posição na lista da seção (ignorada em `geral`). */
  indice: number;
}

/** Definição ainda em edição: pode estar inválida (campo vazio, referência quebrada); só `validar()` diz se serve. */
export type DefinicaoRascunho = Record<string, unknown>;

export interface DetalheBlocoAlterado {
  definicao: DefinicaoRascunho;
  valida: boolean;
  erros: string[];
}

export interface DetalheBlocoSalvar {
  /** Definição já validada e saneada pelo motor (`validarDefinicao`). */
  definicao: NonNullable<ResultadoValidacao['definicao']>;
}

export type TipoCampo = 'texto' | 'numero' | 'booleano' | 'selecao' | 'lista-texto' | 'lista-numero' | 'json' | 'expr';

export interface CampoEditor {
  /** Caminho no JSON (aceita ponto: `comportamento.escalaUniforme`). */
  chave: string;
  rotulo: string;
  tipo: TipoCampo;
  opcoes?: readonly string[];
  dica?: string;
}

export type ResultadoConversao = { ok: true; valor: unknown } | { ok: false; erro: string };

/** Uma figura da prévia, em metros (x leste, y norte), já no sentido do mapa; o SVG inverte o y. */
export interface FormaPrevia {
  elemento: string;
  tipo: 'ponto' | 'linha' | 'poligono' | 'circulo' | 'texto';
  pontos: Array<[number, number]>;
  /** Só círculo. */
  raio?: number;
  /** Só texto. */
  texto?: string;
  cor?: string;
}

export interface ResultadoPrevia {
  ok: boolean;
  formas: FormaPrevia[];
  /** Caixa que enquadra tudo: `[xmin, ymin, xmax, ymax]` em metros. */
  caixa: [number, number, number, number];
  erros: string[];
  avisos: string[];
}
