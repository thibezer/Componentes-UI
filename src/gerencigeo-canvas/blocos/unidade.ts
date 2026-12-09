/*
 * Unidade do bloco (L2, puro): a definição pode ser escrita em cm, mm, km, pés ou polegadas; a avaliação acontece na unidade
 * da definição e só a saída (membros) é convertida para metros.
 */
import type { UnidadeBloco } from './tipos';

export const FATOR_UNIDADE: Readonly<Record<UnidadeBloco, number>> = Object.freeze({
  m: 1, cm: 0.01, mm: 0.001, km: 1000, ft: 0.3048, in: 0.0254
});

export const UNIDADES_BLOCO = Object.freeze(Object.keys(FATOR_UNIDADE) as UnidadeBloco[]);

export const ehUnidadeBloco = (u: unknown): u is UnidadeBloco => typeof u === 'string' && Object.prototype.hasOwnProperty.call(FATOR_UNIDADE, u);

/** Metros por unidade (1 para unidade desconhecida). */
export const metrosPorUnidade = (u: unknown): number => (ehUnidadeBloco(u) ? FATOR_UNIDADE[u] : 1);
