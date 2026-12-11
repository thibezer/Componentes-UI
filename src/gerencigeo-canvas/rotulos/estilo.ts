import type { EstiloFeicao } from '../feature_types';
import type { EstiloRotulo, PosicaoRotulo } from './tipos';

/** Padrão estilo mapa: texto escuro com contorno claro (legível sobre satélite e sobre fundo claro). */
const PADRAO: EstiloRotulo = {
  tamanhoPx: 12,
  familia: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  peso: '500',
  cor: '#1a1a1a',
  corHalo: '#ffffff',
  larguraHaloPx: 3,
  posicao: 'auto',
  prioridade: 0,
  zoomMin: 0,
  alinharALinha: true
};

const POSICOES: ReadonlySet<string> = new Set(['auto', 'centro', 'acima', 'abaixo', 'esquerda', 'direita']);
/** Cores aceitas: hex, rgb/hsl ou nome (nada de `url(` ou `;` que vá parar numa propriedade do canvas). */
const COR_SEGURA = /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([0-9.,%\s/-]+\)|[a-z]{3,30})$/i;

const cor = (v: unknown, padrao: string): string => (typeof v === 'string' && COR_SEGURA.test(v.trim()) ? v.trim() : padrao);
const numero = (v: unknown, padrao: number, min: number, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : padrao;

/** Estilo do rótulo de uma feição: o que o consumidor definiu, validado, sobre o padrão. Entrada hostil cai no padrão. */
export function estiloRotuloDe(e: EstiloFeicao | undefined): EstiloRotulo {
  if (!e) return PADRAO;
  const posicao = typeof e.posicaoRotulo === 'string' && POSICOES.has(e.posicaoRotulo) ? (e.posicaoRotulo as PosicaoRotulo) : PADRAO.posicao;
  return {
    tamanhoPx: numero(e.tamanhoRotulo, PADRAO.tamanhoPx, 6, 72),
    familia: PADRAO.familia,
    peso: PADRAO.peso,
    cor: cor(e.corRotulo, PADRAO.cor),
    corHalo: cor(e.corHaloRotulo, PADRAO.corHalo),
    larguraHaloPx: numero(e.larguraHaloRotulo, PADRAO.larguraHaloPx, 0, 12),
    posicao,
    prioridade: numero(e.prioridadeRotulo, PADRAO.prioridade, -1000, 1000),
    zoomMin: numero(e.zoomMinRotulo, PADRAO.zoomMin, 0, 30),
    alinharALinha: e.alinharRotuloALinha !== false
  };
}

export const fonteDoRotulo = (e: EstiloRotulo): string => `${e.peso} ${e.tamanhoPx}px ${e.familia}`;
