import estilos from './ui-area-texto.css?inline';
import { ATRIBUTOS_OBSERVADOS_CAMPO_BASE } from '../../core/campo-texto-base';

export const ATRIBUTOS_OBSERVADOS_AREA_TEXTO = [
  ...ATRIBUTOS_OBSERVADOS_CAMPO_BASE,
  'linhas',
  'linhas-max',
  'auto-altura',
  'redimensionar',
  'contador'
];

export function criarTemplateAreaTexto(): string {
  return `
    <style>${estilos}</style>
    <div class="ui-area-texto__container">
      <label class="ui-area-texto__label" part="rotulo" style="display: none;"></label>
      <div class="ui-area-texto__wrapper" part="campo">
        <textarea class="ui-area-texto__input" part="input" rows="4"></textarea>
      </div>
    </div>
    <div class="ui-area-texto__rodape" part="rodape">
      <div class="ui-area-texto__helper" part="ajuda" style="display: none;"></div>
      <span class="ui-area-texto__contador" part="contador" aria-hidden="true" hidden></span>
    </div>
    <span class="ui-area-texto__anuncio" role="status" aria-live="polite"></span>
    <span class="ui-area-texto__anuncio-erro" role="status" aria-live="polite"></span>
  `;
}
