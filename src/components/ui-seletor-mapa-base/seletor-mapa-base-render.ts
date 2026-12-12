/* ====================================================
   UI Seletor de Mapa Base - Renderização Segura e Ícones
   ==================================================== */

import { alternarPart } from '../../core/parts';
import { higienizarSvg } from '../../core/svg-seguro';
import type { MapaBaseItem } from './tipos';
import { urlMiniatura, type TileXYZ } from './seletor-mapa-base-util';

export const ICONE_GLOBO = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>`;

export const ICONE_CHEVRON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`;

export const ICONE_CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;

export const ICONE_CAD = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="3" y1="15" x2="21" y2="15"></line><line x1="9" y1="3" x2="9" y2="21"></line><line x1="15" y1="3" x2="15" y2="21"></line></svg>`;

const svgModeloCache = new Map<string, SVGSVGElement>();

/** Clona um SVG estático interno sem re-parsear HTML a cada item. */
export function criarSvgInterno(codigo: string): SVGSVGElement | null {
  if (typeof document === 'undefined') return null;
  let cached = svgModeloCache.get(codigo);
  if (!cached) {
    const parsed = higienizarSvg(codigo);
    if (!parsed) return null;
    cached = parsed;
    svgModeloCache.set(codigo, cached);
  }
  return cached.cloneNode(true) as SVGSVGElement;
}

/** Cria o elemento de ícone fallback (sanitizando `icone` externo se fornecido). */
export function criarIconeFallback(
  classe: string,
  iconeExterno: string | undefined,
  iconePadrao: string
): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = classe;
  const svg = (iconeExterno ? higienizarSvg(iconeExterno) : null) ?? criarSvgInterno(iconePadrao);
  if (svg) span.appendChild(svg);
  return span;
}

/** Cria a miniatura do botão gatilho (imagem ou fallback seguro). */
export function construirMiniaturaGatilho(
  ativo: MapaBaseItem | undefined,
  tile: TileXYZ
): HTMLElement {
  if (!ativo) {
    return criarIconeFallback('ui-basemap-thumb-mini fallback', undefined, ICONE_GLOBO);
  }

  const miniatura = urlMiniatura(ativo, tile);
  if (miniatura) {
    const img = document.createElement('img');
    img.className = 'ui-basemap-thumb-mini';
    img.src = miniatura;
    img.alt = '';
    img.setAttribute('referrerpolicy', 'no-referrer');
    img.setAttribute('decoding', 'async');
    return img;
  }

  return criarIconeFallback('ui-basemap-thumb-mini fallback', ativo.icone, ICONE_CAD);
}

/** Constrói um item da lista de mapas base usando DOM seguro (sem innerHTML). */
export function construirItemLista(
  item: MapaBaseItem,
  isAtivo: boolean,
  tabIndex: number,
  miniaturasLiberadas: boolean,
  tile: TileXYZ
): HTMLDivElement {
  const row = document.createElement('div');
  row.className = isAtivo ? 'ui-basemap-item active' : 'ui-basemap-item';
  row.setAttribute('data-id', item.id);
  row.setAttribute('role', 'option');
  row.setAttribute('aria-selected', String(isAtivo));
  row.setAttribute('tabindex', String(tabIndex));
  row.setAttribute('part', 'item');
  if (isAtivo) alternarPart(row, 'item-ativo', true);

  const miniatura = miniaturasLiberadas ? urlMiniatura(item, tile) : null;
  const reservado = !miniaturasLiberadas && !!(item.thumbnailUrl || item.tileUrl);

  if (reservado) {
    const placeholder = document.createElement('span');
    placeholder.className = 'ui-basemap-item-preview pendente';
    placeholder.setAttribute('aria-hidden', 'true');
    row.appendChild(placeholder);
  } else if (miniatura) {
    const img = document.createElement('img');
    img.className = 'ui-basemap-item-preview';
    img.src = miniatura;
    img.alt = '';
    img.setAttribute('loading', 'lazy');
    img.setAttribute('referrerpolicy', 'no-referrer');
    img.setAttribute('decoding', 'async');
    row.appendChild(img);
  } else {
    const none = document.createElement('div');
    none.className = 'ui-basemap-item-preview-none';
    const svg = (item.icone ? higienizarSvg(item.icone) : null) ?? criarSvgInterno(ICONE_CAD);
    if (svg) none.appendChild(svg);
    row.appendChild(none);
  }

  const info = document.createElement('div');
  info.className = 'ui-basemap-item-info';

  const nome = document.createElement('span');
  nome.className = 'ui-basemap-item-nome';
  nome.textContent = item.nome;
  info.appendChild(nome);

  if (item.descricao) {
    const desc = document.createElement('span');
    desc.className = 'ui-basemap-item-desc';
    desc.textContent = item.descricao;
    info.appendChild(desc);
  }

  row.appendChild(info);

  const check = document.createElement('span');
  check.className = 'ui-basemap-item-check';
  const checkSvg = criarSvgInterno(ICONE_CHECK);
  if (checkSvg) check.appendChild(checkSvg);
  row.appendChild(check);

  return row;
}

/** Normaliza e valida um array de itens de mapa base contra entradas hostis. */
export function normalizarMapasBase(novosMapas: MapaBaseItem[]): MapaBaseItem[] {
  const resultado: MapaBaseItem[] = [];
  for (const item of novosMapas) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.id !== 'string' || !item.id.trim()) continue;
    resultado.push({
      id: item.id,
      nome: typeof item.nome === 'string' && item.nome.trim() ? item.nome : item.id,
      descricao: typeof item.descricao === 'string' ? item.descricao : undefined,
      thumbnailUrl: typeof item.thumbnailUrl === 'string' ? item.thumbnailUrl : undefined,
      tileUrl: typeof item.tileUrl === 'string' ? item.tileUrl : undefined,
      icone: typeof item.icone === 'string' ? item.icone : undefined
    });
  }
  return resultado;
}
