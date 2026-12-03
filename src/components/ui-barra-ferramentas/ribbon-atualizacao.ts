import type { FerramentaItem } from './tipos';

/** Chaves que só mudam o estado do botão (não a largura): seguem pelo caminho barato. */
const CHAVES_DE_ESTADO: ReadonlySet<string> = new Set(['ativo', 'disabled']);

const PROFUNDIDADE_MAXIMA = 8;

/**
 * Comparação por valor de dados simples (primitivos, arrays e objetos literais). Protegida contra ciclos e
 * árvores muito fundas: além do limite, considera diferente (o pior caso é medir de novo, nunca travar).
 */
export function iguaisPorValor(a: unknown, b: unknown, profundidade = 0): boolean {
  if (Object.is(a, b)) return true;
  if (profundidade > PROFUNDIDADE_MAXIMA) return false;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => iguaisPorValor(v, b[i], profundidade + 1));
  }
  const oa = a as Record<string, unknown>;
  const ob = b as Record<string, unknown>;
  // chave ausente e chave com `undefined` valem o mesmo
  const chaves = new Set([...Object.keys(oa), ...Object.keys(ob)]);
  for (const k of chaves) {
    if (!iguaisPorValor(oa[k], ob[k], profundidade + 1)) return false;
  }
  return true;
}

/** Chaves de `parcial` cujo valor difere do item atual (`filhos`, `icone` etc. por valor). Entrada hostil → []. */
export function chavesAlteradas(item: FerramentaItem, parcial: Partial<FerramentaItem> | null | undefined): (keyof FerramentaItem)[] {
  if (!parcial || typeof parcial !== 'object') return [];
  return (Object.keys(parcial) as (keyof FerramentaItem)[]).filter(k => !iguaisPorValor(item[k], parcial[k]));
}

/** `true` quando todas as chaves alteradas são só de estado (`ativo`/`disabled`). */
export function soMudouEstado(chaves: readonly string[]): boolean {
  return chaves.every(k => CHAVES_DE_ESTADO.has(k));
}
