import { criarTemplateCampoTexto, ATRIBUTOS_OBSERVADOS_CAMPO_TEXTO } from './campo-texto-template';
import { sincronizarLabelEPlaceholder, sincronizarIconeSenha } from './campo-texto-estados';
import { ehTipoSenha, sincronizarIconePadraoSenha, trocarEmojiSenha } from './campo-texto-senha';
import { definirCustomElement } from '../../core/ssr-safe';
import { aplicarAlturaControle } from '../../core/altura-controle';
import { CampoTextoBase } from '../../core/campo-texto-base';
import type { RegrasValidacaoCampoTexto } from '../../core/form-validacao';
import { submeterImplicitamente } from '../../core/form-submissao';

/**
 * Campo de texto de uma linha (form-associated): rótulo (fixo ou flutuante), ícones, senha com botão de
 * mostrar/ocultar, ajuda/erro e validação nativa.
 *
 * @element ui-campo-texto
 *
 * @attr {'linha'|'sublinhado'|'underline'} variante - Só a linha inferior, sem preenchimento nem borda lateral.
 * @attr {boolean} mostrar-validacao - Mostra a mensagem de validação nativa depois que o usuário sai do campo
 *   ou que o envio do formulário falha (a mensagem de `mensagem-erro` tem prioridade).
 *
 * @fires ui-input - A cada edição. `detail: { value }`.
 * @fires ui-change - Ao confirmar a edição. `detail: { value }`.
 * @fires input - Evento nativo, reemitido no host (com `data` e `inputType`).
 * @fires change - Evento nativo, reemitido no host.
 * @fires ui-toggle-senha - Ao mostrar/ocultar a senha. `detail: { visivel }`.
 */
export class UICampoTexto extends CampoTextoBase<HTMLInputElement> {
  static get observedAttributes() {
    return ATRIBUTOS_OBSERVADOS_CAMPO_TEXTO;
  }

  protected readonly prefixo = 'ui-campo-texto';

  private rightIconContainer: HTMLSpanElement;
  private iconePadraoSenha: HTMLElement;
  private leftSlotElement: HTMLSlotElement;
  private rightSlotElement: HTMLSlotElement;
  private _senhaVisivel: boolean = false;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open', delegatesFocus: true });
    shadow.innerHTML = criarTemplateCampoTexto();

    this.registrarElementos(
      {
        controle: shadow.querySelector('.ui-campo-texto__input')!,
        rotulo: shadow.querySelector('.ui-campo-texto__label')!,
        wrapper: shadow.querySelector('.ui-campo-texto__wrapper')!,
        ajuda: shadow.querySelector('.ui-campo-texto__helper')!,
        anuncioErro: shadow.querySelector('.ui-campo-texto__anuncio-erro')!
      },
      'ui-input'
    );
    this.rightIconContainer = shadow.querySelector('.ui-campo-texto__icone--direita')!;
    this.iconePadraoSenha = shadow.querySelector('.ui-campo-texto__icone-padrao')!;
    this.leftSlotElement = shadow.querySelector('slot[name="icone-esquerda"]')!;
    this.rightSlotElement = shadow.querySelector('slot[name="icone-direita"]')!;
  }

  protected override aoConectar() {
    this.listeners.add(this.controle, 'keydown', this.handleKeyDown);
    // Preenchimento automático do navegador não dispara `input`: o CSS anima o campo `:autofill` só para avisar
    this.listeners.add(this.controle, 'animationstart', this.handleAutofill);
    this.listeners.add(this.rightIconContainer, 'click', this.handleRightIconClick);
    this.listeners.add(this.rightIconContainer, 'keydown', this.handleRightIconKeyDown);
    this.listeners.add(this.leftSlotElement, 'slotchange', this.handleSlotChange);
  }

  protected override aoMudarFoco(focado: boolean) {
    this.wrapperEl.classList.toggle('ui-campo-texto__wrapper--foco', focado);
  }

  protected override regrasExtras(): Partial<RegrasValidacaoCampoTexto> {
    const min = this.getAttribute('min');
    const max = this.getAttribute('max');
    return {
      tipo: this.type,
      min: min !== null ? parseFloat(min) : null,
      max: max !== null ? parseFloat(max) : null,
      step: this.getAttribute('step'),
      pattern: this.getAttribute('pattern')
    };
  }

  // === Propriedades específicas ===
  /** Tipo do `<input>`: lê `tipo` (preferencial) ou `type`; atribuir grava no atributo que já existir. */
  get type(): string {
    const bruto = this.getAttribute('tipo') || this.getAttribute('type') || 'text';
    return bruto.trim().toLowerCase() || 'text';
  }

  set type(val: string) {
    this.setAttribute(this.hasAttribute('tipo') ? 'tipo' : 'type', String(val ?? ''));
  }

  get pattern(): string {
    return this.getAttribute('pattern') || '';
  }

  set pattern(val: string) {
    if (val) this.setAttribute('pattern', val);
    else this.removeAttribute('pattern');
  }

  /** Valor numérico do campo `number` (`NaN` nos demais tipos ou quando vazio). */
  get valueAsNumber(): number {
    return this.controle ? this.controle.valueAsNumber : NaN;
  }

  // === Senha ===
  private get ehSenha(): boolean {
    return ehTipoSenha(this.type);
  }

  /** Mostra/oculta a senha. Só age em campos do tipo senha. */
  public alternarVisibilidadeSenha() {
    if (!this.ehSenha) return;
    this._senhaVisivel = !this._senhaVisivel;
    trocarEmojiSenha(this.rightSlotElement, this._senhaVisivel);
    this.syncState();

    this.dispatchEvent(
      new CustomEvent('ui-toggle-senha', {
        detail: { visivel: this._senhaVisivel },
        bubbles: true,
        composed: true
      })
    );
  }

  private handleRightIconClick = (e: MouseEvent) => {
    if (!this.ehSenha) return;
    e.stopPropagation();
    this.alternarVisibilidadeSenha();
  };

  private handleRightIconKeyDown = (e: KeyboardEvent) => {
    if (!this.ehSenha) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      this.alternarVisibilidadeSenha();
    }
  };

  // === Sincronização ===
  private handleSlotChange = () => {
    this.syncState();
  };

  private handleAutofill = () => {
    this.syncState();
  };

  protected syncState() {
    if (!this.controle) return;
    const temIconeEsquerda =
      this.leftSlotElement.assignedNodes().length > 0 || this.querySelector('[slot="icone-esquerda"]') !== null;
    this.toggleAttribute('tem-icone-esquerda', temIconeEsquerda);

    aplicarAlturaControle(this);

    sincronizarLabelEPlaceholder({
      labelElement: this.rotuloEl,
      inputElement: this.controle,
      labelText: this.getAttribute('label'),
      placeholderText: this.getAttribute('placeholder') || '',
      isFlutuante: this.hasAttribute('label-flutuante'),
      estaFocado: this._focado,
      obrigatorio: this.required
    });

    const tipoBase = this.type;
    const ehSenha = ehTipoSenha(tipoBase);
    if (!ehSenha) this._senhaVisivel = false;
    try {
      this.controle.type = ehSenha && this._senhaVisivel ? 'text' : tipoBase;
    } catch {
      this.controle.type = 'text';
    }

    sincronizarIconeSenha(this.rightIconContainer, ehSenha, this._senhaVisivel);
    sincronizarIconePadraoSenha(this.iconePadraoSenha, ehSenha, this._senhaVisivel);

    const patternVal = this.getAttribute('pattern');
    if (patternVal !== null) this.controle.pattern = patternVal;
    else this.controle.removeAttribute('pattern');

    this.sincronizarBase();
  }

  /**
   * Enter submete o formulário como num <input> nativo. Aguarda um tick para que
   * ouvintes do consumidor possam cancelar com `preventDefault()` no keydown.
   */
  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const form = this.form;
    if (!form) return;
    setTimeout(() => {
      if (!e.defaultPrevented && this.isConnected) submeterImplicitamente(form);
    });
  };
}

/** Alias semântico: `<ui-input>` é idêntico a `<ui-campo-texto>`. */
export class UIInput extends UICampoTexto {}

definirCustomElement('ui-campo-texto', UICampoTexto);
definirCustomElement('ui-input', UIInput);

export * from './campo-texto-estados';
export * from './campo-texto-template';
