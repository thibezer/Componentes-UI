import estilos from './ui-radio.css?inline';
import { RadioGrupoRegistry } from './radio-grupo-registry';
import { definirCustomElement } from '../../core/ssr-safe';
import { FormAssociatedElement } from '../../core/form-associated-element';
import { ListenerBag } from '../../core/listener-bag';
import { gerarIdUnico, cliqueVeioDeRotuloExterno } from '../../core/acessibilidade';
import { sincronizarRotuloControle } from '../../core/rotulo-controle';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento } from '../../core/degrade';

const HTML_INTERNO_RADIO = `
  <div class="ui-radio" part="base" tabindex="0" role="radio" aria-checked="false">
    <span class="ui-radio__circle" part="controle">
      <span class="ui-radio__dot" part="indicador"></span>
    </span>
    <span class="ui-radio__label" part="rotulo" style="display: none;"></span>
  </div>
`;

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;

function montarShadowRadio(shadow: ShadowRoot, cssText: string): void {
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
      _templateCache.innerHTML = HTML_INTERNO_RADIO;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${cssText}</style>${HTML_INTERNO_RADIO}`;
}

/**
 * Botão de seleção exclusiva em grupo associado a formulário (W3C FACE).
 *
 * @tag ui-radio
 *
 * @attr {boolean} marcado - Define o estado marcado do radio.
 * @attr {boolean} checked - Alias HTML para `marcado`.
 * @attr {string} name - Nome do grupo de exclusão mútua e campo no formulário.
 * @attr {string} nome - Alias HTML para `name`.
 * @attr {boolean} disabled - Desabilita interação, navegação, validação e envio em formulários.
 * @attr {string} value - Valor enviado no `FormData` quando marcado (padrão `'on'`).
 * @attr {string} label - Texto do rótulo exibido ao lado do círculo.
 * @attr {string} posicao-label - Posição do rótulo (`'direita'` padrão ou `'esquerda'`).
 * @attr {boolean} obrigatorio - Torna a seleção de ao menos um item do grupo obrigatória.
 * @attr {boolean} required - Alias HTML para `obrigatorio`.
 * @attr {string} mensagem-validacao - Mensagem personalizada exibida quando `obrigatorio` não é atendido.
 *
 * @prop {boolean} marcado - Estado marcado.
 * @prop {boolean} checked - Alias para `marcado`.
 * @prop {string} name - Nome do grupo/campo.
 * @prop {string} value - Valor do controle.
 * @prop {boolean} disabled - Estado desabilitado.
 *
 * @event ui-change - Disparado ao selecionar o radio (`{ marcado, name, value }`).
 * @event change - Evento nativo disparado em conjunto com `ui-change`.
 *
 * @csspart base - Contêiner interativo principal (`role="radio"`).
 * @csspart controle - Círculo visual externo do radio.
 * @csspart indicador - Ponto interno exibido quando marcado.
 * @csspart rotulo - Elemento de texto do rótulo interno.
 *
 * @cssprop --ui-radio-fundo - Fundo do círculo quando desmarcado.
 * @cssprop --ui-radio-ativo-fundo - Fundo do ponto interno quando marcado.
 * @cssprop --ui-cor-primaria - Cor de destaque no foco e estado ativo.
 * @cssprop --ui-cor-borda - Cor da borda do círculo desmarcado.
 * @cssprop --ui-cor-texto - Cor do texto do rótulo.
 */
export class UIRadio extends FormAssociatedElement {
  static get observedAttributes() {
    return [
      'marcado',
      'checked',
      'name',
      'nome',
      'disabled',
      'value',
      'label',
      'posicao-label',
      'obrigatorio',
      'required',
      'mensagem-validacao',
      ...ATRIBUTOS_DEGRADE
    ];
  }

  public containerElement: HTMLDivElement;
  private labelElement: HTMLSpanElement;
  private listeners = new ListenerBag();
  private _defaultChecked: boolean = false;
  private _estadoInicialCapturado: boolean = false;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowRadio(shadow, estilos);

    this.containerElement = shadow.querySelector('.ui-radio')!;
    this.labelElement = shadow.querySelector('.ui-radio__label')!;
    // Associação rótulo ↔ controle gerada internamente: o consumidor não gerencia IDs
    this.labelElement.id = gerarIdUnico('ui-radio-label');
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
      this._estadoInicialCapturado = true;
    }
    RadioGrupoRegistry.registrar(this);
    this.syncState();
    // quem já estava no grupo precisa reavaliar o tabindex (roving)
    RadioGrupoRegistry.atualizarGrupo(RadioGrupoRegistry.obterRadiosDoGrupo(this).filter((r) => r !== this));
  }

  disconnectedCallback() {
    this.listeners.cleanup();
    const restantes = RadioGrupoRegistry.obterRadiosDoGrupo(this).filter((r) => r !== this && r.isConnected);
    RadioGrupoRegistry.desregistrar(this);
    RadioGrupoRegistry.atualizarGrupo(restantes);
  }

  attributeChangedCallback(nome: string, _old: string | null, value: string | null) {
    if (nome === 'disabled' && value === null && !this.closest('fieldset[disabled]')) {
      this._formDisabled = false;
    }
    // mudar o nome depois de conectado move o radio de grupo (setAttribute não passa pelo setter `name`)
    if ((nome === 'name' || nome === 'nome') && this.isConnected) {
      const antigos = RadioGrupoRegistry.obterRadiosDoGrupo(this).filter((r) => r !== this);
      RadioGrupoRegistry.registrar(this);
      this.syncState();
      RadioGrupoRegistry.atualizarGrupo([...antigos, ...RadioGrupoRegistry.obterRadiosDoGrupo(this).filter((r) => r !== this)]);
      return;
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
    return this.getAttribute('name') || this.getAttribute('nome') || '';
  }

  set name(val: string) {
    // o attributeChangedCallback re-registra no novo grupo
    if (val === null || val === undefined || val === '') {
      this.removeAttribute('name');
      this.removeAttribute('nome');
    } else {
      this.setAttribute('name', String(val));
    }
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
    return 'radio';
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

    const radios = RadioGrupoRegistry.obterRadiosDoGrupo(this);
    const grupoRequerido = this.required || (radios.length > 0 && radios.some(r => r.required));

    if (grupoRequerido) {
      const algumMarcado = this.marcado || (radios.length > 0 && radios.some(r => r.marcado));
      if (!algumMarcado) {
        const msg = this.getAttribute('mensagem-validacao') || 'Selecione uma opção.';
        this.internals.setValidity({ valueMissing: true }, msg, this.containerElement);
        return;
      }
    }

    this.internals.setValidity({});
  }

  public override focus(options?: FocusOptions): void {
    this.containerElement.focus(options);
  }

  public selecionar() {
    if (this.disabled || this.marcado) return;

    this.marcado = true;
    RadioGrupoRegistry.desmarcarOutros(this);

    this.dispatchEvent(
      new CustomEvent('ui-change', {
        detail: {
          marcado: true,
          name: this.name,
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

    RadioGrupoRegistry.obterRadiosDoGrupo(this).forEach(r => r.atualizarValidade());
  }

  /**
   * Roving tabindex: só um radio do grupo entra na ordem de Tab (o marcado; sem marcado, o primeiro habilitado).
   * Isolado de `syncState` para reavaliar os vizinhos sem mexer no valor/validade do formulário.
   */
  public atualizarTabindex(): void {
    if (this.disabled) {
      this.containerElement.setAttribute('tabindex', '-1');
      return;
    }
    const radios = RadioGrupoRegistry.obterRadiosDoGrupo(this).filter((r) => r.isConnected || r === this);
    if (radios.length === 0) {
      this.containerElement.setAttribute('tabindex', '0');
      return;
    }
    if (radios.some((r) => r.marcado)) {
      this.containerElement.setAttribute('tabindex', this.marcado ? '0' : '-1');
    } else {
      // ninguém marcado: o primeiro radio HABILITADO entra na ordem de Tab
      const primeiro = radios.find((r) => !r.disabled);
      this.containerElement.setAttribute('tabindex', primeiro === this ? '0' : '-1');
    }
  }

  public syncState() {
    aplicarDegradeNoElemento(this, this.containerElement);
    const isChecked = this.marcado;
    const isDisabled = this.disabled;
    const labelText = this.getAttribute('label');
    const posicaoLabel = this.getAttribute('posicao-label') || 'direita';

    this.containerElement.setAttribute('aria-checked', String(isChecked));

    this.atualizarTabindex();
    if (isDisabled) {
      this.containerElement.classList.add('ui-radio--disabled');
      this.containerElement.setAttribute('aria-disabled', 'true');
    } else {
      this.containerElement.classList.remove('ui-radio--disabled');
      this.containerElement.removeAttribute('aria-disabled');
    }

    if (isChecked) {
      this.containerElement.classList.add('ui-radio--checked');
    } else {
      this.containerElement.classList.remove('ui-radio--checked');
    }

    if (posicaoLabel === 'esquerda') {
      this.containerElement.classList.add('ui-radio--label-esquerda');
    } else {
      this.containerElement.classList.remove('ui-radio--label-esquerda');
    }

    // Rótulo (visível via atributo `label` ou externo via aria-label / <label for> / <label> envolvente)
    sincronizarRotuloControle({
      host: this,
      internals: this.internals,
      controle: this.containerElement,
      rotulo: this.labelElement,
      texto: labelText
    });

    if (isChecked) {
      this.internals.setFormValue(this.getAttribute('value') || 'on');
    } else {
      this.internals.setFormValue(null);
    }

    this.atualizarValidade();
  }

  // === Ciclo de Vida Form-Associated Custom Elements (W3C FACE) ===
  public formResetCallback(): void {
    this.marcado = this._defaultChecked;
    if (this._defaultChecked) {
      this.internals.setFormValue(this.getAttribute('value') || 'on');
    } else {
      this.internals.setFormValue(null);
    }
    this.atualizarValidade();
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
    if (this.disabled) return;
    this.selecionar();
    this.containerElement.focus();
  };

  private handleHostClick = (e: MouseEvent) => {
    if (this.disabled) return;
    // Clique em <label> externo associado ao host: seleciona como um radio nativo
    if (cliqueVeioDeRotuloExterno(this, e)) {
      this.selecionar();
      this.containerElement.focus();
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      this.selecionar();
    } else {
      RadioGrupoRegistry.tratarNavegacaoTeclado(e, this);
    }
  };

  private handleFocus = () => {
    this.containerElement.classList.add('ui-radio--foco');
  };

  private handleBlur = () => {
    this.containerElement.classList.remove('ui-radio--foco');
  };
}

definirCustomElement('ui-radio', UIRadio);

export * from './radio-grupo-registry';
