import estilos from './ui-badge.css?inline';
import { ListenerBag } from '../../core/listener-bag';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { escolherOpcao } from '../../core/opcoes';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento } from '../../core/degrade';

const VARIANTES = ['neutro', 'primaria', 'sucesso', 'erro', 'alerta', 'info'] as const;
const ESTILOS = ['suave', 'solido', 'contornado'] as const;

export type VarianteBadge = (typeof VARIANTES)[number];
export type EstiloBadge = (typeof ESTILOS)[number];

export interface UIBadgeRemoveDetail {
  value: string;
}

const HTML_INTERNO_BADGE = `
  <span class="ui-badge" part="base">
    <slot></slot>
    <span class="ui-badge__label" part="rotulo" style="display: none;"></span>
    <span class="ui-badge__close" part="remover" role="button" tabindex="0" aria-label="Remover" style="display: none;" title="Remover">✕</span>
  </span>
`;

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;

function montarShadowBadge(shadow: ShadowRoot, cssText: string): void {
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
      _templateCache.innerHTML = HTML_INTERNO_BADGE;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${cssText}</style>${HTML_INTERNO_BADGE}`;
}

/**
 * Rótulo compacto usado para destacar status, categorias, contadores ou etiquetas removíveis.
 *
 * @tag ui-badge
 * @alias ui-chip
 * @alias ui-tag
 *
 * @attr {string} variante - Variante semântica: `neutro` | `primaria` | `sucesso` | `erro` | `alerta` | `info` (sinônimo: `variant`)
 * @attr {string} estilo - Estilo visual: `suave` | `solido` | `contornado`
 * @attr {string} formato - Formato da borda (ex.: `squarecircle` / `squircle`)
 * @attr {boolean} removivel - Exibe botão de remoção e habilita o evento `ui-remove` (sinônimo: `removable`)
 * @attr {boolean} disabled - Desabilita a interação do botão de remoção
 * @attr {boolean} controle - Alinha a altura do badge à altura padrão dos controles (`--ui-campo-altura`)
 * @attr {string} label - Texto do rótulo via atributo (alternativa ao slot padrão)
 * @attr {string} value - Valor emitido no `detail.value` do evento `ui-remove`
 *
 * @slot - Conteúdo textual ou ícone do badge
 *
 * @fires ui-remove - Disparado ao acionar o botão de remoção (`{ value }`)
 *
 * @part base - Contêiner raiz do badge
 * @part rotulo - Elemento que exibe o texto do atributo `label`
 * @part remover - Botão de remoção quando `removivel` está ativo
 *
 * @cssprop --ui-badge-fundo - Cor de fundo customizada do badge
 * @cssprop --ui-cor-badge-texto - Cor do texto do badge nos estilos suave/contornado
 * @cssprop --ui-cor-badge-borda - Cor da borda no estilo contornado
 * @cssprop --ui-campo-altura - Altura aplicada quando o atributo `controle` está presente
 */
export class UIBadge extends SafeHTMLElement {
  static get observedAttributes() {
    return [
      'variante',
      'variant',
      'estilo',
      'formato',
      'removivel',
      'removable',
      'disabled',
      'controle',
      'label',
      'value',
      ...ATRIBUTOS_DEGRADE
    ];
  }

  private badgeElement: HTMLSpanElement;
  private labelElement: HTMLSpanElement;
  private closeElement: HTMLSpanElement;
  private slotElement: HTMLSlotElement;
  private listeners = new ListenerBag();

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowBadge(shadow, estilos);

    this.badgeElement = shadow.querySelector('.ui-badge')!;
    this.labelElement = shadow.querySelector('.ui-badge__label')!;
    this.closeElement = shadow.querySelector('.ui-badge__close')!;
    this.slotElement = shadow.querySelector('slot')!;
  }

  connectedCallback() {
    this.listeners.cleanup();
    this.listeners.add(this.closeElement, 'click', this.handleRemove);
    this.listeners.add(this.closeElement, 'keydown', (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.handleRemove(e);
      }
    });
    this.listeners.add(this.slotElement, 'slotchange', () => {
      if (this.removivel) this.atualizarAriaRemover();
    });
    this.syncState();
  }

  disconnectedCallback() {
    this.listeners.cleanup();
  }

  attributeChangedCallback(_name: string, _old: string | null, _value: string | null) {
    this.syncState();
  }

  get variante(): VarianteBadge {
    return escolherOpcao(this.getAttribute('variante') || this.getAttribute('variant'), VARIANTES, 'neutro');
  }

  set variante(val: string | null) {
    if (val == null || val === '') {
      this.removeAttribute('variante');
      this.removeAttribute('variant');
    } else {
      this.setAttribute('variante', val);
    }
  }

  get variant(): VarianteBadge {
    return this.variante;
  }

  set variant(val: string | null) {
    this.variante = val;
  }

  get estilo(): EstiloBadge {
    return escolherOpcao(this.getAttribute('estilo'), ESTILOS, 'suave');
  }

  set estilo(val: string | null) {
    if (val == null || val === '') this.removeAttribute('estilo');
    else this.setAttribute('estilo', val);
  }

  get formato(): string | null {
    return this.getAttribute('formato');
  }

  set formato(val: string | null) {
    if (val == null || val === '') this.removeAttribute('formato');
    else this.setAttribute('formato', val);
  }

  get label(): string | null {
    return this.getAttribute('label');
  }

  set label(val: string | null) {
    if (val == null) this.removeAttribute('label');
    else this.setAttribute('label', val);
  }

  get value(): string | null {
    return this.getAttribute('value');
  }

  set value(val: string | null) {
    if (val == null) this.removeAttribute('value');
    else this.setAttribute('value', val);
  }

  get removivel(): boolean {
    return this.hasAttribute('removivel') || this.hasAttribute('removable');
  }

  set removivel(val: boolean) {
    if (val) {
      this.setAttribute('removivel', '');
    } else {
      this.removeAttribute('removivel');
      this.removeAttribute('removable');
    }
  }

  get removable(): boolean {
    return this.removivel;
  }

  set removable(val: boolean) {
    this.removivel = val;
  }

  get controle(): boolean {
    return this.hasAttribute('controle');
  }

  set controle(val: boolean) {
    if (val) this.setAttribute('controle', '');
    else this.removeAttribute('controle');
  }

  private atualizarAriaRemover(): void {
    const labelText = this.getAttribute('label');
    const alvo = labelText || this.getAttribute('value') || this.textContent?.trim() || '';
    this.closeElement.setAttribute('aria-label', alvo ? `Remover ${alvo}` : 'Remover');
  }

  private syncState() {
    const variante = escolherOpcao(this.getAttribute('variante') || this.getAttribute('variant'), VARIANTES, 'neutro');
    const estilo = escolherOpcao(this.getAttribute('estilo'), ESTILOS, 'suave');
    const labelText = this.getAttribute('label');
    const isRemovivel = this.removivel;

    // Reset de classes
    this.badgeElement.className = 'ui-badge';
    this.badgeElement.classList.add(`ui-badge--${variante}`);
    this.badgeElement.classList.add(`ui-badge--${estilo}`);
    aplicarDegradeNoElemento(this, this.badgeElement);

    // Rótulo por atributo (se fornecido)
    if (labelText) {
      this.labelElement.textContent = labelText;
      this.labelElement.style.display = 'inline';
    } else {
      this.labelElement.textContent = '';
      this.labelElement.style.display = 'none';
    }

    // Botão de fechar/remover
    if (isRemovivel) {
      this.closeElement.style.display = 'inline-flex';
      // o nome identifica o item removido; desabilitado sai da ordem de Tab
      this.atualizarAriaRemover();
      if (this.disabled) {
        this.closeElement.setAttribute('tabindex', '-1');
        this.closeElement.setAttribute('aria-disabled', 'true');
      } else {
        this.closeElement.setAttribute('tabindex', '0');
        this.closeElement.removeAttribute('aria-disabled');
      }
    } else {
      this.closeElement.style.display = 'none';
    }
  }

  get disabled(): boolean {
    return this.hasAttribute('disabled');
  }

  set disabled(val: boolean) {
    if (val) this.setAttribute('disabled', '');
    else this.removeAttribute('disabled');
  }

  private handleRemove = (e: Event) => {
    e.stopPropagation();
    if (this.disabled) return;
    this.dispatchEvent(
      new CustomEvent<UIBadgeRemoveDetail>('ui-remove', {
        detail: {
          value: this.getAttribute('value') || this.textContent?.trim() || this.getAttribute('label') || ''
        },
        bubbles: true,
        composed: true,
      })
    );
  };
}

export class UIChip extends UIBadge {}
export class UITag extends UIBadge {}

definirCustomElement('ui-badge', UIBadge);
definirCustomElement('ui-chip', UIChip);
definirCustomElement('ui-tag', UITag);
