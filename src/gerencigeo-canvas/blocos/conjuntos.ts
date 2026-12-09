/*
 * Parameter Sets (L2, puro): atalhos que criam um parâmetro e a ação que o usa de uma vez, como as "Parameter Sets" do CAD.
 * Não há motor novo: o resultado é o mesmo JSON de `parametros` e `acoes`, validado por `validarDefinicao`. Nunca lança.
 */
import type { Par } from '../feature_types';
import { validarDefinicao } from './esquema';
import type { AcaoBloco, ParametroBloco, ResultadoValidacao } from './tipos';

export type ConjuntoParametros =
  | { tipo: 'linear-mover'; id: string; elementos: string[]; direcao: Par; padrao?: number; min?: number; max?: number; passo?: number; rotulo?: string }
  | { tipo: 'linear-escalar'; id: string; elementos: string[]; padrao?: number; min?: number; max?: number; passo?: number; base?: Par; rotulo?: string }
  | { tipo: 'rotacao'; id: string; elementos: string[]; padrao?: number; min?: number; max?: number; base?: Par; rotulo?: string }
  | { tipo: 'inverter'; id: string; elementos: string[]; eixo: 'horizontal' | 'vertical'; padrao?: boolean; base?: Par; rotulo?: string }
  | { tipo: 'matriz-retangular'; id: string; elemento: string; passo: number; padrao?: number; min?: number; max?: number; rotulo?: string };

export type ResultadoConjunto =
  | { ok: true; parametros: ParametroBloco[]; acoes: AcaoBloco[] }
  | { ok: false; erro: string };

const definido = <T extends object>(o: T): T => {
  const saida: Record<string, unknown> = {};
  for (const k of Object.keys(o)) if ((o as Record<string, unknown>)[k] !== undefined) saida[k] = (o as Record<string, unknown>)[k];
  return saida as T;
};

/** Monta o parâmetro e a ação do conjunto. */
export function conjuntoDeParametros(c: ConjuntoParametros): ResultadoConjunto {
  try {
    if (!c || typeof c.id !== 'string' || !c.id) return { ok: false, erro: 'id obrigatório' };
    const rotulo = c.rotulo;
    switch (c.tipo) {
      case 'linear-mover':
        return { ok: true,
          parametros: [definido({ id: c.id, tipo: 'linear' as const, padrao: c.padrao ?? 0, min: c.min, max: c.max, passo: c.passo, rotulo })],
          acoes: [{ tipo: 'mover', elementos: [...c.elementos], parametro: c.id, direcao: c.direcao }] };
      case 'linear-escalar':
        return { ok: true,
          parametros: [definido({ id: c.id, tipo: 'linear' as const, padrao: c.padrao ?? 1, min: c.min ?? 0.01, max: c.max, passo: c.passo, rotulo })],
          acoes: [definido({ tipo: 'escalar' as const, elementos: [...c.elementos], parametro: c.id, base: c.base })] };
      case 'rotacao':
        return { ok: true,
          parametros: [definido({ id: c.id, tipo: 'rotacao' as const, padrao: c.padrao ?? 0, min: c.min, max: c.max, rotulo })],
          acoes: [definido({ tipo: 'girar' as const, elementos: [...c.elementos], parametro: c.id, base: c.base })] };
      case 'inverter':
        return { ok: true,
          parametros: [definido({ id: c.id, tipo: 'inverter' as const, padrao: c.padrao ?? false, rotulo })],
          acoes: [definido({ tipo: 'inverter' as const, elementos: [...c.elementos], parametro: c.id, eixo: c.eixo, base: c.base })] };
      case 'matriz-retangular':
        return { ok: true,
          parametros: [definido({ id: c.id, tipo: 'linear' as const, padrao: c.padrao ?? 1, min: c.min ?? 1, max: c.max, passo: 1, rotulo })],
          acoes: [{ tipo: 'matriz', elemento: c.elemento, modo: 'retangular', contagem: c.id, passo: c.passo }] };
      default:
        return { ok: false, erro: `conjunto desconhecido "${String((c as { tipo?: unknown }).tipo)}"` };
    }
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Acrescenta os conjuntos à definição (objeto bruto ou já validado) e valida o resultado. Id de parâmetro repetido é recusado.
 * A definição original não é alterada.
 */
export function aplicarConjuntos(definicao: unknown, conjuntos: readonly ConjuntoParametros[]): ResultadoValidacao {
  try {
    if (!definicao || typeof definicao !== 'object' || Array.isArray(definicao)) return { ok: false, erros: ['a definição precisa ser um objeto'] };
    const base = definicao as Record<string, unknown>;
    const parametros = Array.isArray(base.parametros) ? [...base.parametros] : [];
    const acoes = Array.isArray(base.acoes) ? [...base.acoes] : [];
    const ids = new Set(parametros.map((p) => (p as { id?: unknown })?.id));
    for (const c of conjuntos) {
      const r = conjuntoDeParametros(c);
      if (!r.ok) return { ok: false, erros: [r.erro] };
      for (const p of r.parametros) {
        if (ids.has(p.id)) return { ok: false, erros: [`parâmetro "${p.id}" já existe`] };
        ids.add(p.id);
        parametros.push(p);
      }
      acoes.push(...r.acoes);
    }
    return validarDefinicao({ ...base, parametros, acoes });
  } catch (e) {
    return { ok: false, erros: [e instanceof Error ? e.message : String(e)] };
  }
}
