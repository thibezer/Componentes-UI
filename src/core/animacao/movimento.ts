import {
  DISTANCIAS_PADRAO, DURACOES_PADRAO, EASINGS_PADRAO,
  type NomeDistancia, type NomeDuracao, type NomeEasing,
} from './tipos';

/** Leitura dos tokens de movimento (`--ui-mov-*`) e do modo de movimento reduzido. Tudo degrada para os valores padrão. */

const DURACAO_MAX = 60_000;

/** `'200ms'`, `'0.2s'` ou número (ms) → ms. `null` se inválido. */
export function parseDuracao(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.min(Math.max(v, 0), DURACAO_MAX) : null;
  if (typeof v !== 'string') return null;
  const m = /^\s*(-?\d*\.?\d+)\s*(ms|s)?\s*$/i.exec(v);
  if (!m) return null;
  const n = parseFloat(m[1]) * (m[2]?.toLowerCase() === 's' ? 1000 : 1);
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), DURACAO_MAX) : null;
}

/** `'12px'` ou número → px. `null` se inválido. */
export function parseDistancia(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const m = /^\s*(-?\d*\.?\d+)\s*(px)?\s*$/i.exec(v);
  return m ? parseFloat(m[1]) : null;
}

function lerToken(el: Element | null | undefined, nome: string): string {
  try {
    if (!el || typeof getComputedStyle !== 'function') return '';
    return getComputedStyle(el).getPropertyValue(`--ui-mov-${nome}`).trim();
  } catch {
    return '';
  }
}

/** Movimento reduzido: `data-ui-movimento` mais próximo vence (`reduzido`/`pleno`); senão vale `prefers-reduced-motion`. */
export function movimentoReduzido(el?: Element | null): boolean {
  try {
    const marcado = el?.closest?.('[data-ui-movimento]') ?? (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-ui-movimento') ? document.documentElement : null);
    const modo = marcado?.getAttribute('data-ui-movimento');
    if (modo === 'reduzido') return true;
    if (modo === 'pleno') return false;
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function resolverDuracao(el: Element | null | undefined, valor: number | string | undefined, padrao: NomeDuracao = 'normal'): number {
  if (valor !== undefined) {
    const nome = typeof valor === 'string' ? (valor as NomeDuracao) : undefined;
    if (nome && nome in DURACOES_PADRAO) return resolverDuracao(el, undefined, nome);
    const direto = parseDuracao(valor);
    if (direto !== null) return direto;
  }
  return parseDuracao(lerToken(el, `duracao-${padrao}`)) ?? DURACOES_PADRAO[padrao] ?? DURACOES_PADRAO.normal;
}

export function resolverEasing(el: Element | null | undefined, valor: string | undefined, padrao: NomeEasing = 'padrao'): string {
  if (typeof valor === 'string' && valor.trim()) {
    const v = valor.trim();
    if (v in EASINGS_PADRAO) return resolverEasing(el, undefined, v as NomeEasing);
    return v;
  }
  return lerToken(el, `easing-${padrao}`) || EASINGS_PADRAO[padrao] || EASINGS_PADRAO.padrao;
}

export function resolverDistancia(el: Element | null | undefined, valor: number | string | undefined, padrao: NomeDistancia = 'media'): number {
  if (valor !== undefined) {
    if (typeof valor === 'string' && valor in DISTANCIAS_PADRAO) return resolverDistancia(el, undefined, valor as NomeDistancia);
    const direto = parseDistancia(valor);
    if (direto !== null) return direto;
  }
  return parseDistancia(lerToken(el, `distancia-${padrao}`)) ?? DISTANCIAS_PADRAO[padrao];
}
