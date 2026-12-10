import estilos from './ui-campo-texto.css?inline';
import { ATRIBUTOS_OBSERVADOS_CAMPO_BASE } from '../../core/campo-texto-base';

export const ATRIBUTOS_OBSERVADOS_CAMPO_TEXTO = [
  ...ATRIBUTOS_OBSERVADOS_CAMPO_BASE,
  'tipo',
  'type',
  'pattern',
  'min',
  'max',
  'step',
  'label-flutuante',
  'alternar-senha',
  'tamanho',
  'size',
  'altura',
  'height',
  'densidade'
];

export function criarTemplateCampoTexto(): string {
  return `
    <style>${estilos}</style>
    <div class="ui-campo-texto__container">
      <label class="ui-campo-texto__label" part="rotulo" style="display: none;"></label>
      <div class="ui-campo-texto__wrapper" part="campo">
        <span class="ui-campo-texto__icone ui-campo-texto__icone--esquerda" part="icone icone-esquerda">
          <slot name="icone-esquerda"></slot>
        </span>
        <input class="ui-campo-texto__input" part="input" type="text" />
        <span class="ui-campo-texto__icone ui-campo-texto__icone--direita" part="icone icone-direita">
          <slot name="icone-direita"><span class="ui-campo-texto__icone-padrao" hidden></span></slot>
        </span>
      </div>
    </div>
    <div class="ui-campo-texto__helper" part="ajuda" style="display: none;"></div>
    <span class="ui-campo-texto__anuncio-erro" role="status" aria-live="polite"></span>
  `;
}
