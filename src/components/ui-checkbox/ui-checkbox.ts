import estilos from './ui-checkbox.css?inline';
import { ListenerBag } from '../../core/listener-bag';
import { definirCustomElement } from '../../core/ssr-safe';
import { FormAssociatedElement } from '../../core/form-associated-element';
import { gerarIdUnico, cliqueVeioDeRotuloExterno } from '../../core/acessibilidade';
import { sincronizarRotuloControle } from '../../core/rotulo-controle';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento } from '../../core/degrade';

type EstadoMarca = 'none' | 'checked' | 'indeterminate';

const SVG_NS = 'http://www.w3.org/2000/svg';

const HTML_INTERNO_CHECKBOX = `
  <div class="ui-checkbox" part="base" tabindex="0" role="checkbox" aria-checked="false">
    <span class="ui-checkbox__box" part="controle">
      <span class="ui-checkbox__mark" part="indicador"></span>
    </span>
    <span class="ui-checkbox__label" part="rotulo" style="display: none;"></span>
  </div>
`;

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;

function montarShadowCheckbox(shadow: ShadowRoot, cssText: string): void {
  const suportaAdopted =
    typeof CSSStyleSheet !== 'undefined' &&
    'adoptedStyleSheets' in shadow &&
    typeof CSSStyleSheet.prototype.replaceSync === 'function';

  if (suportaAdopted && typeof document !== 'undefined') {
    if (!_sheetCache) {
      _sheetCache = new CSSStyleSheet();
      _sheetCache.replaceSync(cssText);
    }
    if (!_templateCache) {
      _templateCache = document.createElement('template');
      _templateCache.innerHTML = HTML_INTERNO_CHECKBOX;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${cssText}</style>${HTML_INTERNO_CHECKBOX}`;
}

function criarSvgMarca(tipo: 'checked' | 'indeterminate'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');

  if (tipo === 'indeterminate') {
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', '5');
    line.setAttribute('y1', '12');
    line.setAttribute('x2', '19');
    line.setAttribute('y2', '12');
    svg.appendChild(line);
  } else {
    const polyline = document.createElementNS(SVG_NS, 'polyline');
    polyline.setAttribute('points', '20 6 9 17 4 12');
    svg.appendChild(polyline);
  }

  return svg;
}

/**
 * Caixa de seleção booleana ou indeterminada associada a formulário (W3C FACE).
 *
 * @tag ui-checkbox
 *
 * @attr {boolean} marcado - Define o estado marcado do checkbox.
 * @attr {boolean} checked - Alias HTML para `marcado`.
 * @attr {boolean} indeterminado - Define o estado visual/acessível indeterminado (`aria-checked="mixed"`).
 * @attr {boolean} indeterminate - Alias HTML para `indeterminado`.
 * @attr {boolean} disabled - Desabilita interação, validação e envio em formulários.
 * @attr {string} formato - Formato visual da caixa (`squarecircle` / `squircle`).
 * @attr {string} value - Valor enviado no `FormData` quando marcado (padrão `'on'`).
 * @attr {string} label - Texto do rótulo exibido ao lado da caixa.
 * @attr {string} posicao-label - Posição do rótulo (`'direita'` padrão ou `'esquerda'`).
 * @attr {string} name - Nome do campo no formulário.
 * @attr {boolean} obrigatorio - Torna a marcação obrigatória para validação de formulário.
 * @attr {boolean} required - Alias HTML para `obrigatorio`.
 * @attr {string} mensagem-validacao - Mensagem personalizada exibida quando `obrigatorio` não é atendido.
 *
 * @prop {boolean} marcado - Estado marcado.
 * @prop {boolean} checked - Alias para `marcado`.
 * @prop {boolean} indeterminado - Estado indeterminado.
 * @prop {boolean} disabled - Estado desabilitado.
 * @prop {string} value - Valor do controle.
 * @prop {string} name - Nome do campo.
 *
 * @event ui-change - Disparado ao alternar o estado por interação (`{ marcado, indeterminado, value }`).
 * @event change - Evento nativo disparado em conjunto com `ui-change`.
 *
 * @csspart base - Contêiner interativo principal (`role="checkbox"`).
 * @csspart controle - Caixa visual do checkbox.
 * @csspart indicador - Contêiner da marca visual (check ou traço indeterminado).
 * @csspart rotulo - Elemento de texto do rótulo interno.
 *
 * @cssprop --ui-checkbox-fundo - Fundo da caixa quando desmarcada.
 * @cssprop --ui-checkbox-ativo-fundo - Fundo da caixa quando marcada/indeterminada.
 * @cssprop --ui-cor-primaria - Cor de destaque no foco e estado ativo.
 * @cssprop --ui-cor-borda - Cor da borda da caixa desmarcada.
 * @cssprop --ui-cor-texto - Cor do texto do rótulo.
 * @cssprop --ui-raio-sm - Raio da borda da caixa.
 */
export class UICheckbox extends FormAssociatedElement {
  static get observedAttributes() {
    return [
      'marcado',
      'checked',
      'indeterminado',
      'indeterminate',
      'disabled',
      'formato',
      'value',
      'label',
      'posicao-label',
      'name',
      'obrigatorio',
      'required',
      'mensagem-validacao',
      ...ATRIBUTOS_DEGRADE
    ];
  }

  private containerElement: HTMLDivElement;
  private markElement: HTMLSpanElement;
  private labelElement: HTMLSpanElement;
  private listeners = new ListenerBag();
  private _defaultChecked: boolean = false;
  private _defaultIndeterminate: boolean = false;
  private _estadoInicialCapturado: boolean = false;
  private _estadoMarcaAtual: EstadoMarca = 'none';

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowCheckbox(shadow, estilos);

    this.containerElement = shadow.querySelector('.ui-checkbox')!;
    this.markElement = shadow.querySelector('.ui-checkbox__mark')!;
    this.labelElement = shadow.querySelector('.ui-checkbox__label')!;
    // Associação rótulo ↔ controle gerada internamente: o consumidor não gerencia IDs
    this.labelElement.id = gerarIdUnico('ui-checkbox-label');
  }

  connectedCallback() {
    this.listeners.cleanup();
    this.listeners.add(this.containerElement, 'click', this.handleClick);
    this.listeners.add(this.containerElement, 'keydown', this.handleKeyDown);
    this.listeners.add(this.containerElement, 'focus', this.handleFocus);
    this.listeners.add(this.containerElement, 'blur', this.handleBlur);
    this.listeners.add(this, 'click', this.handleHostClick);
    if (!this._estadoInicialCapturado) {
      this._defaultChecked = this.hasAttribute('marcado') || this.hasAttribute('checked');
      this._defaultIndeterminate = this.hasAttribute('indeterminado') || this.hasAttribute('indeterminate');
      this._estadoInicialCapturado = true;
    }
    this.syncState();
  }

  disconnectedCallback() {
    this.listeners.cleanup();
  }

  attributeChangedCallback(name: string, _old: string | null, value: string | null) {
    if (name === 'disabled' && value === null && !this.closest('fieldset[disabled]')) {
      this._formDisabled = false;
    }
    this.syncState();
  }

  get marcado(): boolean {
    return this.hasAttribute('marcado') || this.hasAttribute('checked');
  }

  set marcado(val: boolean) {
    if (val) {
      this.setAttribute('marcado', '');
    } else {
      this.removeAttribute('marcado');
      this.removeAttribute('checked');
    }
    this.syncState();
  }

  get checked(): boolean {
    return this.marcado;
  }

  set checked(val: boolean) {
    this.marcado = val;
  }

  get value(): string {
    return this.getAttribute('value') || 'on';
  }

  set value(val: string) {
    if (val === null || val === undefined) {
      this.removeAttribute('value');
    } else {
      this.setAttribute('value', String(val));
    }
    this.syncState();
  }

  get name(): string {
    return this.getAttribute('name') || '';
  }

  set name(val: string) {
    if (val === null || val === undefined) {
      this.removeAttribute('name');
    } else {
      this.setAttribute('name', String(val));
    }
    this.syncState();
  }

  get indeterminado(): boolean {
    return this.hasAttribute('indeterminado') || this.hasAttribute('indeterminate');
  }

  set indeterminado(val: boolean) {
    if (val) {
      this.setAttribute('indeterminado', '');
    } else {
      this.removeAttribute('indeterminado');
      this.removeAttribute('indeterminate');
    }
    this.syncState();
  }

  get disabled(): boolean {
    return this.hasAttribute('disabled') || this._formDisabled;
  }

  set disabled(val: boolean) {
    if (val) {
      this.setAttribute('disabled', '');
    } else {
      this.removeAttribute('disabled');
      if (!this.closest('fieldset[disabled]')) {
        this._formDisabled = false;
      }
    }
    this.syncState();
  }

  get type(): string {
    return 'checkbox';
  }

  public atualizarValidade(): void {
    if (!this.internals || typeof this.internals.setValidity !== 'function') return;

    if (this.disabled) {
      this.internals.setValidity({});
      return;
    }

    if (this._customErrorMessage) {
      this.internals.setValidity({ customError: true }, this._customErrorMessage, this.containerElement);
      return;
    }

    const isRequired = this.hasAttribute('obrigatorio') || this.hasAttribute('required');
    if (isRequired && !this.marcado) {
      const msg = this.getAttribute('mensagem-validacao') || 'Marque esta caixa para continuar.';
      this.internals.setValidity({ valueMissing: true }, msg, this.containerElement);
      return;
    }

    this.internals.setValidity({});
  }

  /** `focus()` no host leva o foco ao controle interno (necessário para o foco de validação do formulário). */
  public override focus(options?: FocusOptions): void {
    this.containerElement.focus(options);
  }

  public alternar() {
    if (this.disabled) return;
    if (this.indeterminado) {
      this.indeterminado = false;
      this.marcado = true;
    } else {
      this.marcado = !this.marcado;
    }

    this.dispatchEvent(
      new CustomEvent('ui-change', {
        detail: {
          marcado: this.marcado,
          indeterminado: this.indeterminado,
          value: this.getAttribute('value') || ''
        },
        bubbles: true,
        composed: true,
      })
    );

    this.dispatchEvent(
      new Event('change', {
        bubbles: true,
        composed: true,
      })
    );
  }

  protected syncState() {
    aplicarDegradeNoElemento(this, this.containerElement);
    const isChecked = this.marcado;
    const isIndeterminate = this.indeterminado;
    const isDisabled = this.disabled;
    const labelText = this.getAttribute('label');
    const posicaoLabel = this.getAttribute('posicao-label') || 'direita';

    // Acessibilidade
    this.containerElement.setAttribute(
      'aria-checked',
      isIndeterminate ? 'mixed' : String(isChecked)
    );

    if (isDisabled) {
      this.containerElement.classList.add('ui-checkbox--disabled');
      this.containerElement.setAttribute('tabindex', '-1');
      this.containerElement.setAttribute('aria-disabled', 'true');
    } else {
      this.containerElement.classList.remove('ui-checkbox--disabled');
      this.containerElement.setAttribute('tabindex', '0');
      this.containerElement.removeAttribute('aria-disabled');
    }

    // Classes de estado
    if (isChecked) {
      this.containerElement.classList.add('ui-checkbox--checked');
    } else {
      this.containerElement.classList.remove('ui-checkbox--checked');
    }

    if (isIndeterminate) {
      this.containerElement.classList.add('ui-checkbox--indeterminate');
    } else {
      this.containerElement.classList.remove('ui-checkbox--indeterminate');
    }

    if (posicaoLabel === 'esquerda') {
      this.containerElement.classList.add('ui-checkbox--label-esquerda');
    } else {
      this.containerElement.classList.remove('ui-checkbox--label-esquerda');
    }

    // Marca visual (atualização cirúrgica apenas quando o estado da marca muda)
    const proximoEstadoMarca: EstadoMarca = isIndeterminate
      ? 'indeterminate'
      : isChecked
        ? 'checked'
        : 'none';

    if (proximoEstadoMarca !== this._estadoMarcaAtual) {
      this._estadoMarcaAtual = proximoEstadoMarca;
      if (proximoEstadoMarca === 'none') {
        this.markElement.replaceChildren();
      } else {
        this.markElement.replaceChildren(criarSvgMarca(proximoEstadoMarca));
      }
    }

    // Rótulo (visível via atributo `label` ou externo via aria-label / <label for> / <label> envolvente)
    sincronizarRotuloControle({
      host: this,
      internals: this.internals,
      controle: this.containerElement,
      rotulo: this.labelElement,
      texto: labelText
    });

    if (typeof this.internals?.setFormValue === 'function') {
      if (isChecked && !isDisabled) {
        this.internals.setFormValue(this.getAttribute('value') || 'on');
      } else {
        this.internals.setFormValue(null);
      }
    }

    this.atualizarValidade();
  }

  // === Ciclo de Vida Form-Associated Custom Elements (W3C FACE) ===
  public formResetCallback(): void {
    this.marcado = this._defaultChecked;
    this.indeterminado = this._defaultIndeterminate;
    this.syncState();
  }

  public formStateRestoreCallback(state: unknown, _mode: 'restore' | 'autocomplete'): void {
    if (typeof state === 'string') {
      this.marcado = state === (this.getAttribute('value') || 'on');
    } else if (typeof state === 'boolean') {
      this.marcado = state;
    }
    this.syncState();
  }

  private handleClick = (e: MouseEvent) => {
    e.preventDefault();
    this.alternar();
  };

  private handleHostClick = (e: MouseEvent) => {
    // Clique em <label> externo associado ao host: alterna como um checkbox nativo
    if (cliqueVeioDeRotuloExterno(this, e)) {
      this.alternar();
      this.containerElement.focus();
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      this.alternar();
    }
  };

  private handleFocus = () => {
    this.containerElement.classList.add('ui-checkbox--foco');
  };

  private handleBlur = () => {
    this.containerElement.classList.remove('ui-checkbox--foco');
  };
}

definirCustomElement('ui-checkbox', UICheckbox);
