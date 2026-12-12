import estilos from './ui-switch.css?inline';
import { ListenerBag } from '../../core/listener-bag';
import { definirCustomElement } from '../../core/ssr-safe';
import { FormAssociatedElement } from '../../core/form-associated-element';
import { gerarIdUnico, cliqueVeioDeRotuloExterno } from '../../core/acessibilidade';
import { sincronizarRotuloControle } from '../../core/rotulo-controle';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento } from '../../core/degrade';

const HTML_INTERNO_SWITCH = `
  <div class="ui-switch" part="base" tabindex="0" role="switch" aria-checked="false">
    <span class="ui-switch__track" part="controle">
      <span class="ui-switch__thumb" part="indicador"></span>
    </span>
    <span class="ui-switch__label" part="rotulo" style="display: none;"></span>
  </div>
`;

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;

function montarShadowSwitch(shadow: ShadowRoot, cssText: string): void {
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
      _templateCache.innerHTML = HTML_INTERNO_SWITCH;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${cssText}</style>${HTML_INTERNO_SWITCH}`;
}

/**
 * Interruptor liga/desliga acessível associado a formulário (W3C FACE).
 *
 * @tag ui-switch
 *
 * @attr {boolean} ativo - Define o estado ligado do interruptor.
 * @attr {boolean} ligado - Alias HTML para `ativo`.
 * @attr {boolean} checked - Alias HTML para `ativo`.
 * @attr {boolean} disabled - Desabilita interação, validação e envio em formulários.
 * @attr {string} tamanho - Tamanho visual do interruptor (`'sm'`, `'md'` padrão ou `'lg'`).
 * @attr {string} size - Alias HTML para `tamanho`.
 * @attr {string} label - Texto do rótulo exibido ao lado do interruptor.
 * @attr {string} posicao-label - Posição do rótulo (`'direita'` padrão ou `'esquerda'`).
 * @attr {string} value - Valor enviado no `FormData` quando ligado (padrão `'on'`).
 * @attr {string} name - Nome do campo no formulário.
 * @attr {boolean} obrigatorio - Torna a ativação obrigatória para validação de formulário.
 * @attr {boolean} required - Alias HTML para `obrigatorio`.
 * @attr {string} mensagem-validacao - Mensagem personalizada exibida quando `obrigatorio` não é atendido.
 * @attr {string} aria-label - Nome acessível externo quando não há `label`.
 *
 * @prop {boolean} ativo - Estado ligado.
 * @prop {boolean} checked - Alias para `ativo`.
 * @prop {boolean} disabled - Estado desabilitado.
 * @prop {string} value - Valor do controle.
 * @prop {string} name - Nome do campo.
 *
 * @event ui-change - Disparado ao alternar o estado por interação (`{ ativo, value }`).
 * @event change - Evento nativo disparado em conjunto com `ui-change`.
 *
 * @csspart base - Contêiner interativo principal (`role="switch"`).
 * @csspart controle - Trilho visual do interruptor.
 * @csspart indicador - Botão deslizante (thumb) do interruptor.
 * @csspart rotulo - Elemento de texto do rótulo interno.
 *
 * @cssprop --ui-switch-fundo - Fundo do trilho quando desligado.
 * @cssprop --ui-switch-ativo-fundo - Fundo do trilho quando ligado.
 * @cssprop --ui-switch-indicador-fundo - Cor do indicador deslizante quando desligado.
 * @cssprop --ui-cor-primaria - Cor de destaque no foco e estado ativo.
 * @cssprop --ui-cor-borda - Cor da borda do trilho desligado.
 * @cssprop --ui-cor-texto - Cor do texto do rótulo.
 */
export class UISwitch extends FormAssociatedElement {
  static get observedAttributes() {
    return [
      'ativo',
      'ligado',
      'checked',
      'disabled',
      'tamanho',
      'size',
      'label',
      'posicao-label',
      'value',
      'name',
      'obrigatorio',
      'required',
      'mensagem-validacao',
      'aria-label',
      ...ATRIBUTOS_DEGRADE
    ];
  }

  private containerElement: HTMLDivElement;
  private labelElement: HTMLSpanElement;
  private listeners = new ListenerBag();
  private _defaultChecked: boolean = false;
  private _estadoInicialCapturado: boolean = false;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowSwitch(shadow, estilos);

    this.containerElement = shadow.querySelector('.ui-switch')!;
    this.labelElement = shadow.querySelector('.ui-switch__label')!;

    // Associação rótulo ↔ controle gerada internamente: o consumidor não gerencia IDs
    this.labelElement.id = gerarIdUnico('ui-switch-label');
  }

  connectedCallback() {
    this.listeners.cleanup();
    this.listeners.add(this.containerElement, 'click', this.handleClick);
    this.listeners.add(this.containerElement, 'keydown', this.handleKeyDown);
    this.listeners.add(this.containerElement, 'focus', this.handleFocus);
    this.listeners.add(this.containerElement, 'blur', this.handleBlur);
    this.listeners.add(this, 'click', this.handleHostClick);
    if (!this._estadoInicialCapturado) {
      this._defaultChecked = this.hasAttribute('ativo') || this.hasAttribute('ligado') || this.hasAttribute('checked');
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

  get ativo(): boolean {
    return this.hasAttribute('ativo') || this.hasAttribute('ligado') || this.hasAttribute('checked');
  }

  set ativo(val: boolean) {
    if (val) {
      this.setAttribute('ativo', '');
    } else {
      this.removeAttribute('ativo');
      this.removeAttribute('ligado');
      this.removeAttribute('checked');
    }
    this.syncState();
  }

  get checked(): boolean {
    return this.ativo;
  }

  set checked(val: boolean) {
    this.ativo = val;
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
    if (isRequired && !this.ativo) {
      const msg = this.getAttribute('mensagem-validacao') || 'Ative este interruptor para continuar.';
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
    this.ativo = !this.ativo;

    this.dispatchEvent(
      new CustomEvent('ui-change', {
        detail: {
          ativo: this.ativo,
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
    const isChecked = this.ativo;
    const isDisabled = this.disabled;
    const tamanho = this.getAttribute('tamanho') || this.getAttribute('size') || 'md';
    const labelText = this.getAttribute('label');
    const posicaoLabel = this.getAttribute('posicao-label') || 'direita';

    // Acessibilidade
    aplicarDegradeNoElemento(this, this.containerElement);
    this.containerElement.setAttribute('aria-checked', String(isChecked));

    if (isDisabled) {
      this.containerElement.classList.add('ui-switch--disabled');
      this.containerElement.setAttribute('tabindex', '-1');
      this.containerElement.setAttribute('aria-disabled', 'true');
    } else {
      this.containerElement.classList.remove('ui-switch--disabled');
      this.containerElement.setAttribute('tabindex', '0');
      this.containerElement.removeAttribute('aria-disabled');
    }

    // Classes de estado
    if (isChecked) {
      this.containerElement.classList.add('ui-switch--checked');
    } else {
      this.containerElement.classList.remove('ui-switch--checked');
    }

    // Tamanho (sm, md, lg)
    this.containerElement.classList.remove('ui-switch--sm', 'ui-switch--md', 'ui-switch--lg');
    if (['sm', 'md', 'lg'].includes(tamanho)) {
      this.containerElement.classList.add(`ui-switch--${tamanho}`);
    } else {
      this.containerElement.classList.add('ui-switch--md');
    }

    // Posição do Rótulo
    if (posicaoLabel === 'esquerda') {
      this.containerElement.classList.add('ui-switch--label-esquerda');
    } else {
      this.containerElement.classList.remove('ui-switch--label-esquerda');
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
    this.ativo = this._defaultChecked;
    this.syncState();
  }

  public formStateRestoreCallback(state: unknown, _mode: 'restore' | 'autocomplete'): void {
    if (typeof state === 'string') {
      this.ativo = state === (this.getAttribute('value') || 'on');
    } else if (typeof state === 'boolean') {
      this.ativo = state;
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
    this.containerElement.classList.add('ui-switch--foco');
  };

  private handleBlur = () => {
    this.containerElement.classList.remove('ui-switch--foco');
  };
}

/**
 * Alias de {@link UISwitch} registrado como `<ui-toggle>`.
 *
 * @tag ui-toggle
 */
export class UIToggle extends UISwitch {}

definirCustomElement('ui-switch', UISwitch);
definirCustomElement('ui-toggle', UIToggle);
