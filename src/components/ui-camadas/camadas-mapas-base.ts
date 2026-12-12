/* ====================================================
   UI Camadas - Seletor de Mapas Base (Basemaps)
   Renderização e gerenciamento da grade de mapas base
   ==================================================== */

import { MapaBaseItem } from './tipos';
import { ICONES } from './camadas-icones';
import { escapeHtml, sanitizarUrlImagem } from './camadas-utils';

export const MAPAS_BASE_PADRAO: MapaBaseItem[] = [
  {
    id: 'none',
    nome: 'Sem Mapa',
    descricao: 'Tela CAD neutra com grade quadriculada'
  },
  {
    id: 'google_satelite_puro',
    nome: 'Google Puro',
    descricao: 'Satélite limpo sem ruas ou rótulos'
  },
  {
    id: 'google_satelite',
    nome: 'Google Híbrido',
    descricao: 'Satélite com nomes de ruas e divisas'
  },
  {
    id: 'satelite',
    nome: 'Esri Satélite',
    descricao: 'Imagens orbitais de alta resolução'
  },
  {
    id: 'osm',
    nome: 'OpenStreetMap',
    descricao: 'Mapa viário e urbano colaborativo'
  },
  {
    id: 'topografia',
    nome: 'Topografia',
    descricao: 'Curvas de nível e relevo sombreado'
  },
  {
    id: 'dark',
    nome: 'Dark Canvas',
    descricao: 'Mapa escuro de alto contraste para CAD'
  }
];

/** Nome do mapa base ativo, para o cabeçalho da seção (vazio se o id não existir na lista). */
export function nomeDoMapaBase(mapasBase: MapaBaseItem[], id: string): string {
  const item = Array.isArray(mapasBase) ? mapasBase.find((m) => m.id === id) : undefined;
  return item && typeof item.nome === 'string' ? item.nome : '';
}

export function renderizarGridMapasBase(
  mapasBase: MapaBaseItem[] = MAPAS_BASE_PADRAO,
  mapaBaseAtivo: string = 'satelite',
  recolhido: boolean = false
): string {
  if (!mapasBase || mapasBase.length === 0) return '';

  const cardsHtml = mapasBase
    .map((item) => {
      const isAtivo = mapaBaseAtivo === item.id;
      const safeId = escapeHtml(item.id);
      const safeNome = escapeHtml(item.nome);
      const safeDesc = escapeHtml(item.descricao || item.nome);

      let previewHtml = '';
      const urlSegura = sanitizarUrlImagem(item.thumbnailUrl);
      if (urlSegura) {
        previewHtml = `<img class="ui-basemap-preview" src="${escapeHtml(urlSegura)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-basemap-thumb />`;
      } else {
        previewHtml = `<div class="ui-basemap-preview-none">${ICONES.gradeCad}</div>`;
      }

      return `
        <div class="ui-basemap-card ${isAtivo ? 'active' : ''}" part="mapa-base-card" data-basemap-id="${safeId}" role="button" tabindex="0" aria-pressed="${isAtivo}" title="${safeDesc}">
          ${previewHtml}
          <span>${safeNome}</span>
        </div>
      `;
    })
    .join('');

  return `
    <div class="ui-basemap-section ${recolhido ? 'recolhido' : ''}" part="mapas-base">
      <button type="button" class="ui-basemap-toggle" data-basemap-toggle="alternar" aria-expanded="${!recolhido}" aria-controls="ui-basemap-grid" title="${recolhido ? 'Mostrar mapas base' : 'Recolher mapas base'}">
        <span class="ui-basemap-title">Mapa Base</span>
        <span class="ui-basemap-atual" data-basemap-atual>${escapeHtml(nomeDoMapaBase(mapasBase, mapaBaseAtivo))}</span>
        <span class="ui-chevron-icon ${recolhido ? '' : 'open'}">${ICONES.chevronDir}</span>
      </button>
      ${
        recolhido
          ? ''
          : `<div class="ui-basemap-grid" id="ui-basemap-grid">
        ${cardsHtml}
      </div>`
      }
    </div>
  `;
}
