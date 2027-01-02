/*
 * Sanitização segura de texto e cores CSS (L1, puro, sem DOM).
 * Fonte única compartilhada entre núcleo L2 (`gerencigeo-canvas`), componentes L3 e L4.
 */

const MAPA_ESCAPE_HTML: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

/** Escapa caracteres especiais HTML/SVG para evitar injeção de markup. */
export function escaparHtml(texto: unknown): string {
  return String(texto ?? '').replace(/[&<>"']/g, (c) => MAPA_ESCAPE_HTML[c]);
}

const COR_SEGURA = /^(?:#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(?:rgb|hsl)a?\(\s*[0-9.,%\s/deg-]+\)|[a-z]{3,30})$/i;

/**
 * Valida uma cor CSS (hex `#rgb`/`#rrggbb`/`#rrggbbaa`, `rgb/hsl/rgba/hsla(...)` ou nome simples).
 * Qualquer entrada fora desses formatos seguros retorna `padrao`.
 */
export function corSegura(cor: string | null | undefined, padrao: string): string {
  if (typeof cor !== 'string') return padrao;
  const v = cor.trim();
  return COR_SEGURA.test(v) ? v : padrao;
}
