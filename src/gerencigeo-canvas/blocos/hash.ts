/*
 * Hash e assinatura (L2, puro). Usados pelo merge de 3 vias (o que foi gerado por último) e para saber se o mestre mudou.
 * Não é criptográfico: serve para comparar valores de dados simples de forma estável.
 */
import type { GeometriaFeicao } from '../feature_types';

/** cyrb53: hash de 53 bits, rápido e bem distribuído. */
function cyrb53(texto: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** Números finitos arredondados a `casas` (padrão 9); não finitos viram `null`. */
function arredondar(n: number, casas: number): number {
  if (!Number.isFinite(n)) return NaN;
  const f = Math.pow(10, casas);
  const r = Math.round(n * f) / f;
  return r === 0 ? 0 : r; // -0 → 0
}

const PROFUNDIDADE_MAX = 12;

/** JSON canônico: chaves ordenadas, `undefined` omitido, números arredondados, profundidade limitada (nunca lança). */
export function canonico(valor: unknown, casas = 9, prof = PROFUNDIDADE_MAX): string {
  if (valor === undefined) return 'u';
  if (valor === null) return 'n';
  const t = typeof valor;
  if (t === 'number') {
    const r = arredondar(valor as number, casas);
    return Number.isNaN(r) ? 'x' : String(r);
  }
  if (t === 'boolean') return valor ? 't' : 'f';
  if (t === 'string') return JSON.stringify(valor);
  if (t !== 'object' || prof <= 0) return '?';
  if (Array.isArray(valor)) return `[${valor.map((v) => canonico(v, casas, prof - 1)).join(',')}]`;
  const o = valor as Record<string, unknown>;
  const partes: string[] = [];
  for (const k of Object.keys(o).sort()) {
    if (o[k] === undefined) continue;
    partes.push(`${JSON.stringify(k)}:${canonico(o[k], casas, prof - 1)}`);
  }
  return `{${partes.join(',')}}`;
}

/** Hash curto (base 36) de um valor de dados simples; `undefined` tem hash próprio, diferente de `null`. */
export function hashDe(valor: unknown, casas = 9): string {
  return cyrb53(canonico(valor, casas)).toString(36);
}

/** Assinatura da geometria: coordenadas arredondadas a 1e-7° (~1 cm) para ruído de ponto flutuante não regerar o bloco. */
export function assinaturaGeometria(g: GeometriaFeicao): string {
  return hashDe(g, 7);
}
