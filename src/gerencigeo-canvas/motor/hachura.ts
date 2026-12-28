/*
 * Hachura de área do canvas CAD: opções e validação (puro). O padrão pintado está em `renderers/padrao_hachura.ts`.
 * Ângulo em graus; espaçamento em px de tela ou em metros do mundo (acompanha o zoom); espessura em px.
 */

export interface HachuraFeicao {
  /** Graus, anti-horário a partir da horizontal (padrão 45). */
  angulo?: number;
  /** Px entre as linhas (padrão 8; de 3 a 200). */
  espacamento?: number;
  /** Metros entre as linhas; vence `espacamento` e acompanha o zoom. */
  espacamentoMetros?: number;
  /** Cor das linhas (padrão: a do traço). */
  cor?: string;
  /** Espessura das linhas em px (padrão 1). */
  espessura?: number;
  /** Segunda família de linhas, a 90°. */
  cruzada?: boolean;
}

export type HachuraResolvida = Required<Omit<HachuraFeicao, 'espacamentoMetros'>> & { espacamentoMetros?: number };

const finito = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const limitar = (v: unknown, padrao: number, min: number, max: number): number => (finito(v) ? Math.min(max, Math.max(min, v)) : padrao);

/** `null` quando não há hachura (ausente ou de tipo errado). */
export function resolverHachura(v: unknown, corPadrao: string, corSegura: (c: string | undefined, p: string) => string): HachuraResolvida | null {
  if (!v || typeof v !== 'object') return null;
  const h = v as HachuraFeicao;
  return {
    angulo: finito(h.angulo) ? ((h.angulo % 180) + 180) % 180 : 45,
    espacamento: limitar(h.espacamento, 8, 3, 200),
    ...(finito(h.espacamentoMetros) && h.espacamentoMetros > 0 ? { espacamentoMetros: h.espacamentoMetros } : {}),
    cor: corSegura(h.cor, corPadrao),
    espessura: limitar(h.espessura, 1, 0.25, 20),
    cruzada: h.cruzada === true
  };
}
