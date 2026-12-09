/*
 * Inspetor de bloco (L2, puro): traduz os parâmetros da definição em itens de propriedade (a forma que o
 * `<ui-tabela-propriedades>` entende, sem importá-lo: a camada L2 não conhece componentes) e traduz de volta o que o
 * usuário alterou. O app (ou o `<ui-canvas-cad>`) liga os dois lados por eventos. Nunca lança.
 */
import type { DefinicaoBloco, ParametroBloco, ValorParametro, ValoresParametros } from './tipos';
import { sanearParametros } from './esquema';

export const PREFIXO_PARAMETRO_BLOCO = 'bloco.param.';

/** Estruturalmente compatível com `ItemPropriedade` do `<ui-tabela-propriedades>`. */
export interface ItemInspetorBloco {
  id: string;
  rotulo: string;
  tipo: 'numero' | 'selecao' | 'booleano' | 'texto';
  valor: ValorParametro;
  unidade?: string;
  min?: number;
  max?: number;
  passo?: number;
  somenteLeitura?: boolean;
  opcoes?: Array<{ id: string; rotulo: string }>;
}

function itemDe(p: ParametroBloco, valor: ValorParametro, def: DefinicaoBloco): ItemInspetorBloco {
  const base = { id: PREFIXO_PARAMETRO_BLOCO + p.id, rotulo: p.rotulo ?? p.id, valor };
  switch (p.tipo) {
    case 'linear': {
      const i: ItemInspetorBloco = { ...base, tipo: 'numero', unidade: def.unidade, somenteLeitura: !!p.formula };
      if (p.min !== undefined) i.min = p.min;
      if (p.max !== undefined) i.max = p.max;
      if (p.passo !== undefined) i.passo = p.passo;
      return i;
    }
    case 'rotacao': {
      const i: ItemInspetorBloco = { ...base, tipo: 'numero', unidade: '°' };
      if (p.min !== undefined) i.min = p.min;
      if (p.max !== undefined) i.max = p.max;
      return i;
    }
    case 'inverter':
      return { ...base, tipo: 'booleano' };
    case 'visibilidade':
      return { ...base, tipo: 'selecao', opcoes: p.estados.map((e) => ({ id: e, rotulo: e })) };
    case 'consulta':
      return { ...base, tipo: 'selecao', opcoes: (def.tabela ?? []).map((l) => ({ id: l.id, rotulo: l.rotulo ?? l.id })) };
    case 'texto':
      return { ...base, tipo: 'texto' };
  }
}

/** Itens do inspetor para os valores atuais (saneados contra a definição). */
export function itensDoInspetor(def: DefinicaoBloco, valores: unknown): ItemInspetorBloco[] {
  try {
    const { valores: v } = sanearParametros(def, valores);
    return def.parametros.map((p) => itemDe(p, v[p.id] as ValorParametro, def));
  } catch {
    return [];
  }
}

/**
 * Do que o inspetor devolveu (`alterados` de `ui-aplicar` ou o `id`/`valor` de `ui-property-change`) para os parâmetros do
 * bloco. Só entram ids do bloco; o resto é ignorado. O resultado ainda passa pelo saneamento ao editar o bloco.
 */
export function parametrosDoInspetor(def: DefinicaoBloco, alterados: unknown): ValoresParametros {
  const saida: ValoresParametros = {};
  try {
    if (!alterados || typeof alterados !== 'object') return saida;
    const ids = new Set(def.parametros.map((p) => p.id));
    for (const k of Object.keys(alterados as Record<string, unknown>)) {
      if (!k.startsWith(PREFIXO_PARAMETRO_BLOCO)) continue;
      const id = k.slice(PREFIXO_PARAMETRO_BLOCO.length);
      if (!ids.has(id)) continue;
      const v = (alterados as Record<string, unknown>)[k];
      if (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'string' || typeof v === 'boolean') saida[id] = v as ValorParametro;
    }
  } catch {
    /* entrada hostil: devolve o que deu */
  }
  return saida;
}
