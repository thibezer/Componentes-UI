import estilos from './ui-card.css?inline';
import { ListenerBag } from '../../core/listener-bag';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { escolherOpcao, escolherOpcaoOpcional } from '../../core/opcoes';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento } from '../../core/degrade';
import { ehControleInterno, teclaAtivaCard } from './card-interacao';
import { secaoTemConteudo } from './card-secoes';

const ELEVACOES = ['plano', 'elevado', 'destaque'] as const;
const RAIOS = ['nenhum', 'sm', 'md', 'lg', 'xl'] as const;

export type ElevacaoCard = (typeof ELEVACOES)[number];
export type RaioCard = (typeof RAIOS)[number];

export interface UICardClickDetail {
  id: string;
}

const HTML_INTERNO_CARD = `
  <div class="ui-card" part="base">
    <div class="ui-card__media" part="midia">
      <slot name="midia"></slot>
      <slot name="media"></slot>
    </div>
    <div class="ui-card__header" part="cabecalho">
      <slot name="cabecalho"></slot>
      <slot name="header"></slot>
    </div>
    <div class="ui-card__body" part="corpo">
      <slot></slot>
    </div>
    <div class="ui-card__footer" part="rodape">
      <slot name="rodape"></slot>
      <slot name="footer"></slot>
    </div>
  </div>
`;

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;

function montarShadowCard(shadow: ShadowRoot, cssText: string): void {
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
      _templateCache.innerHTML = HTML_INTERNO_CARD;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${cssText}</style>${HTML_INTERNO_CARD}`;
}

/**
 * Cartão de conteúdo com mídia, cabeçalho, corpo e rodapé opcionais; pode ser clicável (vira um botão).
 *
 * @attr {'plano'|'elevado'|'destaque'} elevacao - Profundidade visual (alias `elevation`).
 * @attr {'plano'|'elevado'|'destaque'} variante - Estilo adicional (alias `variant`); valores desconhecidos são ignorados.
 * @attr {'nenhum'|'sm'|'md'|'lg'|'xl'} raio - Degrau do raio dos cantos (alias `radius`); sem o atributo vale `--ui-raio-lg`
 *   (ou o do card pai, quando aninhado: raio do pai − folga, ou seja, cantos concêntricos). Valores desconhecidos são ignorados.
 * @attr {'squarecircle'|'squarecircles'|'squircle'} formato - Ajusta o raio padrão para cantos mais generosos quando `raio` não é definido.
 * @attr {boolean} clicavel - Torna o card um botão focável que emite `ui-clique` (alias `clickable`).
 * @attr {boolean} compacto - Reduz os espaçamentos internos (alias `compact`).
 * @attr {boolean} disabled - Desativa a interação e reduz a opacidade.
 * @attr {string} aria-label - Nome acessível do card clicável (um card sem clique não é anunciado como controle).
 * @slot - Corpo do card.
 * @slot midia - Imagem ou vídeo no topo (alias `media`).
 * @slot cabecalho - Título e ações (alias `header`); a seção some quando vazia.
 * @slot rodape - Ações e metadados (alias `footer`); a seção some quando vazia.
 * @cssprop --ui-card-fonte-cabecalho - Tamanho do texto do cabeçalho (padrão `--ui-tamanho-corpo`, seminegrito).
 * @cssprop --ui-card-peso-cabecalho - Peso do cabeçalho (padrão `--ui-peso-seminegrito`; evite pesos abaixo de 400).
 * @cssprop --ui-card-fonte-corpo - Tamanho do texto do corpo (padrão `--ui-tamanho-corpo`).
 * @cssprop --ui-card-fonte-rodape - Tamanho do texto do rodapé (padrão `--ui-tamanho-corpo-sm`, cor secundária).
 * @cssprop --ui-card-raio - Raio do card (vence o escalonamento e a derivação concêntrica).
 * @cssprop --ui-card-padding - Folga entre a borda e o conteúdo usada no cálculo do raio concêntrico (16px; 12px no `compacto`).
 * @cssprop --ui-card-raio-aninhado - Somente leitura nas seções: `max(0, raio − folga − borda)`, o raio de um filho que acompanha o canto.
 * @csspart base - O contêiner do card.
 * @csspart midia - A seção de mídia.
 * @csspart cabecalho - A seção de cabeçalho.
 * @csspart corpo - A seção do corpo.
 * @csspart rodape - A seção de rodapé.
 * @fires ui-clique - Card clicável ativado por clique, Enter ou Espaço (`detail.id`).
 * @fires ui-click - Alias em inglês para `ui-clique` (`detail.id`).
 */
export class UICard extends SafeHTMLElement {
  static get observedAttributes() {
    return [
      'elevacao',
      'elevation',
      'variante',
      'variant',
      'formato',
      'raio',
      'radius',
      'clicavel',
      'clickable',
      'compacto',
      'compact',
      'disabled',
      'aria-label',
      ...ATRIBUTOS_DEGRADE
    ];
  }

  private cardElement: HTMLDivElement;
  private mediaElement: HTMLElement;
  private headerElement: HTMLElement;
  private footerElement: HTMLElement;
  private slots: HTMLSlotElement[];
  private listeners = new ListenerBag();

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowCard(shadow, estilos);

    this.cardElement = shadow.querySelector('.ui-card')!;
    this.mediaElement = shadow.querySelector('.ui-card__media')!;
    this.headerElement = shadow.querySelector('.ui-card__header')!;
    this.footerElement = shadow.querySelector('.ui-card__footer')!;
    this.slots = Array.from(shadow.querySelectorAll('slot'));
  }

  connectedCallback() {
    this.listeners.cleanup();
    this.listeners.add(this.cardElement, 'click', this.handleClick);
    this.listeners.add(this.cardElement, 'keydown', this.handleKeyDown);
    for (const s of this.slots) {
      this.listeners.add(s, 'slotchange', this.handleSlotChange);
    }
    this.syncState();
  }

  disconnectedCallback() {
    this.listeners.cleanup();
  }

  attributeChangedCallback(_name: string, old: string | null, value: string | null) {
    if (old === value) return;
    this.syncState();
  }

  private handleSlotChange = () => {
    this.syncState();
  };

  /** Leva o foco ao card clicável e habilitado; nos demais casos mantém o comportamento nativo do host. */
  focus(options?: FocusOptions) {
    if (this.clicavel && !this.disabled) this.cardElement.focus(options);
    else super.focus(options);
  }

  get elevacao(): ElevacaoCard {
    return escolherOpcao(this.getAttribute('elevacao') || this.getAttribute('elevation'), ELEVACOES, 'plano');
  }

  set elevacao(val: ElevacaoCard) {
    this.setAttribute('elevacao', val);
  }

  get variante(): ElevacaoCard | null {
    return escolherOpcaoOpcional(this.getAttribute('variante') || this.getAttribute('variant'), ELEVACOES);
  }

  set variante(val: ElevacaoCard | null | undefined) {
    if (val) {
      this.setAttribute('variante', val);
    } else {
      this.removeAttribute('variante');
      this.removeAttribute('variant');
    }
  }

  get raio(): RaioCard | null {
    return escolherOpcaoOpcional(this.getAttribute('raio') || this.getAttribute('radius'), RAIOS);
  }

  set raio(val: RaioCard | null | undefined) {
    if (val) {
      this.setAttribute('raio', val);
    } else {
      this.removeAttribute('raio');
      this.removeAttribute('radius');
    }
  }

  get compacto(): boolean {
    return this.hasAttribute('compacto') || this.hasAttribute('compact');
  }

  set compacto(val: boolean) {
    if (val) {
      this.setAttribute('compacto', '');
    } else {
      this.removeAttribute('compacto');
      this.removeAttribute('compact');
    }
  }

  get clicavel(): boolean {
    return this.hasAttribute('clicavel') || this.hasAttribute('clickable');
  }

  set clicavel(val: boolean) {
    if (val) {
      this.setAttribute('clicavel', '');
    } else {
      this.removeAttribute('clicavel');
      this.removeAttribute('clickable');
    }
    this.syncState();
  }

  get disabled(): boolean {
    return this.hasAttribute('disabled');
  }

  set disabled(val: boolean) {
    if (val) {
      this.setAttribute('disabled', '');
    } else {
      this.removeAttribute('disabled');
    }
    this.syncState();
  }

  private syncState() {
    const elevacao = this.elevacao;
    const variante = this.variante;
    const isClicavel = this.clicavel;
    const isCompacto = this.compacto;
    const isDisabled = this.disabled;

    this.cardElement.className = 'ui-card';
    this.cardElement.classList.add(`ui-card--${elevacao}`);
    if (variante) {
      this.cardElement.classList.add(`ui-card--${variante}`);
    }
    const raio = this.raio;
    if (raio) this.cardElement.classList.add(`ui-card--raio-${raio}`);

    if (isClicavel) {
      this.cardElement.classList.add('ui-card--clicavel');
      // um card clicável é um botão: precisa de papel para ser anunciado e de tabindex só quando habilitado
      this.cardElement.setAttribute('role', 'button');
      this.cardElement.setAttribute('tabindex', isDisabled ? '-1' : '0');
      // o aria-label do host não atravessa o shadow: repassa para o elemento que tem o papel
      const nome = this.getAttribute('aria-label')?.trim();
      if (nome) this.cardElement.setAttribute('aria-label', nome);
      else this.cardElement.removeAttribute('aria-label');
    } else {
      this.cardElement.removeAttribute('role');
      this.cardElement.removeAttribute('tabindex');
      this.cardElement.removeAttribute('aria-label');
    }
    if (isDisabled) this.cardElement.setAttribute('aria-disabled', 'true');
    else this.cardElement.removeAttribute('aria-disabled');

    if (isCompacto) {
      this.cardElement.classList.add('ui-card--compacto');
    }

    if (isDisabled) {
      this.cardElement.classList.add('ui-card--disabled');
    }
    aplicarDegradeNoElemento(this, this.cardElement);

    const hasSlotContent = (slotNames: string[]) => secaoTemConteudo(this.shadowRoot, this, slotNames);

    this.mediaElement.style.display = hasSlotContent(['midia', 'media']) ? 'block' : 'none';
    this.headerElement.style.display = hasSlotContent(['cabecalho', 'header']) ? 'flex' : 'none';
    this.footerElement.style.display = hasSlotContent(['rodape', 'footer']) ? 'flex' : 'none';
  }

  private handleClick = (e?: Event) => {
    if (this.disabled || !this.clicavel) return;
    // controles internos têm o próprio clique; o `role=button` da base do card não conta como controle interno
    if (e && ehControleInterno(e.target, this)) return;
    this.emitirClique();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (!this.clicavel || this.disabled || !teclaAtivaCard(e, this.cardElement)) return;
    e.preventDefault();
    this.emitirClique();
  };

  private emitirClique() {
    const detail = { id: this.id || 'sem-id' };
    this.dispatchEvent(new CustomEvent('ui-click', { detail, bubbles: true, composed: true }));
    this.dispatchEvent(new CustomEvent('ui-clique', { detail: { ...detail }, bubbles: true, composed: true }));
  }
}

definirCustomElement('ui-card', UICard);
