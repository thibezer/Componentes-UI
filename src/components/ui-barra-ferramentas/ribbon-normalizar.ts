import type { FerramentaItem, RibbonAba, RibbonGrupo } from './tipos';

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Retorna a própria lista se todos os itens já são válidos; senão uma cópia só com os válidos. */
function limparLista<T>(lista: unknown, mapear: (v: T) => T): T[] {
  if (!Array.isArray(lista)) return [];
  let mudou = false;
  const saida: T[] = [];
  for (const v of lista) {
    if (!ehObjeto(v)) {
      mudou = true;
      continue;
    }
    const novo = mapear(v as T);
    if (novo !== v) mudou = true;
    saida.push(novo);
  }
  return mudou ? saida : (lista as T[]);
}

function normalizarItem(item: FerramentaItem): FerramentaItem {
  if (item.filhos === undefined) return item;
  const filhos = limparLista<FerramentaItem>(item.filhos, normalizarItem);
  return filhos === item.filhos ? item : { ...item, filhos };
}

function normalizarGrupo(grupo: RibbonGrupo): RibbonGrupo {
  const itens = limparLista<FerramentaItem>(grupo.itens, normalizarItem);
  return itens === grupo.itens ? grupo : { ...grupo, itens };
}

function normalizarAba(aba: RibbonAba): RibbonAba {
  const grupos = limparLista<RibbonGrupo>(aba.grupos, normalizarGrupo);
  return grupos === aba.grupos ? aba : { ...aba, grupos };
}

/**
 * Entradas externas são hostis: descarta abas/grupos/itens nulos ou não-objeto e garante `grupos`/`itens`/`filhos`
 * como arrays. Dados já válidos voltam pela mesma referência (o consumidor continua podendo mutar o próprio objeto).
 */
export function normalizarAbas(abas: unknown): RibbonAba[] {
  return limparLista<RibbonAba>(abas, normalizarAba);
}
