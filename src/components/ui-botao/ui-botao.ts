import estilos from './ui-botao.css?inline';
import { ListenerBag } from '../../core/listener-bag';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { submeterFormulario } from '../../core/form-submissao';
import { aplicarAlturaControle } from '../../core/altura-controle';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento } from '../../core/degrade';

/** Atributos ARIA do host repassados ao <button> interno, que é quem recebe foco e é anunciado. */
const ATRIBUTOS_ARIA_REPASSADOS = ['aria-label', 'aria-description', 'aria-pressed', 'aria-expanded', 'aria-haspopup'];

export type VarianteBotao =
  | 'primary' | 'primario'
  | 'secondary' | 'secundario'
  | 'ghost' | 'terciario'
  | 'destructive' | 'destrutivo' | 'erro'
  | 'icon-only' | 'icone'
  | 'destaque'
  | 'outline' | 'borda';

const VARIANTES_VALIDAS: readonly string[] = [
  'primary', 'primario', 'secondary', 'secundario', 'ghost', 'terciario', 'destructive', 'destrutivo', 'erro',
  'icon-only', 'icone', 'destaque', 'outline', 'borda'
];
const ESTADOS_VALIDOS: readonly string[] = ['hover', 'active', 'loading', 'disabled'];

/** Normaliza (trim + minúsculas) e só aceita valores conhecidos: atributo hostil nunca vira classe CSS. */
function valorConhecido(bruto: string | null, validos: readonly string[]): string | null {
  const v = (bruto ?? '').trim().toLowerCase();
  return validos.includes(v) ? v : null;
}

export class UIBotao extends SafeHTMLElement {
  /** Form-associated: respeita `form="id"` e `<fieldset disabled>` como um <button> nativo. */
  static formAssociated = true;

  static get observedAttributes() {
    return [
      'disabled', 'variante', 'carregando', 'loading', 'estado', 'tamanho', 'size', 'altura', 'height', 'densidade', 'formato',
      'title', ...ATRIBUTOS_ARIA_REPASSADOS, ...ATRIBUTOS_DEGRADE
    ];
  }

  private button: HTMLButtonElement;
  private spinnerContainer: HTMLSpanElement;
  private slotElement: HTMLSlotElement;
  private opticalState: 'icon-start' | 'icon-end' | 'icon-only' | null = null;
  private listeners = new ListenerBag();
  private internals: ReturnType<HTMLElement['attachInternals']> | null;
  private _formDisabled = false;

  constructor() {
    super();
    this.internals = typeof this.attachInternals === 'function' ? this.attachInternals() : null;
    const shadow = this.attachShadow({ mode: 'open', delegatesFocus: true });
    shadow.innerHTML = `
      <style>${estilos}</style>
      <button class="ui-botao-primario" part="base" type="button">
        <span class="ui-botao-primario__spinner-container" part="spinner" style="display: none;">
          <svg class="ui-botao-primario__spinner" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
            <path d="M12 2 a 10 10 0 0 1 10 10"></path>
          </svg>
        </span>
        <slot></slot>
      </button>
    `;
    this.button = shadow.querySelector('button')!;
    this.spinnerContainer = shadow.querySelector('.ui-botao-primario__spinner-container')!;
    this.slotElement = shadow.querySelector('slot')!;
  }

  connectedCallback() {
    this.listeners.cleanup();
    this.listeners.add(this.button, 'click', this.handleClick);
    this.listeners.add(this.slotElement, 'slotchange', this.handleSlotChange);
    this.sanitizeAndBalanceContent();
    this.syncState();
  }

  disconnectedCallback() {
    this.listeners.cleanup();
  }

  attributeChangedCallback(_name: string, _old: string | null, _value: string | null) {
    this.syncState();
  }

  public formDisabledCallback(disabled: boolean): void {
    // O próprio atributo `disabled` também dispara este callback; ele já conta em `disabled`, então só o
    // <fieldset disabled> fica em `_formDisabled` (senão remover o atributo deixaria o botão preso desabilitado).
    this._formDisabled = disabled && !this.hasAttribute('disabled');
    this.syncState();
  }

  get form(): HTMLFormElement | null {
    return this.internals?.form ?? this.closest('form');
  }

  get disabled(): boolean {
    return this.hasAttribute('disabled') || this._formDisabled;
  }

  set disabled(val: boolean) {
    if (val) this.setAttribute('disabled', '');
    else this.removeAttribute('disabled');
  }

  /** Ativa o botão como um clique real (no-op se desabilitado ou carregando), como `HTMLButtonElement.click()`. */
  public override click(): void {
    this.button.click();
  }

  get carregando(): boolean {
    return this.hasAttribute('carregando') || this.hasAttribute('loading');
  }

  set carregando(val: boolean) {
    if (val) {
      this.setAttribute('carregando', '');
    } else {
      this.removeAttribute('carregando');
      this.removeAttribute('loading');
    }
  }

  private handleSlotChange = () => {
    this.sanitizeAndBalanceContent();
    this.syncState();
  };

  /**
   * Remove espaços e quebras de linha fantasmas no slot e identifica
   * se há ícone no início ou fim para aplicar compensação óptica de padding.
   */
  private sanitizeAndBalanceContent() {
    const isIconNode = (node: Node): boolean => {
      if (node.nodeType !== Node.ELEMENT_NODE) return false;
      const el = node as Element;
      const tag = el.tagName.toLowerCase();
      if (tag === 'ui-icone' || tag === 'svg' || tag === 'i') return true;
      if (el.hasAttribute('data-icon') || el.classList.contains('icon') || el.classList.contains('icone')) return true;
      const className = typeof el.className === 'string' ? el.className : '';
      if (/\b(fa[srlb]?|fa-[\w-]+|lucide|tabler)\b/i.test(className)) return true;
      return false;
    };

    const nodes = this.slotElement ? this.slotElement.assignedNodes() : Array.from(this.childNodes);
    const meaningfulNodes: Node[] = [];

    // Higienização de whitespace fantasma entre nós
    for (let i = 0; i < nodes.length; i++) {
      const current = nodes[i];
      if (current.nodeType === Node.TEXT_NODE) {
        const text = current.textContent || '';
        if (!text.trim()) {
          // Espaço fantasma puro entre elementos
          if (nodes.length > 1) {
            current.textContent = '';
          }
        } else {
          // Remove espaços excedentes adjacentes a ícones
          const prev = nodes[i - 1];
          if (prev && isIconNode(prev)) {
            current.textContent = text.replace(/^\s+/, '');
          }
          const next = nodes[i + 1];
          if (next && isIconNode(next)) {
            current.textContent = (current.textContent || '').replace(/\s+$/, '');
          }
          if ((current.textContent || '').trim().length > 0) {
            meaningfulNodes.push(current);
          }
        }
      } else if (current.nodeType === Node.ELEMENT_NODE) {
        meaningfulNodes.push(current);
      }
    }

    if (meaningfulNodes.length >= 2) {
      if (isIconNode(meaningfulNodes[0])) {
        this.opticalState = 'icon-start';
      } else if (isIconNode(meaningfulNodes[meaningfulNodes.length - 1])) {
        this.opticalState = 'icon-end';
      } else {
        this.opticalState = null;
      }
    } else if (meaningfulNodes.length === 1) {
      const first = meaningfulNodes[0];
      if (isIconNode(first)) {
        this.opticalState = 'icon-only';
      } else if (first.nodeType === Node.ELEMENT_NODE) {
        const el = first as Element;
        // Suporte quando o desenvolvedor usou um wrapper interno (ex: div.cm-header-btn)
        if (el.children.length >= 2) {
          if (isIconNode(el.firstElementChild!)) {
            this.opticalState = 'icon-start';
          } else if (isIconNode(el.lastElementChild!)) {
            this.opticalState = 'icon-end';
          } else {
            this.opticalState = null;
          }
        } else if (el.children.length === 1 && isIconNode(el.firstElementChild!)) {
          this.opticalState = 'icon-only';
        } else {
          this.opticalState = null;
        }
      } else {
        this.opticalState = null;
      }
    } else {
      this.opticalState = null;
    }
  }

  private syncState() {
    aplicarAlturaControle(this);

    const isCarregando = this.carregando;
    const isDisabled = this.disabled || isCarregando;
    const variante = valorConhecido(this.getAttribute('variante'), VARIANTES_VALIDAS) ?? 'primario';
    const estadoForcado = valorConhecido(this.getAttribute('estado'), ESTADOS_VALIDOS);

    this.button.disabled = isDisabled;
    this.spinnerContainer.style.display = isCarregando ? 'inline-flex' : 'none';
    if (isCarregando) this.button.setAttribute('aria-busy', 'true');
    else this.button.removeAttribute('aria-busy');

    const classes = ['ui-botao-primario', `ui-botao-primario--${variante}`];

    if (isDisabled && !isCarregando) {
      classes.push('ui-botao-primario--disabled');
    }

    if (isCarregando) {
      classes.push('ui-botao-primario--carregando');
    }

    if (estadoForcado) {
      classes.push(`ui-botao-primario--${estadoForcado}`);
    }

    if (this.opticalState === 'icon-start') {
      classes.push('ui-botao-primario--has-icon-start');
    } else if (this.opticalState === 'icon-end') {
      classes.push('ui-botao-primario--has-icon-end');
    }

    const ehSomenteIcone = this.opticalState === 'icon-only' || variante === 'icon-only' || variante === 'icone';
    if (ehSomenteIcone) {
      classes.push('ui-botao-primario--icon-only');
    }

    this.button.className = classes.join(' ');
    aplicarDegradeNoElemento(this, this.button);
    this.sincronizarAria(ehSomenteIcone);
  }

  /**
   * O foco e o anúncio do leitor de tela ficam no <button> interno, então os atributos
   * ARIA do host são copiados para ele. Botão só com ícone e sem `aria-label` usa o `title`.
   */
  private sincronizarAria(ehSomenteIcone: boolean) {
    ATRIBUTOS_ARIA_REPASSADOS.forEach((atributo) => {
      const valor = this.getAttribute(atributo);
      if (valor !== null) this.button.setAttribute(atributo, valor);
      else this.button.removeAttribute(atributo);
    });

    const titulo = this.getAttribute('title');
    if (ehSomenteIcone && !this.hasAttribute('aria-label') && titulo) {
      this.button.setAttribute('aria-label', titulo);
    }
  }

  private handleClick = (e: MouseEvent) => {
    if (this.disabled || this.carregando) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    this.dispatchEvent(new CustomEvent('ui-click', { detail: { originalEvent: e }, bubbles: true, composed: true }));

    const form = this.form;
    if (form) {
      if (this.hasAttribute('tipo-reset') || this.getAttribute('type') === 'reset') {
        form.reset();
      } else if (this.hasAttribute('tipo-submit') || this.getAttribute('type') === 'submit') {
        submeterFormulario(form, this.getAttribute('name'), this.getAttribute('value'));
      }
    }
  };
}

export class UIBotaoPrimario extends UIBotao {}

definirCustomElement('ui-botao', UIBotao);
definirCustomElement('ui-botao-primario', UIBotaoPrimario);
