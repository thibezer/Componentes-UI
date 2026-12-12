import estilos from './ui-avatar.css?inline';
import { ListenerBag } from '../../core/listener-bag';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { escolherOpcao, escolherOpcaoOpcional } from '../../core/opcoes';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento } from '../../core/degrade';

const TAMANHOS = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
const STATUS = ['online', 'offline', 'ausente', 'ocupado'] as const;
/** Faixa aceita para tamanhos numéricos (px). */
const TAMANHO_MIN_PX = 8;
const TAMANHO_MAX_PX = 512;

export type TamanhoAvatar = (typeof TAMANHOS)[number];
export type FormatoAvatar = 'circulo' | 'quadrado' | 'squarecircle' | 'squarecircles' | 'squircle';
export type StatusAvatar = (typeof STATUS)[number];

export interface UIAvatarErroImagemDetail {
  src: string;
}

const HTML_INTERNO_AVATAR =
  '<div class="ui-avatar" part="base">' +
  '<span class="ui-avatar__content" part="conteudo"><slot></slot><span class="ui-avatar__fallback"></span></span>' +
  '</div>' +
  '<span class="ui-avatar__status" part="status" style="display: none;"></span>';

const SVG_FALLBACK_HTML = `
  <svg viewBox="0 0 24 24" width="60%" height="60%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
    <circle cx="12" cy="7" r="4"></circle>
  </svg>
`;

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;
let _fallbackSvgCache: HTMLTemplateElement | null = null;

function montarShadowAvatar(shadow: ShadowRoot, cssText: string): void {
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
      _templateCache.innerHTML = HTML_INTERNO_AVATAR;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${cssText}</style>${HTML_INTERNO_AVATAR}`;
}

function clonarSvgFallback(): Node {
  if (!_fallbackSvgCache) {
    _fallbackSvgCache = document.createElement('template');
    _fallbackSvgCache.innerHTML = SVG_FALLBACK_HTML.trim();
  }
  return _fallbackSvgCache.content.cloneNode(true);
}

/**
 * Avatar de usuário ou entidade com suporte a foto, iniciais automáticas, ícone padrão, slot customizado e status.
 *
 * @tag ui-avatar
 *
 * @attr {string} src - URL da imagem do avatar
 * @attr {string} nome - Nome completo para gerar iniciais e rótulo acessível (sinônimo: `name`)
 * @attr {string} tamanho - Tamanho predefinido (`xs` | `sm` | `md` | `lg` | `xl`) ou número em px de 8 a 512 (sinônimo: `size`)
 * @attr {string} formato - Formato do container: `circulo` | `quadrado` | `squarecircle` | `squircle`
 * @attr {string} status - Indicador de presença: `online` | `offline` | `ausente` | `ocupado`
 * @attr {boolean|string} degrade - Aplica degradê de superfície (aceita `gradiente` / `gradient`)
 * @attr {string} aria-label - Rótulo acessível customizado (sobrescreve o automático)
 *
 * @slot - Conteúdo personalizado (ex.: ícone ou badge) exibido quando não há imagem ativa
 *
 * @fires ui-erro-imagem - Disparado quando a imagem em `src` falha ao carregar (`{ src }`)
 *
 * @csspart base - O círculo/container do avatar.
 * @csspart conteudo - Área interna da imagem, slot ou iniciais.
 * @csspart status - Indicador de presença.
 *
 * @cssprop --ui-tamanho-avatar - Dimensão (largura e altura) do avatar
 * @cssprop --ui-avatar-font-size - Tamanho da fonte das iniciais
 * @cssprop --ui-avatar-fundo - Cor/gradiente de fundo do avatar
 * @cssprop --ui-avatar-raio-quadrado - Raio de borda no formato `quadrado`
 * @cssprop --ui-raio-squircle - Raio de borda no formato `squarecircle` / `squircle`
 */
export class UIAvatar extends SafeHTMLElement {
  static get observedAttributes() {
    return [
      'src',
      'nome',
      'name',
      'tamanho',
      'size',
      'formato',
      'status',
      'aria-label',
      'aria-hidden',
      'role',
      ...ATRIBUTOS_DEGRADE
    ];
  }

  private avatarElement: HTMLDivElement;
  private contentElement: HTMLSpanElement;
  private fallbackElement: HTMLSpanElement;
  private slotElement: HTMLSlotElement;
  private statusElement: HTMLSpanElement;
  private imgElement: HTMLImageElement | null = null;
  private listeners = new ListenerBag();
  private imgListeners = new ListenerBag();

  /** O que este componente escreveu em aria-label / role / aria-hidden (para distinguir do que o consumidor definiu). */
  private _rotuloAuto: string | null = null;
  private _roleAuto = false;
  private _ocultoAuto = false;
  private _sincronizando = false;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowAvatar(shadow, estilos);

    this.avatarElement = shadow.querySelector('.ui-avatar')!;
    this.contentElement = shadow.querySelector('.ui-avatar__content')!;
    this.fallbackElement = shadow.querySelector('.ui-avatar__fallback')!;
    this.slotElement = shadow.querySelector('slot')!;
    this.statusElement = shadow.querySelector('.ui-avatar__status')!;
  }

  connectedCallback() {
    this.listeners.cleanup();
    this.listeners.add(this.slotElement, 'slotchange', () => {
      this.syncState();
    });
    this.syncState();
  }

  disconnectedCallback() {
    this.listeners.cleanup();
    this.imgListeners.cleanup();
  }

  attributeChangedCallback(_name: string, _old: string | null, _value: string | null) {
    if (this._sincronizando) return;
    this.syncState();
  }

  get src(): string | null {
    return this.getAttribute('src');
  }

  set src(val: string | null) {
    if (val == null || val === '') this.removeAttribute('src');
    else this.setAttribute('src', val);
  }

  get nome(): string | null {
    return this.getAttribute('nome') ?? this.getAttribute('name');
  }

  set nome(val: string | null) {
    if (val == null || val === '') {
      this.removeAttribute('nome');
      this.removeAttribute('name');
    } else {
      this.setAttribute('nome', val);
    }
  }

  get name(): string | null {
    return this.nome;
  }

  set name(val: string | null) {
    this.nome = val;
  }

  get tamanho(): string | null {
    return this.getAttribute('tamanho') ?? this.getAttribute('size');
  }

  set tamanho(val: string | null) {
    if (val == null || val === '') {
      this.removeAttribute('tamanho');
      this.removeAttribute('size');
    } else {
      this.setAttribute('tamanho', val);
    }
  }

  get size(): string | null {
    return this.tamanho;
  }

  set size(val: string | null) {
    this.tamanho = val;
  }

  get formato(): string | null {
    return this.getAttribute('formato');
  }

  set formato(val: string | null) {
    if (val == null || val === '') this.removeAttribute('formato');
    else this.setAttribute('formato', val);
  }

  get status(): StatusAvatar | null {
    return escolherOpcaoOpcional(this.getAttribute('status'), STATUS);
  }

  set status(val: string | null) {
    if (val == null || val === '') this.removeAttribute('status');
    else this.setAttribute('status', val);
  }

  /** Iniciais por ponto de código (emoji e caracteres fora do BMP não são cortados ao meio). */
  private extrairIniciais(nome: string): string {
    const partes = nome.trim().split(/\s+/).filter(Boolean);
    if (partes.length === 0) return '?';
    if (partes.length === 1) {
      return Array.from(partes[0]).slice(0, 2).join('').toUpperCase();
    }
    const pri = Array.from(partes[0])[0];
    const ult = Array.from(partes[partes.length - 1])[0];
    return (pri + ult).toUpperCase();
  }

  private lerNome(): string {
    return (this.getAttribute('nome') || this.getAttribute('name') || '').trim();
  }

  private possuiConteudoSlot(): boolean {
    if (typeof this.slotElement.assignedNodes !== 'function') return false;
    const nos = this.slotElement.assignedNodes({ flatten: true });
    return nos.some(
      (no) => no.nodeType === 1 || (no.nodeType === 3 && Boolean(no.textContent?.trim()))
    );
  }

  /**
   * Nome acessível: com nome, o host é uma imagem nomeada ("Ana, online"); sem nome, é decorativo.
   * Um `aria-label`/`aria-hidden`/`role` definido pelo consumidor nunca é sobrescrito.
   */
  private sincronizarAcessibilidade(nome: string, status: string | null) {
    const rotuloAtual = this.getAttribute('aria-label');
    const rotuloDoConsumidor = rotuloAtual !== null && rotuloAtual !== this._rotuloAuto;
    const ocultoDoConsumidor = this.hasAttribute('aria-hidden') && !this._ocultoAuto;
    const roleDoConsumidor = this.hasAttribute('role') && !this._roleAuto;

    if (ocultoDoConsumidor) return;

    this._sincronizando = true;
    try {
      if (rotuloDoConsumidor) {
        if (this._ocultoAuto) {
          this.removeAttribute('aria-hidden');
          this._ocultoAuto = false;
        }
        if (!roleDoConsumidor) {
          this.setAttribute('role', 'img');
          this._roleAuto = true;
        }
        return;
      }

      if (nome) {
        const rotulo = status ? `${nome}, ${status}` : nome;
        if (!roleDoConsumidor) {
          this.setAttribute('role', 'img');
          this._roleAuto = true;
        }
        this.setAttribute('aria-label', rotulo);
        this._rotuloAuto = rotulo;
        if (this._ocultoAuto) {
          this.removeAttribute('aria-hidden');
          this._ocultoAuto = false;
        }
      } else {
        if (this._rotuloAuto !== null) this.removeAttribute('aria-label');
        this._rotuloAuto = null;
        if (this._roleAuto) {
          this.removeAttribute('role');
          this._roleAuto = false;
        }
        this.setAttribute('aria-hidden', 'true');
        this._ocultoAuto = true;
      }
    } finally {
      this._sincronizando = false;
    }
  }

  private limparImagem() {
    this.imgListeners.cleanup();
    if (this.imgElement) {
      this.imgElement.remove();
      this.imgElement = null;
    }
  }

  private syncState() {
    const src = (this.getAttribute('src') || '').trim();
    const nome = this.lerNome();
    const tamanhoBruto = (this.getAttribute('tamanho') || this.getAttribute('size') || 'md').trim().toLowerCase();
    const formato = this.getAttribute('formato');
    const status = escolherOpcaoOpcional(this.getAttribute('status'), STATUS);

    // Classes do avatar container
    this.avatarElement.className = 'ui-avatar';

    const nomeado = escolherOpcaoOpcional(tamanhoBruto, TAMANHOS);
    const numerico = parseInt(tamanhoBruto, 10);
    if (nomeado) {
      this.avatarElement.classList.add(`ui-avatar--${nomeado}`);
      this.avatarElement.style.removeProperty('--ui-tamanho-avatar');
    } else if (Number.isFinite(numerico) && numerico >= TAMANHO_MIN_PX && numerico <= TAMANHO_MAX_PX) {
      this.avatarElement.style.setProperty('--ui-tamanho-avatar', `${numerico}px`);
    } else {
      // inválido (negativo, zero, enorme, texto): usa o tamanho padrão
      this.avatarElement.classList.add(`ui-avatar--${escolherOpcao(null, TAMANHOS, 'md')}`);
      this.avatarElement.style.removeProperty('--ui-tamanho-avatar');
    }

    if (formato === 'quadrado') {
      this.avatarElement.classList.add('ui-avatar--quadrado');
    } else if (formato === 'squarecircle' || formato === 'squarecircles' || formato === 'squircle') {
      this.avatarElement.classList.add('ui-avatar--squarecircle');
    }

    aplicarDegradeNoElemento(this, this.avatarElement);

    // Renderização do Conteúdo (Foto vs Slot vs Iniciais vs Ícone Fallback)
    if (src) {
      this.slotElement.style.display = 'none';
      this.fallbackElement.style.display = 'none';
      this.fallbackElement.textContent = '';

      if (this.imgElement && this.imgElement.getAttribute('src') === src) {
        this.imgElement.alt = '';
      } else {
        this.limparImagem();
        const img = document.createElement('img');
        img.className = 'ui-avatar__img';
        img.src = src;
        // decorativa: o nome acessível está no host (role=img)
        img.alt = '';
        this.imgListeners.add(img, 'error', () => {
          if (!img.isConnected || (this.getAttribute('src') || '').trim() !== src) return;
          this.limparImagem();
          this.renderFallbackOuSlot(this.lerNome());
          this.dispatchEvent(
            new CustomEvent<UIAvatarErroImagemDetail>('ui-erro-imagem', {
              bubbles: true,
              composed: true,
              detail: { src }
            })
          );
        });
        this.imgElement = img;
        this.contentElement.appendChild(img);
      }
    } else {
      this.limparImagem();
      this.renderFallbackOuSlot(nome);
    }

    this.sincronizarAcessibilidade(nome, status);

    // Indicador de Status (decorativo: o estado vai no nome acessível do host)
    if (status) {
      this.statusElement.className = `ui-avatar__status ui-avatar__status--${status}`;
      this.statusElement.style.display = 'block';
      this.statusElement.setAttribute('aria-hidden', 'true');
    } else {
      this.statusElement.style.display = 'none';
    }
  }

  private renderFallbackOuSlot(nome: string) {
    if (this.possuiConteudoSlot()) {
      this.slotElement.style.display = '';
      this.fallbackElement.style.display = 'none';
      this.fallbackElement.textContent = '';
      return;
    }

    this.slotElement.style.display = 'none';
    this.fallbackElement.style.display = '';
    this.renderFallback(this.fallbackElement, nome);
  }

  private renderFallback(container: Element, nome: string) {
    if (nome) {
      container.textContent = this.extrairIniciais(nome);
    } else {
      container.textContent = '';
      container.appendChild(clonarSvgFallback());
    }
  }
}

definirCustomElement('ui-avatar', UIAvatar);
