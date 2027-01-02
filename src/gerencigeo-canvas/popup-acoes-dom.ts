/* Renderização e ligação de eventos dos botões de ação dentro de popups Leaflet. */

import { escaparHtml } from '../core/texto-seguro';
import type { PopupAcaoCAD } from './types';

/**
 * Gera o HTML dos botões de ação customizados para o rodapé do popup.
 */
export const renderPopupAcoesHtml = (
  acoes: PopupAcaoCAD[] | undefined | null,
  elementoId: string | number
): string => {
  if (!acoes || !Array.isArray(acoes) || acoes.length === 0) return '';
  const btns = acoes.map((a) => {
    const variante = a.variante || 'secondary';
    return `<button type="button" class="ui-popup-btn ui-popup-btn-${escaparHtml(variante)}" data-acao-id="${escaparHtml(a.id)}" data-elemento-id="${escaparHtml(String(elementoId))}">${escaparHtml(a.rotulo)}</button>`;
  }).join('');
  return `<div class="ui-popup-actions-footer">${btns}</div>`;
};

/**
 * Associa os eventos de clique nos botões de ação renderizados dentro do popup do Leaflet.
 */
export const bindPopupAcoesEvents = (
  popup: any,
  elemento: any,
  context: { onPopupAcao?: (acaoId: string, elementoId: string | number, elemento: any) => void },
  sourceLayer?: any
): void => {
  const popupEl = popup?.getElement ? popup.getElement() : null;
  if (!popupEl) return;
  const btns = popupEl.querySelectorAll('.ui-popup-btn');
  btns.forEach((btn: Element) => {
    (btn as HTMLElement).onclick = (evt: MouseEvent) => {
      evt.preventDefault();
      evt.stopPropagation();
      const acaoId = (btn as HTMLElement).getAttribute('data-acao-id');
      const elementoId = (btn as HTMLElement).getAttribute('data-elemento-id') ?? elemento?.id;
      if (acaoId && elementoId !== undefined && elementoId !== null) {
        if (context.onPopupAcao) {
          context.onPopupAcao(acaoId, elementoId, elemento);
        }
        if (sourceLayer && typeof sourceLayer.closePopup === 'function') {
          sourceLayer.closePopup();
        } else if (popup._map && typeof popup._map.closePopup === 'function') {
          popup._map.closePopup();
        }
      }
    };
  });
};
