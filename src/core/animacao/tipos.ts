/** Contratos do núcleo de animação (L1). Sem DOM: seguro para SSR e Worker. */

export type NomeDuracao = 'rapida' | 'normal' | 'lenta' | 'enfase';
export type NomeEasing = 'padrao' | 'entrada' | 'saida' | 'expressivo' | 'elastico' | 'linear';
export type NomeDistancia = 'pequena' | 'media' | 'grande';

/** Valores de reserva, usados quando o token CSS não está disponível (SSR, tokens não carregados). */
export const DURACOES_PADRAO: Record<NomeDuracao, number> = { rapida: 150, normal: 200, lenta: 350, enfase: 500 };
export const EASINGS_PADRAO: Record<NomeEasing, string> = {
  padrao: 'cubic-bezier(0.4, 0, 0.2, 1)',
  entrada: 'cubic-bezier(0, 0, 0.2, 1)',
  saida: 'cubic-bezier(0.4, 0, 1, 1)',
  expressivo: 'cubic-bezier(0.16, 1, 0.3, 1)',
  elastico: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  linear: 'linear',
};
export const DISTANCIAS_PADRAO: Record<NomeDistancia, number> = { pequena: 8, media: 16, grande: 32 };
export const INTERVALO_ESCALONADO_PADRAO = 40;

export interface OpcoesAnimacao {
  /** ms, nome de token (`'rapida'`) ou valor CSS (`'0.3s'`). */
  duracao?: number | string;
  /** Nome de token (`'entrada'`) ou valor CSS (`'ease-in'`, `'cubic-bezier(...)'`). */
  easing?: string;
  /** Atraso em ms. */
  atraso?: number;
  /** px, nome de token (`'media'`) ou valor CSS em px (`'12px'`). */
  distancia?: number | string;
  /** Mantém o estado final após o fim (padrão: só nos presets de saída). */
  manter?: boolean;
  /** Cancela a animação anterior do mesmo elemento (padrão: true). */
  substituir?: boolean;
  iteracoes?: number;
  /** Ignora `prefers-reduced-motion` (use só para feedback essencial). */
  ignorarMovimentoReduzido?: boolean;
}

export interface ContextoPreset {
  distancia: number;
  altura: number;
  largura: number;
}

export interface DefinicaoPreset {
  quadros(ctx: ContextoPreset): Keyframe[];
  duracao?: NomeDuracao;
  easing?: NomeEasing;
  /** Preset de saída: o estado final permanece por padrão. */
  manter?: boolean;
  /** O preset precisa de `altura`/`largura` do elemento (medidos antes de animar). */
  medeTamanho?: boolean;
}

/** Controle de uma animação em curso. `terminada` nunca rejeita: `true` = completou, `false` = cancelada/ignorada. */
export interface Animacao {
  readonly terminada: Promise<boolean>;
  cancelar(): void;
  finalizar(): void;
}
