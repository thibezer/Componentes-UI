/* ====================================================
   UI Seletor de Mapa Base - Web Component Nativo W3C
   Controle flutuante/discreto para seleção de mapas base
   ==================================================== */

import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento, ehAtributoDegrade } from '../../core/degrade';
import { ListenerBag } from '../../core/listener-bag';
import { alternarPart } from '../../core/parts';
import estilos from './ui-seletor-mapa-base.css?inline';
import {
  MapaBaseItem,
  PosicaoSeletorMapaBase,
  DetalheEventoMapaBaseAlterado
} from './tipos';
import {
  CENTRO_MINIATURA_PADRAO,
  decidirAbertura,
  lerCentroMiniatura,
  textoContagem,
  tileDoPonto,
  type TileXYZ
} from './seletor-mapa-base-util';
import {
  ICONE_CAD,
  ICONE_CHEVRON,
  ICONE_GLOBO,
  construirItemLista,
  construirMiniaturaGatilho,
  criarIconeFallback,
  normalizarMapasBase
} from './seletor-mapa-base-render';

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';

export const MAPAS_BASE_PADRAO: MapaBaseItem[] = [
  {
    id: 'none',
    nome: 'Sem Mapa',
    descricao: 'Tela CAD neutra com grade quadriculada'
  },
  {
    id: 'google_satelite_puro',
    nome: 'Google Puro',
    descricao: 'Satélite limpo sem ruas ou rótulos',
    tileUrl: 'https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}'
  },
  {
    id: 'google_satelite',
    nome: 'Google Híbrido',
    descricao: 'Satélite com nomes de ruas e divisas',
    tileUrl: 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}'
  },
  {
    id: 'satelite',
    nome: 'Esri Satélite',
    descricao: 'Imagens orbitais de alta resolução',
    tileUrl: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`
  },
  {
    id: 'osm',
    nome: 'OpenStreetMap',
    descricao: 'Mapa viário e urbano colaborativo',
    tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
  },
  {
    id: 'topografia',
    nome: 'Topografia',
    descricao: 'Curvas de nível e relevo sombreado',
    tileUrl: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png'
  },
  {
    id: 'dark',
    nome: 'Dark Canvas',
    descricao: 'Mapa escuro de alto contraste para CAD',
    tileUrl: `${ESRI}/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`
  }
];

const HTML_INTERNO = `
  <div class="ui-basemap-wrapper" id="basemap-wrapper">
    <button class="ui-basemap-trigger" id="basemap-trigger" part="base" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="basemap-list" title="Alternar Mapa Base">
      <span class="ui-basemap-thumb-container" id="thumb-container" part="miniatura"></span>
      <span class="ui-basemap-label" id="basemap-label" part="rotulo">Esri Satélite</span>
      <span class="ui-basemap-chevron">${ICONE_CHEVRON}</span>
    </button>

    <div class="ui-basemap-popover" id="basemap-popover" part="lista">
      <div class="ui-basemap-popover-header" part="cabecalho">
        <span class="ui-basemap-popover-titulo">Mapa Base</span>
        <span class="ui-basemap-popover-badge" id="popover-count"></span>
      </div>
      <div class="ui-basemap-list" id="basemap-list" role="listbox" aria-label="Selecione o Mapa Base"></div>
    </div>
  </div>
`;

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;

function montarShadowSeletor(shadow: ShadowRoot, cssText: string): void {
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
      _templateCache.innerHTML = HTML_INTERNO;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${cssText}</style>${HTML_INTERNO}`;
}

/**
 * Seletor discreto/flutuante para alternar mapas base.
 *
 * @tag ui-seletor-mapa-base
 * @alias ui-mapa-base
 *
 * @csspart base - Botão gatilho que exibe o mapa base ativo.
 * @csspart miniatura - Contêiner da miniatura/ícone no gatilho.
 * @csspart rotulo - Texto do nome do mapa base ativo no gatilho.
 * @csspart lista - Popover com as opções de mapas base disponíveis.
 * @csspart cabecalho - Cabeçalho do popover com título e contador.
 * @csspart item - Cada opção de mapa base na lista.
 * @csspart item-ativo - Estado ativo exposto na opção selecionada.
 *
 * @attr {string} mapa-base-ativo - ID do mapa base ativo (sinônimo: `valor`).
 * @attr {string} posicao - `auto` | `inline` | `bottom-left` | `bottom-right` | `top-left` | `top-right`.
 * @attr {boolean} aberto - Controla a abertura do popover.
 * @attr {boolean} compacto - Exibe apenas o ícone circular no gatilho.
 * @attr {boolean} desabilitado - Desabilita o seletor e fecha o popover.
 * @attr {string} centro-miniatura - `"lat,lng[,zoom]"`: ponto cujo tile real vira a miniatura dos itens com `tileUrl` (padrão `0,0,2`).
 *
 * @fires ui-mapa-base-alterado - Emitido ao selecionar um novo mapa base (`detail: { mapaBaseId, item }`).
 * @fires change - Emitido em conjunto com `ui-mapa-base-alterado` (`detail: { value }`).
 */
export class UISeletorMapaBase extends SafeHTMLElement {
  static get observedAttributes() {
    return [
      'mapa-base-ativo',
      'valor',
      'posicao',
      'aberto',
      'compacto',
      'desabilitado',
      'centro-miniatura',
      ...ATRIBUTOS_DEGRADE
    ];
  }

  private shadow: ShadowRoot;
  private listeners = new ListenerBag();
  private _mapasBase: MapaBaseItem[] = [...MAPAS_BASE_PADRAO];
  private wrapperEl!: HTMLDivElement;
  private triggerBtn!: HTMLButtonElement;
  private popoverEl!: HTMLDivElement;
  private listEl!: HTMLDivElement;
  private thumbEl!: HTMLElement;
  private labelEl!: HTMLSpanElement;
  /** As miniaturas da lista só são pedidas na 1ª abertura (não disputam rede com o mapa na carga da página). */
  private miniaturasLiberadas = false;
  /** Lista mudou (centro/catálogo) com o popover fechado: re-renderiza na próxima abertura. */
  private opcoesPendentes = false;
  private tileMiniatura: TileXYZ = tileDoPonto(CENTRO_MINIATURA_PADRAO.lat, CENTRO_MINIATURA_PADRAO.lng, CENTRO_MINIATURA_PADRAO.zoom);

  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: 'open' });
    montarShadowSeletor(this.shadow, estilos);

    this.wrapperEl = this.shadow.getElementById('basemap-wrapper') as HTMLDivElement;
    this.triggerBtn = this.shadow.getElementById('basemap-trigger') as HTMLButtonElement;
    this.popoverEl = this.shadow.getElementById('basemap-popover') as HTMLDivElement;
    this.listEl = this.shadow.getElementById('basemap-list') as HTMLDivElement;
    this.thumbEl = this.shadow.getElementById('thumb-container') as HTMLElement;
    this.labelEl = this.shadow.getElementById('basemap-label') as HTMLSpanElement;
  }

  connectedCallback(): void {
    this.tileMiniatura = this.calcularTileMiniatura();
    aplicarDegradeNoElemento(this, this.triggerBtn);
    aplicarDegradeNoElemento(this, this.popoverEl);
    this.triggerBtn.disabled = this.desabilitado;
    this.triggerBtn.classList.toggle('compacto', this.compacto);
    this.atualizarPosicaoClasses();
    this.renderizarOpcoes();
    this.atualizarGatilho();
    if (this.desabilitado && this.aberto) {
      this.fechar();
    } else if (this.aberto && !this.desabilitado) {
      this.aplicarEstadoAberto(true);
    }
    this.conectarEventos();
  }

  disconnectedCallback(): void {
    this.listeners.cleanup();
  }

  attributeChangedCallback(name: string, oldVal: string | null, newVal: string | null): void {
    if (oldVal === newVal) return;

    if (ehAtributoDegrade(name)) {
      aplicarDegradeNoElemento(this, this.triggerBtn);
      aplicarDegradeNoElemento(this, this.popoverEl);
      return;
    }

    if (name === 'mapa-base-ativo' || name === 'valor') {
      this.atualizarSelecaoVisual();
      this.atualizarGatilho();
    } else if (name === 'posicao') {
      this.atualizarPosicaoClasses();
    } else if (name === 'aberto') {
      const estaAberto = newVal !== null && newVal !== 'false';
      this.aplicarEstadoAberto(estaAberto && !this.desabilitado);
    } else if (name === 'compacto') {
      this.triggerBtn.classList.toggle('compacto', newVal !== null && newVal !== 'false');
    } else if (name === 'centro-miniatura') {
      const novo = this.calcularTileMiniatura();
      const t = this.tileMiniatura;
      if (novo.z === t.z && novo.x === t.x && novo.y === t.y) return; // mesmo tile: não recarrega imagens
      this.tileMiniatura = novo;
      this.renderizarOpcoesSeVisivel();
      this.atualizarGatilho();
    } else if (name === 'desabilitado') {
      const desabilitado = newVal !== null && newVal !== 'false';
      this.triggerBtn.disabled = desabilitado;
      if (desabilitado) this.fechar();
    }
  }

  // --- Getters e Setters de Propriedades ---

  public get mapaBaseAtivo(): string {
    return this.getAttribute('mapa-base-ativo') || this.getAttribute('valor') || 'satelite';
  }

  public set mapaBaseAtivo(id: string) {
    if (typeof id !== 'string' || !id.trim()) {
      this.removeAttribute('mapa-base-ativo');
      this.removeAttribute('valor');
      return;
    }
    this.setAttribute('mapa-base-ativo', id);
    this.setAttribute('valor', id);
  }

  public get valor(): string {
    return this.mapaBaseAtivo;
  }

  public set valor(id: string) {
    this.mapaBaseAtivo = id;
  }

  public get posicao(): PosicaoSeletorMapaBase {
    return (this.getAttribute('posicao') as PosicaoSeletorMapaBase) || 'inline';
  }

  public set posicao(pos: PosicaoSeletorMapaBase) {
    if (typeof pos !== 'string' || !pos.trim()) {
      this.removeAttribute('posicao');
      return;
    }
    this.setAttribute('posicao', pos);
  }

  public get aberto(): boolean {
    return this.hasAttribute('aberto') && this.getAttribute('aberto') !== 'false';
  }

  public set aberto(valor: boolean) {
    if (valor) {
      this.setAttribute('aberto', '');
    } else {
      this.removeAttribute('aberto');
    }
  }

  public get compacto(): boolean {
    return this.hasAttribute('compacto') && this.getAttribute('compacto') !== 'false';
  }

  public set compacto(valor: boolean) {
    if (valor) {
      this.setAttribute('compacto', '');
    } else {
      this.removeAttribute('compacto');
    }
  }

  public get desabilitado(): boolean {
    return this.hasAttribute('desabilitado') && this.getAttribute('desabilitado') !== 'false';
  }

  public set desabilitado(valor: boolean) {
    if (valor) this.setAttribute('desabilitado', '');
    else this.removeAttribute('desabilitado');
  }

  public get mapasBase(): MapaBaseItem[] {
    return this._mapasBase;
  }

  public definirMapasBase(novosMapas: MapaBaseItem[]): void {
    if (!Array.isArray(novosMapas)) return;
    this._mapasBase = normalizarMapasBase(novosMapas);
    this.renderizarOpcoesSeVisivel();
    this.atualizarGatilho();
  }

  // --- Ações Públicas ---

  public abrir(): void {
    if (this.desabilitado) return;
    this.aberto = true;
  }

  public fechar(): void {
    this.aberto = false;
  }

  public alternar(): void {
    if (this.aberto) this.fechar();
    else this.abrir();
  }

  public selecionar(mapaBaseId: string): void {
    if (typeof mapaBaseId !== 'string' || !mapaBaseId) {
      this.fechar();
      return;
    }
    if (this.mapaBaseAtivo === mapaBaseId) {
      this.fechar();
      return;
    }
    const item = this._mapasBase.find((m) => m.id === mapaBaseId);
    if (!item) return; // id fora da lista: não vira mapa ativo nem dispara evento
    this.mapaBaseAtivo = mapaBaseId;

    const detalhe: DetalheEventoMapaBaseAlterado = { mapaBaseId, item };
    this.dispatchEvent(new CustomEvent('ui-mapa-base-alterado', {
      detail: detalhe,
      bubbles: true,
      composed: true
    }));
    this.dispatchEvent(new CustomEvent('change', {
      detail: { value: mapaBaseId },
      bubbles: true,
      composed: true
    }));

    this.fechar();
  }

  // --- Renderização Interna ---

  private calcularTileMiniatura(): TileXYZ {
    const c = lerCentroMiniatura(this.getAttribute('centro-miniatura')) ?? CENTRO_MINIATURA_PADRAO;
    return tileDoPonto(c.lat, c.lng, c.zoom);
  }

  /** `inline`/`auto` (ou valor desconhecido) decidem a direção ao abrir; as posições de canto são fixas. */
  private posicaoAutomatica(): boolean {
    return !['bottom-left', 'bottom-right', 'top-left', 'top-right'].includes(this.posicao);
  }

  private atualizarPosicaoClasses(): void {
    const pos = this.posicao;
    const auto = this.posicaoAutomatica();
    const direcao = this.wrapperEl.classList.contains('abre-baixo') ? 'abre-baixo' : 'abre-cima';
    this.wrapperEl.className = `ui-basemap-wrapper pos-${auto ? 'auto' : pos}${auto ? ` ${direcao}` : ''}`;
  }

  /** Mede o espaço na janela e escolhe abrir para cima ou para baixo; limita a lista ao espaço disponível. */
  private ajustarDirecao(): void {
    if (!this.posicaoAutomatica() || typeof window === 'undefined') return;
    try {
      const r = this.triggerBtn.getBoundingClientRect();
      const alturaJanela = window.innerHeight || document.documentElement.clientHeight || 0;
      if (!alturaJanela || (!r.width && !r.height)) return; // sem layout (SSR/testes): mantém o padrão
      const margem = 16;
      const acima = r.top - margem;
      const abaixo = alturaJanela - r.bottom - margem;
      this.listEl.style.maxHeight = '';
      const direcao = decidirAbertura(acima, abaixo, this.popoverEl.offsetHeight + 8);
      this.wrapperEl.classList.toggle('abre-cima', direcao === 'cima');
      this.wrapperEl.classList.toggle('abre-baixo', direcao === 'baixo');
      const espaco = (direcao === 'cima' ? acima : abaixo) - 8;
      const extra = this.popoverEl.offsetHeight - this.listEl.offsetHeight; // cabeçalho + respiro
      if (this.popoverEl.offsetHeight > espaco) {
        this.listEl.style.maxHeight = `${Math.max(96, Math.floor(espaco - extra))}px`;
      }
    } catch {
      /* medida indisponível: mantém a direção atual */
    }
  }

  /** Fechado com miniaturas já liberadas: adia a troca de imagens para a próxima abertura. */
  private renderizarOpcoesSeVisivel(): void {
    if (this.miniaturasLiberadas && !this.aberto) {
      this.opcoesPendentes = true;
      return;
    }
    this.renderizarOpcoes();
  }

  private aplicarEstadoAberto(aberto: boolean): void {
    if (aberto && (!this.miniaturasLiberadas || this.opcoesPendentes)) {
      this.miniaturasLiberadas = true;
      this.opcoesPendentes = false;
      this.renderizarOpcoes();
    }
    if (aberto) this.ajustarDirecao();
    this.popoverEl.classList.toggle('aberto', aberto);
    this.triggerBtn.classList.toggle('active', aberto);
    this.triggerBtn.setAttribute('aria-expanded', String(aberto));
  }

  private atualizarGatilho(): void {
    const idAtual = this.mapaBaseAtivo;
    // id fora da lista: o gatilho fica genérico (nunca mostra outro mapa como se fosse o ativo)
    const ativo = this._mapasBase.find((m) => m.id === idAtual);

    if (ativo) {
      this.labelEl.textContent = ativo.nome;
      this.triggerBtn.title = ativo.descricao ? `Mapa Base: ${ativo.nome} (${ativo.descricao})` : `Mapa Base: ${ativo.nome}`;
    } else {
      this.labelEl.textContent = 'Mapa Base';
      this.triggerBtn.title = 'Alternar Mapa Base';
    }

    this.thumbEl.replaceChildren(construirMiniaturaGatilho(ativo, this.tileMiniatura));
  }

  private renderizarOpcoes(): void {
    const countBadge = this.shadow.getElementById('popover-count');
    if (countBadge) {
      countBadge.textContent = textoContagem(this._mapasBase.length);
    }

    const idAtivo = this.mapaBaseAtivo;
    const indiceAtivo = this._mapasBase.findIndex((item) => item.id === idAtivo);
    const indiceTab = indiceAtivo >= 0 ? indiceAtivo : 0;

    const fragment = document.createDocumentFragment();
    this._mapasBase.forEach((item, idx) => {
      fragment.appendChild(
        construirItemLista(
          item,
          item.id === idAtivo,
          idx === indiceTab ? 0 : -1,
          this.miniaturasLiberadas,
          this.tileMiniatura
        )
      );
    });
    this.listEl.replaceChildren(fragment);
  }

  private focarItem(destino: 'ativo' | 'proximo' | 'anterior' | 'primeiro' | 'ultimo'): void {
    const itens = Array.from(this.listEl.querySelectorAll<HTMLElement>('.ui-basemap-item'));
    if (itens.length === 0) return;
    const atual = itens.indexOf(this.shadow.activeElement as HTMLElement);
    let alvo: number;
    switch (destino) {
      case 'ativo': alvo = Math.max(0, itens.findIndex((i) => i.classList.contains('active'))); break;
      case 'proximo': alvo = Math.min(itens.length - 1, atual + 1); break;
      case 'anterior': alvo = Math.max(0, atual - 1); break;
      case 'primeiro': alvo = 0; break;
      default: alvo = itens.length - 1;
    }
    itens.forEach((item, idx) => item.setAttribute('tabindex', idx === alvo ? '0' : '-1'));
    itens[alvo].focus();
  }

  private atualizarSelecaoVisual(): void {
    const idAtivo = this.mapaBaseAtivo;
    const items = Array.from(this.listEl.querySelectorAll<HTMLElement>('.ui-basemap-item'));
    const temAtivo = items.some((item) => item.getAttribute('data-id') === idAtivo);
    items.forEach((item, idx) => {
      const id = item.getAttribute('data-id');
      const isAtivo = id === idAtivo;
      item.classList.toggle('active', isAtivo);
      item.setAttribute('aria-selected', String(isAtivo));
      item.setAttribute('tabindex', isAtivo || (!temAtivo && idx === 0) ? '0' : '-1');
      alternarPart(item, 'item-ativo', isAtivo);
    });
  }

  private conectarEventos(): void {
    this.listeners.cleanup();

    // 1. Clique no botão de gatilho
    this.listeners.add(this.triggerBtn, 'click', (e: MouseEvent) => {
      e.stopPropagation();
      this.alternar();
      // Aberto pelo teclado (Enter/Espaço geram click sem posição): o foco entra na lista, no mapa ativo
      if (this.aberto && e.detail === 0) this.focarItem('ativo');
    });

    // 1b. Setas no gatilho fechado abrem a lista e focam o item ativo
    this.listeners.add(this.triggerBtn, 'keydown', (e: KeyboardEvent) => {
      if (this.desabilitado) return;
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !this.aberto) {
        e.preventDefault();
        this.abrir();
        this.focarItem('ativo');
      }
    });

    // 2. Clique em um item do mapa base
    this.listeners.add(this.listEl, 'click', (e: MouseEvent) => {
      const target = (e.target as HTMLElement).closest('.ui-basemap-item');
      if (!target) return;
      const id = target.getAttribute('data-id');
      if (id) {
        this.selecionar(id);
      }
    });

    // 3. Teclado nos itens: setas, Home/End e Enter/Espaço
    this.listeners.add(this.listEl, 'keydown', (e: KeyboardEvent) => {
      const navegacao: Record<string, 'proximo' | 'anterior' | 'primeiro' | 'ultimo'> = {
        ArrowDown: 'proximo', ArrowUp: 'anterior', Home: 'primeiro', End: 'ultimo'
      };
      if (navegacao[e.key]) {
        e.preventDefault();
        this.focarItem(navegacao[e.key]);
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        const target = (e.target as HTMLElement).closest('.ui-basemap-item');
        if (target) {
          e.preventDefault();
          const id = target.getAttribute('data-id');
          if (id) this.selecionar(id);
        }
      }
    });

    // 4. Click outside para fechar
    const handleClickOutside = (e: MouseEvent) => {
      if (!this.aberto) return;
      const path = e.composedPath();
      if (!path.includes(this)) {
        this.fechar();
      }
    };
    this.listeners.add(document, 'click', handleClickOutside);

    // Tab para fora do seletor fecha o popover (o foco não pode ficar num painel que continua aberto)
    this.listeners.add(this.wrapperEl, 'focusout', (e: FocusEvent) => {
      const destino = e.relatedTarget as Node | null;
      if (this.aberto && destino && !this.shadow.contains(destino) && !this.contains(destino)) this.fechar();
    });

    // Miniatura que não carregou (tile fora do ar, CSP, offline): troca pelo ícone neutro
    this.listeners.add(this.shadow, 'error', (e: Event) => {
      const img = e.target as HTMLElement | null;
      if (!img || img.tagName !== 'IMG') return;
      const mini = img.classList.contains('ui-basemap-thumb-mini');
      const fallback = criarIconeFallback(
        mini ? 'ui-basemap-thumb-mini fallback' : 'ui-basemap-item-preview-none',
        undefined,
        mini ? ICONE_GLOBO : ICONE_CAD
      );
      img.replaceWith(fallback);
    }, true);

    // 5. Tecla Escape para fechar
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.aberto) {
        e.stopPropagation();
        this.fechar();
        this.triggerBtn.focus();
      }
    };
    this.listeners.add(document, 'keydown', handleKeyDown);
  }
}

export class UIMapaBase extends UISeletorMapaBase {}

// Registro W3C
definirCustomElement('ui-seletor-mapa-base', UISeletorMapaBase);
definirCustomElement('ui-mapa-base', UIMapaBase);
