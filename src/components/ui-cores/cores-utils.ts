import type { ValorCor } from './tipos';

/** Paleta técnica padrão (CAD/GIS). @deprecated O seletor de cor não a usa mais. */
export const PALETA_CORES_PADRAO: readonly string[] = [
  '#00e08a', '#38bdf8', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#ef4444',
  '#f97316', '#eab308', '#84cc16', '#14b8a6', '#ffffff', '#94a3b8', '#0f172a'
];

/**
 * Normaliza uma cor para `#rrggbb` minúsculo ou `'none'`.
 * Aceita `#rgb`, `#rrggbb`, `none` e `transparent` (sem cor); devolve `null` para qualquer outro valor.
 */
export function normalizarCor(cor: unknown): ValorCor | null {
  if (typeof cor !== 'string') return null;
  const c = cor.trim().toLowerCase();
  if (c === 'none' || c === 'transparent') return 'none';
  if (/^#[0-9a-f]{6}$/.test(c)) return c;
  const curta = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(c);
  return curta ? `#${curta[1]}${curta[1]}${curta[2]}${curta[2]}${curta[3]}${curta[3]}` : null;
}

/** Número finito de um valor externo; `null`, vazio, booleano, objeto ou texto não numérico dão `null` (nunca 0). */
function numeroOuNulo(valor: unknown): number | null {
  const n = typeof valor === 'number' ? valor : typeof valor === 'string' && valor.trim() !== '' ? parseFloat(valor) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Limita a opacidade a [0, 1]; valores inválidos (inclusive `null` e texto vazio) viram `padrao`. */
export function normalizarOpacidade(valor: unknown, padrao = 0.35): number {
  const n = numeroOuNulo(valor);
  if (n === null) return padrao;
  return Math.max(0, Math.min(1, n));
}

/** Limita a espessura do traço (em px) a [0.5, 50]; valores inválidos viram `padrao` (2.5). */
export function normalizarEspessura(valor: unknown, padrao = 2.5): number {
  const n = numeroOuNulo(valor);
  if (n === null) return padrao;
  const arredondado = Math.round(n * 10) / 10;
  return Math.max(0.5, Math.min(50, arredondado));
}

/** Lista de cores válidas e sem repetição, na ordem recebida. */
export function coresUnicas(cores: unknown): string[] {
  if (!Array.isArray(cores)) return [];
  const vistas = new Set<string>();
  for (const c of cores) {
    const n = normalizarCor(c);
    if (n && n !== 'none') vistas.add(n);
  }
  return [...vistas];
}

export function escaparHtml(texto: unknown): string {
  return String(texto ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>
  )[c]);
}
