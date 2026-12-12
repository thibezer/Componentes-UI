import estilos from './ui-drawer.css?inline';
import { ListenerBag } from '../../core/listener-bag';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { montarShadowDrawer } from './drawer-template';
import {
  obterElementosFocaveis,
  isTopMostDrawer,
  gerenciarTabTrap,
  atualizarScrollLockDrawer,
  elementoAtivoProfundo,
  focarConteudoInicialDrawer
} from './drawer-acessibilidade';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento } from '../../core/degrade';

export type PosicaoDrawer = 'direita' | 'esquerda' | 'baixo' | 'cima';

/**
 * Painel lateral ou vertical deslizante (`<ui-drawer>`) com gerenciamento de foco,
 * trap de teclado, empilhamento de overlays e bloqueio coordenado de rolagem.
 *
 * @element ui-drawer
 * @aliases ui-sheet, ui-painel-lateral, ui-gaveta
 *
 * @attr {boolean} aberto - Controla se o drawer está visível (alias: `open`).
 * @attr {'direita'|'esquerda'|'baixo'|'cima'} posicao - Lado de ancoragem do painel (alias: `position`).
 * @attr {string} titulo - Título exibido no cabeçalho (alias: `title`).
 * @attr {string} descricao - Subtítulo/descrição opcional abaixo do título (alias: `description`).
 * @attr {string} largura - Largura customizada para posições laterais (alias: `width`).
 * @attr {boolean} estatico - Impede fechamento por clique no backdrop ou Escape (alias: `static`).
 *
 * @fires ui-abrir - Disparado quando o drawer é aberto (`bubbles: true, composed: true`).
 * @fires ui-fechar - Disparado quando o drawer é fechado (`bubbles: true, composed: true`).
 *
 * @slot - Conteúdo principal do corpo do drawer.
 * @slot rodape - Ações e conteúdo do rodapé (alias: `footer`).
 *
 * @csspart fundo - Backdrop escurecido atrás do painel.
 * @csspart painel - Contêiner `<aside>` principal do drawer.
 * @csspart cabecalho - Cabeçalho com título, descrição e botão de fechar.
 * @csspart titulo - Elemento de título `<h3>`.
 * @csspart descricao - Elemento de descrição `<p>`.
 * @csspart fechar - Botão de fechar `✕`.
 * @csspart corpo - Área rolável do conteúdo principal.
 * @csspart rodape - Área de rodapé para ações.
 *
 * @cssprop --ui-drawer-largura - Largura do painel lateral (padrão `480px`).
 * @cssprop --ui-drawer-fundo - Cor/fundo do painel.
 * @cssprop --ui-drawer-rodape-fundo - Fundo da área de rodapé.
 * @cssprop --ui-z-drawer - Índice z do painel (padrão `700`).
 */
export class UIDrawer extends SafeHTMLElement {
  static get observedAttributes() {
    return [
      'aberto',
      'open',
      'posicao',
      'position',
      'titulo',
      'title',
      'descricao',
      'description',
      'largura',
      'width',
      'estatico',
      'static',
      'aria-label',
      'aria-labelledby',
      'rotulo',
      ...ATRIBUTOS_DEGRADE
    ];
  }

  private backdropElement: HTMLDivElement;
  private painelElement: HTMLElement;
  private tituloElement: HTMLHeadingElement;
  private descricaoElement: HTMLParagraphElement;
  private closeElement: HTMLButtonElement;
  private footerElement: HTMLElement | null;
  private footerSlots: HTMLSlotElement[];
  private listeners = new ListenerBag();
  private _elementoGatilho: HTMLElement | null = null;
  private _focables: HTMLElement[] = [];
  private _estaAberto = false;
  private _timerFocoInicial: ReturnType<typeof setTimeout> | null = null;
  private _tituloId: string;
  private _descricaoId: string;

  constructor() {
    super();
    const uid = Math.random().toString(36).substring(2, 9);
    this._tituloId = `ui-drawer-title-${uid}`;
    this._descricaoId = `ui-drawer-desc-${uid}`;

    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowDrawer(shadow, estilos);

    this.backdropElement = shadow.querySelector('.ui-drawer__backdrop')!;
    this.painelElement = shadow.querySelector('.ui-drawer__painel')!;
    this.tituloElement = shadow.querySelector('.ui-drawer__titulo')!;
    this.descricaoElement = shadow.querySelector('.ui-drawer__descricao')!;
    this.closeElement = shadow.querySelector('.ui-drawer__close')!;
    this.footerElement = shadow.querySelector('.ui-drawer__footer');
    this.footerSlots = Array.from(shadow.querySelectorAll('slot[name="rodape"], slot[name="footer"]'));

    this.tituloElement.id = this._tituloId;
    this.descricaoElement.id = this._descricaoId;
  }

  connectedCallback() {
    this.listeners.cleanup();
    this.listeners.add(this.backdropElement, 'click', this.handleBackdropClick);
    this.listeners.add(this.closeElement, 'click', this.handleCloseClick);
    this.listeners.add(window, 'keydown', this.handleKeyDown);

    this.shadowRoot!.querySelectorAll('slot').forEach((slot) => {
      this.listeners.add(slot, 'slotchange', this.handleSlotChange);
    });

    this.syncState();
  }

  disconnectedCallback() {
    this.listeners.cleanup();
    if (this._timerFocoInicial !== null) {
      clearTimeout(this._timerFocoInicial);
      this._timerFocoInicial = null;
    }
    this._estaAberto = false;
    UIDrawer.atualizarScrollLock();
  }

  attributeChangedCallback(_name: string, _old: string | null, _value: string | null) {
    this.syncState();
  }

  private handleSlotChange = () => {
    this.syncState();
  };

  get aberto(): boolean {
    return this.hasAttribute('aberto') || this.hasAttribute('open');
  }

  set aberto(val: boolean) {
    if (val) {
      if (!this.hasAttribute('aberto')) {
        this.setAttribute('aberto', '');
      }
    } else {
      this.removeAttribute('aberto');
      this.removeAttribute('open');
    }
  }

  get posicao(): PosicaoDrawer {
    const p = (this.getAttribute('posicao') || this.getAttribute('position') || 'direita').toLowerCase();
    if (p === 'esquerda' || p === 'left') return 'esquerda';
    if (p === 'baixo' || p === 'bottom') return 'baixo';
    if (p === 'cima' || p === 'top') return 'cima';
    return 'direita';
  }

  set posicao(val: PosicaoDrawer) {
    this.setAttribute('posicao', val);
  }

  /** Abre o drawer programaticamente. */
  public abrir() {
    this.aberto = true;
  }

  /** Fecha o drawer programaticamente. */
  public fechar() {
    this.aberto = false;
  }

  /** Alterna o estado de abertura do drawer. */
  public alternar() {
    if (this.aberto) this.fechar();
    else this.abrir();
  }

  private aoAbrir() {
    this._estaAberto = true;
    const ativo = elementoAtivoProfundo();
    this._elementoGatilho = ativo && ativo !== document.body && !this.contains(ativo) ? ativo : null;

    this.dispatchEvent(
      new CustomEvent('ui-abrir', {
        bubbles: true,
        composed: true
      })
    );

    if (this._timerFocoInicial !== null) {
      clearTimeout(this._timerFocoInicial);
    }
    this._timerFocoInicial = setTimeout(() => {
      this._timerFocoInicial = null;
      if (!this.isConnected || !this._estaAberto) return;
      focarConteudoInicialDrawer(this.shadowRoot!, this.painelElement);
    }, 0);
  }

  private aoFechar() {
    this._estaAberto = false;
    if (this._timerFocoInicial !== null) {
      clearTimeout(this._timerFocoInicial);
      this._timerFocoInicial = null;
    }

    this.dispatchEvent(
      new CustomEvent('ui-fechar', {
        bubbles: true,
        composed: true
      })
    );

    const gatilho = this._elementoGatilho;
    this._elementoGatilho = null;
    const ativo = document.activeElement;
    const focoPerdido = !ativo || ativo === document.body || ativo === this || this.contains(ativo);
    if (gatilho?.isConnected && focoPerdido) {
      gatilho.focus();
    }
  }

  private syncState() {
    const isAberto = this.aberto;
    const tituloText = this.getAttribute('titulo') || this.getAttribute('title') || '';
    const descText = this.getAttribute('descricao') || this.getAttribute('description') || '';
    const largura = (this.getAttribute('largura') || this.getAttribute('width') || '').trim();

    // Acessibilidade
    this.painelElement.setAttribute('aria-hidden', String(!isAberto));
    aplicarDegradeNoElemento(this, this.painelElement);

    const ariaLabel = this.getAttribute('aria-label') || this.getAttribute('rotulo');
    const ariaLabelledby = this.getAttribute('aria-labelledby');

    if (tituloText) {
      this.tituloElement.textContent = tituloText;
      this.tituloElement.style.display = 'block';
    } else {
      this.tituloElement.textContent = '';
      this.tituloElement.style.display = 'none';
    }

    if (ariaLabel) {
      this.painelElement.setAttribute('aria-label', ariaLabel);
      this.painelElement.removeAttribute('aria-labelledby');
    } else if (ariaLabelledby) {
      this.painelElement.setAttribute('aria-labelledby', ariaLabelledby);
      this.painelElement.removeAttribute('aria-label');
    } else if (tituloText) {
      this.painelElement.setAttribute('aria-labelledby', this._tituloId);
      this.painelElement.removeAttribute('aria-label');
    } else {
      this.painelElement.removeAttribute('aria-labelledby');
      this.painelElement.setAttribute('aria-label', 'Painel lateral');
    }

    if (descText) {
      this.descricaoElement.textContent = descText;
      this.descricaoElement.style.display = 'block';
      this.painelElement.setAttribute('aria-describedby', this._descricaoId);
    } else {
      this.descricaoElement.textContent = '';
      this.descricaoElement.style.display = 'none';
      this.painelElement.removeAttribute('aria-describedby');
    }

    // Largura inline opcional com proteção contra valores inválidos
    if (largura) {
      const larguraNum = Number(largura);
      const valorCss = !isNaN(larguraNum) && isFinite(larguraNum) && larguraNum > 0
        ? `${larguraNum}px`
        : largura;
      this.style.setProperty('--ui-drawer-largura', valorCss);
    } else {
      this.style.removeProperty('--ui-drawer-largura');
    }

    // Ocultar rodapé se vazio
    if (this.footerElement) {
      const hasFooterContent =
        this.footerSlots.some((s) => {
          const nodes = s.assignedNodes({ flatten: true });
          return nodes.some((node) => node.nodeType === Node.ELEMENT_NODE || (node.textContent && node.textContent.trim() !== ''));
        }) || this.querySelector('[slot="rodape"], [slot="footer"]') !== null;

      this.footerElement.style.display = hasFooterContent ? 'flex' : 'none';
    }

    // Transição de abertura/fechamento unificada
    if (isAberto && !this._estaAberto) {
      this.aoAbrir();
    } else if (!isAberto && this._estaAberto) {
      this.aoFechar();
    }

    // Bloqueio de rolagem do body coordenado
    UIDrawer.atualizarScrollLock();
  }

  public static atualizarScrollLock() {
    atualizarScrollLockDrawer();
  }

  private handleBackdropClick = (e: MouseEvent) => {
    e.stopPropagation();
    const isEstatico = this.hasAttribute('estatico') || this.hasAttribute('static');
    if (!isEstatico) {
      this.fechar();
    }
  };

  private handleCloseClick = (e: MouseEvent) => {
    e.stopPropagation();
    this.fechar();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (!this.aberto) return;
    if (!isTopMostDrawer(this)) return;

    if (e.key === 'Escape') {
      const isEstatico = this.hasAttribute('estatico') || this.hasAttribute('static');
      if (!isEstatico) {
        this.fechar();
        e.stopImmediatePropagation();
      }
    } else if (e.key === 'Tab') {
      this._focables = obterElementosFocaveis(this.shadowRoot!, this);
      gerenciarTabTrap(e, this._focables, this, this.shadowRoot!);
    }
  };
}

// Aliases W3C através de subclasses
export class UISheet extends UIDrawer {}
export class UIPainelLateral extends UIDrawer {}
export class UIGaveta extends UIDrawer {}

definirCustomElement('ui-drawer', UIDrawer);
definirCustomElement('ui-sheet', UISheet);
definirCustomElement('ui-painel-lateral', UIPainelLateral);
definirCustomElement('ui-gaveta', UIGaveta);

export * from './drawer-acessibilidade';
