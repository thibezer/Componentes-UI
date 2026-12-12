import { FormAssociatedElement } from './form-associated-element';
import { ListenerBag } from './listener-bag';
import { gerarIdUnico, obterRotuloExterno, cliqueVeioDeRotuloExterno } from './acessibilidade';
import { inteiroOuNulo } from './opcoes';
import { aplicarDegradeNoElemento, ATRIBUTOS_DEGRADE } from './degrade';
import {
  validarRestricoesCampoTexto,
  aplicarValidadeInternals,
  type RegrasValidacaoCampoTexto,
  type ResultadoValidacao
} from './form-validacao';
import { sincronizarFeedbackErro } from './campo-feedback';

/**
 * Base dos campos de texto (`<ui-campo-texto>` e `<ui-area-texto>`).
 *
 * Concentra o que é idêntico nos dois: modelo de valor (atributo `value` = valor inicial, propriedade
 * `value` = valor atual), API parecida com a do `<input>`/`<textarea>`, atributos nativos repassados ao
 * controle interno, eventos `ui-input`/`ui-change` + `input`/`change`, validação, erro/ajuda acessíveis
 * (região viva dedicada) e a exibição opcional da mensagem de validação nativa (`mostrar-validacao`).
 *
 * Cada componente fornece só o que é seu: template, `syncState` (que chama `sincronizarBase`) e extras.
 */
export type ControleTexto = HTMLInputElement | HTMLTextAreaElement;

export interface ElementosCampo<C extends ControleTexto> {
  controle: C;
  rotulo: HTMLLabelElement;
  wrapper: HTMLElement;
  ajuda: HTMLElement;
  /** Região viva (`role="status"`) sempre presente, só para anunciar o erro. */
  anuncioErro: HTMLElement;
}

/** Atributos do host repassados, sem alteração, ao controle interno. */
export const ATRIBUTOS_NATIVOS_CAMPO = [
  'autocomplete',
  'inputmode',
  'enterkeyhint',
  'spellcheck',
  'autocapitalize'
] as const;

/** Atributos observados comuns a todos os campos de texto. */
export const ATRIBUTOS_OBSERVADOS_CAMPO_BASE: readonly string[] = [
  'label',
  'placeholder',
  'value',
  'name',
  'obrigatorio',
  'required',
  'minlength',
  'min-length',
  'maxlength',
  'max-length',
  'mensagem-validacao',
  'mostrar-validacao',
  'helper-text',
  'erro',
  'mensagem-erro',
  'disabled',
  'readonly',
  'aria-label',
  ...ATRIBUTOS_NATIVOS_CAMPO,
  ...ATRIBUTOS_DEGRADE
];

export abstract class CampoTextoBase<C extends ControleTexto> extends FormAssociatedElement {
  /** Bloco BEM do componente (`ui-campo-texto` | `ui-area-texto`). */
  protected abstract readonly prefixo: string;

  protected controle!: C;
  protected rotuloEl!: HTMLLabelElement;
  protected wrapperEl!: HTMLElement;
  protected ajudaEl!: HTMLElement;
  protected anuncioErroEl!: HTMLElement;

  protected readonly listeners = new ListenerBag();
  protected _focado = false;
  protected _defaultValue = '';
  /** Texto atribuído por código/atributo que o controle nativo pode ter descartado (ex.: "abc" em `number`). */
  protected _valorBruto: string | null = null;

  private _tocado = false;
  private _envioInvalido = false;
  private _erroAnunciado = '';
  private _ultimoResultado: ResultadoValidacao = { valido: true, flags: {}, mensagem: '' };

  /** Liga os elementos do template e gera a associação rótulo ↔ controle (o consumidor não gerencia IDs). */
  protected registrarElementos(e: ElementosCampo<C>, prefixoId: string): void {
    this.controle = e.controle;
    this.rotuloEl = e.rotulo;
    this.wrapperEl = e.wrapper;
    this.ajudaEl = e.ajuda;
    this.anuncioErroEl = e.anuncioErro;

    const id = gerarIdUnico(prefixoId);
    e.controle.id = id;
    e.rotulo.htmlFor = id;
    e.ajuda.id = `${id}-ajuda`;
  }

  // === Ciclo de vida ===
  /** Ouvintes extras do componente concreto (registrados no `ListenerBag` já limpo). */
  protected aoConectar(): void {}
  protected aoDesconectar(): void {}
  /** Chamado quando o controle ganha/perde o foco, antes da sincronização. */
  protected aoMudarFoco(_focado: boolean): void {}
  /** Regras de validação específicas do componente (tipo, min/max/step, pattern). */
  protected regrasExtras(): Partial<RegrasValidacaoCampoTexto> {
    return {};
  }

  connectedCallback() {
    this.listeners.cleanup();
    const c = this.controle;
    this.listeners.add(c, 'input', this.handleInput);
    this.listeners.add(c, 'change', this.handleChange);
    this.listeners.add(c, 'focus', this.handleFocus);
    this.listeners.add(c, 'blur', this.handleBlur);
    this.listeners.add(this, 'click', this.handleHostClick);
    this.listeners.add(this, 'invalid', this.handleInvalid);
    this.aoConectar();

    this._defaultValue = this.getAttribute('value') ?? '';
    if (this.hasAttribute('value') && !c.value) {
      this.gravarValorNoControle(this._defaultValue);
    }
    this.syncState();
  }

  disconnectedCallback() {
    this.listeners.cleanup();
    this.aoDesconectar();
  }

  attributeChangedCallback(name: string, _antigo: string | null, valor: string | null) {
    if (!this.controle) return;
    if (name === 'value') {
      this._defaultValue = valor ?? '';
      if (valor !== this.controle.value && !this._focado) this.gravarValorNoControle(valor ?? '');
    }
    this.syncState();
  }

  // === Foco ===
  public override focus(options?: FocusOptions) {
    this.controle.focus(options);
  }

  public override blur() {
    this.controle.blur();
  }

  // === Valor ===
  get value(): string {
    return this.controle ? this.controle.value : (this.getAttribute('value') ?? '');
  }

  set value(val: string) {
    const texto = val === null || val === undefined ? '' : String(val);
    this.gravarValorNoControle(texto);
    this.syncState();
  }

  /**
   * Escreve o valor no controle nativo sem nunca lançar. Alguns tipos (ex.: `file`) só aceitam string vazia
   * por código e lançam `InvalidStateError`; nesse caso o texto fica só como valor bruto (a validação o acusa).
   */
  private gravarValorNoControle(texto: string): void {
    this._valorBruto = texto;
    try {
      this.controle.value = texto;
    } catch {
      // Valor que o controle nativo não aceita
    }
  }

  /** Valor inicial (atributo `value`); é para ele que `form.reset()` volta. */
  get defaultValue(): string {
    return this.getAttribute('value') ?? '';
  }

  set defaultValue(val: string) {
    this.setAttribute('value', val === null || val === undefined ? '' : String(val));
  }

  // === Propriedades espelhadas dos atributos ===
  get name(): string {
    return this.getAttribute('name') || '';
  }

  set name(val: string) {
    this.setAttribute('name', val);
  }

  get disabled(): boolean {
    return this.hasAttribute('disabled') || this._formDisabled;
  }

  set disabled(val: boolean) {
    if (val) this.setAttribute('disabled', '');
    else this.removeAttribute('disabled');
  }

  get readOnly(): boolean {
    return this.hasAttribute('readonly');
  }

  set readOnly(val: boolean) {
    if (val) this.setAttribute('readonly', '');
    else this.removeAttribute('readonly');
  }

  get placeholder(): string {
    return this.getAttribute('placeholder') ?? '';
  }

  set placeholder(val: string) {
    this.setAttribute('placeholder', val === null || val === undefined ? '' : String(val));
  }

  get autocomplete(): string {
    return this.getAttribute('autocomplete') ?? '';
  }

  set autocomplete(val: string) {
    this.setAttribute('autocomplete', val);
  }

  get minLength(): number {
    return inteiroOuNulo(this.getAttribute('minlength') ?? this.getAttribute('min-length')) ?? -1;
  }

  set minLength(val: number) {
    if (val >= 0) this.setAttribute('minlength', String(val));
    else this.removeAttribute('minlength');
  }

  get maxLength(): number {
    return inteiroOuNulo(this.getAttribute('maxlength') ?? this.getAttribute('max-length')) ?? -1;
  }

  set maxLength(val: number) {
    if (val >= 0) this.setAttribute('maxlength', String(val));
    else this.removeAttribute('maxlength');
  }

  /** Os `<label>` externos associados ao campo (via `for`, envolvente ou `aria-labelledby`). */
  get labels(): NodeList | null {
    return this.internals?.labels ?? null;
  }

  // === Seleção (delegada ao controle; nunca lança) ===
  public select(): void {
    try {
      this.controle.select();
    } catch {
      // Controle desconectado ou implementação parcial
    }
  }

  public setSelectionRange(inicio: number, fim: number, direcao?: 'forward' | 'backward' | 'none'): void {
    try {
      this.controle.setSelectionRange(inicio, fim, direcao);
    } catch {
      // Tipos sem seleção (number, email...) ou índices inválidos
    }
  }

  get selectionStart(): number | null {
    try {
      return this.controle.selectionStart;
    } catch {
      return null;
    }
  }

  set selectionStart(val: number | null) {
    try {
      this.controle.selectionStart = val;
    } catch {
      // Tipo sem seleção
    }
  }

  get selectionEnd(): number | null {
    try {
      return this.controle.selectionEnd;
    } catch {
      return null;
    }
  }

  set selectionEnd(val: number | null) {
    try {
      this.controle.selectionEnd = val;
    } catch {
      // Tipo sem seleção
    }
  }

  // === Ciclo de vida Form-Associated Custom Elements (W3C FACE) ===
  public formResetCallback(): void {
    this._tocado = false;
    this._envioInvalido = false;
    this.gravarValorNoControle(this._defaultValue);
    this.syncState();
  }

  public formStateRestoreCallback(estado: unknown, _modo: 'restore' | 'autocomplete'): void {
    if (typeof estado === 'string') this.value = estado;
  }

  // === Validação ===
  public atualizarValidade(): void {
    const c = this.controle;
    const val = c ? c.value : '';
    const resultado = validarRestricoesCampoTexto({
      val,
      rawVal: this._valorBruto ?? val,
      badInput: Boolean(c?.validity?.badInput),
      disabled: this.disabled,
      required: this.required,
      minlength: inteiroOuNulo(this.getAttribute('minlength') ?? this.getAttribute('min-length')),
      maxlength: inteiroOuNulo(this.getAttribute('maxlength') ?? this.getAttribute('max-length')),
      customError: this._customErrorMessage,
      mensagemValidacao: this.getAttribute('mensagem-validacao'),
      ...this.regrasExtras()
    });
    this._ultimoResultado = resultado;
    aplicarValidadeInternals(this.internals, resultado, c);
  }

  // === Sincronização comum (chamada pelo syncState do componente concreto) ===
  protected sincronizarBase(): void {
    const c = this.controle;
    aplicarDegradeNoElemento(this, this.wrapperEl);
    this.sincronizarNomeAcessivel();

    const min = inteiroOuNulo(this.getAttribute('minlength') ?? this.getAttribute('min-length'));
    const max = inteiroOuNulo(this.getAttribute('maxlength') ?? this.getAttribute('max-length'));
    if (min !== null) c.minLength = min;
    else c.removeAttribute('minlength');
    if (max !== null) c.maxLength = max;
    else c.removeAttribute('maxlength');

    for (const nome of ATRIBUTOS_NATIVOS_CAMPO) {
      const valor = this.getAttribute(nome);
      if (valor !== null) c.setAttribute(nome, valor);
      else c.removeAttribute(nome);
    }
    const nome = this.getAttribute('name');
    if (nome) c.setAttribute('name', nome);
    else c.removeAttribute('name');

    const desabilitado = this.disabled;
    c.disabled = desabilitado;
    c.readOnly = this.readOnly;
    this.wrapperEl.classList.toggle(`${this.prefixo}__wrapper--disabled`, desabilitado);

    if (this.required) c.setAttribute('aria-required', 'true');
    else c.removeAttribute('aria-required');

    this.internals?.setFormValue?.(c.value);
    this.atualizarValidade();
    this.sincronizarFeedback();
  }

  /**
   * Sem o atributo `label`, o controle nativo herda o nome acessível de fora do Shadow DOM
   * (`aria-label` no host, `<label for>` ou `<label>` envolvente).
   */
  private sincronizarNomeAcessivel(): void {
    const externo = this.getAttribute('label') ? '' : obterRotuloExterno(this, this.internals);
    if (externo) this.controle.setAttribute('aria-label', externo);
    else this.controle.removeAttribute('aria-label');
  }

  private sincronizarFeedback(): void {
    const resultado = this._ultimoResultado;
    const mostrarNativa =
      this.hasAttribute('mostrar-validacao') && (this._tocado || this._envioInvalido) && !resultado.valido;
    const temErro = this.hasAttribute('erro') || this.hasAttribute('mensagem-erro') || mostrarNativa;
    const mensagem = this.getAttribute('mensagem-erro') || (mostrarNativa ? resultado.mensagem : null);

    sincronizarFeedbackErro(
      this.wrapperEl,
      this.controle,
      this.ajudaEl,
      temErro,
      mensagem,
      this.getAttribute('helper-text'),
      this.prefixo
    );
    // Só referencia a ajuda quando ela está visível
    if (this.ajudaEl.style.display === 'none') this.controle.removeAttribute('aria-describedby');
    else this.controle.setAttribute('aria-describedby', this.ajudaEl.id);

    // A região viva dedicada anuncia o erro só quando a mensagem muda (não a cada tecla)
    const anunciar = temErro && mensagem ? mensagem : '';
    if (anunciar !== this._erroAnunciado) {
      this._erroAnunciado = anunciar;
      this.anuncioErroEl.textContent = anunciar;
    }
  }

  // === Eventos ===
  private emitirEdicao(nomeUi: 'ui-input' | 'ui-change', nomeNativo: 'input' | 'change', valor: string, origem: Event) {
    this.dispatchEvent(new CustomEvent(nomeUi, { detail: { value: valor }, bubbles: true, composed: true }));

    const opcoes = { bubbles: true, composed: true };
    const nativo =
      nomeNativo === 'input' && typeof InputEvent === 'function' && origem instanceof InputEvent
        ? new InputEvent('input', {
            ...opcoes,
            data: origem.data,
            inputType: origem.inputType,
            isComposing: origem.isComposing
          })
        : new Event(nomeNativo, opcoes);
    this.dispatchEvent(nativo);
  }

  private handleInput = (e: Event) => {
    e.stopPropagation();
    this._valorBruto = null;
    this.syncState();
    this.emitirEdicao('ui-input', 'input', this.controle.value, e);
  };

  private handleChange = (e: Event) => {
    e.stopPropagation();
    this._valorBruto = null;
    this.syncState();
    this.emitirEdicao('ui-change', 'change', this.controle.value, e);
  };

  private handleFocus = () => {
    this._focado = true;
    this.aoMudarFoco(true);
    this.syncState();
  };

  private handleBlur = () => {
    this._focado = false;
    this._tocado = true;
    this.aoMudarFoco(false);
    this.syncState();
  };

  /** Envio inválido do `<form>`: o navegador dispara `invalid` no campo. */
  private handleInvalid = () => {
    this._envioInvalido = true;
    this.syncState();
  };

  /** Clique em `<label>` externo associado ao host: foca o controle nativo. */
  private handleHostClick = (e: MouseEvent) => {
    if (cliqueVeioDeRotuloExterno(this, e) && !this.disabled) this.controle.focus();
  };
}
