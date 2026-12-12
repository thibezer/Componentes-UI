import type L from 'leaflet';
import { leafletCss } from '../../core/leaflet-style';
import estilos from './ui-mapa.css?inline';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { carregarLeafletTipado } from './mapa-leaflet';
import { obterBasemaps } from './mapa-basemaps';
import { lerCamadas, lerVista } from './mapa-atributos';
import type { LeafletModulo } from './tipos';

const ROTULO_PADRAO = 'Mapa';

const AVISO_SEM_LEAFLET = `
  <div class="ui-mapa-aviso">
    <span class="ui-mapa-aviso-icone" aria-hidden="true">🗺️</span>
    <strong class="ui-mapa-aviso-titulo">Leaflet não encontrado</strong>
    <span class="ui-mapa-aviso-texto">Para utilizar o componente <code>&lt;ui-mapa&gt;</code>, instale a biblioteca <code>leaflet</code> ou inclua seu script no HTML: <code>&lt;script src=".../leaflet.js"&gt;&lt;/script&gt;</code>.</span>
  </div>
`;

let folhaEstilosCache: CSSStyleSheet | null | undefined;
let templateComEstiloCache: HTMLTemplateElement | null = null;
let templateSemEstiloCache: HTMLTemplateElement | null = null;

function obterFolhaEstilosMapa(): CSSStyleSheet | null {
  if (folhaEstilosCache !== undefined) return folhaEstilosCache;
  if (typeof CSSStyleSheet === 'undefined') {
    folhaEstilosCache = null;
    return null;
  }
  try {
    const sheet = new CSSStyleSheet();
    if (typeof sheet.replaceSync === 'function') {
      sheet.replaceSync(`${leafletCss}\n${estilos}`);
      folhaEstilosCache = sheet;
      return sheet;
    }
  } catch {
    // Fallback para ambientes sem CSSStyleSheet construtível
  }
  folhaEstilosCache = null;
  return null;
}

function obterTemplateMapa(incluirStyleInline: boolean): HTMLTemplateElement {
  const cached = incluirStyleInline ? templateComEstiloCache : templateSemEstiloCache;
  if (cached) return cached;

  const tpl = document.createElement('template');
  tpl.innerHTML = `${incluirStyleInline ? `<style>${leafletCss}\n${estilos}</style>` : ''}
    <div class="ui-mapa-container" id="map-container" part="base" role="region"></div>
    <div style="display: none;"><slot></slot></div>
  `;
  if (incluirStyleInline) templateComEstiloCache = tpl;
  else templateSemEstiloCache = tpl;
  return tpl;
}

/**
 * Mapa Leaflet encapsulado. Aceita `<ui-mapa-marcador>` e `<ui-mapa-linha>` como filhos.
 *
 * @attr {number} lat - Latitude do centro (-90..90; inválida cai no padrão).
 * @attr {number} lng - Longitude do centro (-180..180; inválida cai no padrão).
 * @attr {number} zoom - Zoom inicial (0..22; inválido cai no padrão).
 * @attr {string} camadas - Camadas base separadas por vírgula (`osm`, `satelite`, `topografia`, `ruas`).
 * @attr {string} aria-label - Nome acessível da região do mapa (padrão: "Mapa").
 * @fires ui-mapa-pronto - O mapa foi criado (`detail.map`); é emitido de novo se o elemento for reconectado.
 * @fires ui-mapa-erro - Falha ao carregar o Leaflet, inicializar o mapa ou aplicar camadas/vista (`detail.motivo`: `leaflet-ausente`, `erro-inicializacao`, `erro-camadas`, `erro-vista`; `detail.erro`).
 * @csspart base - Contêiner interno do mapa Leaflet.
 */
export class UIMapa extends SafeHTMLElement {
  static get observedAttributes() {
    return ['lat', 'lng', 'zoom', 'camadas', 'aria-label'];
  }

  private mapContainer: HTMLDivElement;
  private mapInstance: L.Map | null = null;
  private leafletModulo: LeafletModulo | null = null;
  private camadasAtivasInstancias: L.TileLayer[] = [];
  private controleCamadas: L.Control.Layers | null = null;
  private _initTimer: ReturnType<typeof setTimeout> | null = null;
  private _resizeObserver?: ResizeObserver;
  private _resizeTimer?: ReturnType<typeof setTimeout>;
  private _invalidarTimer?: ReturnType<typeof setTimeout>;
  /** Verdadeiro enquanto `centralizar()` grava lat/lng/zoom: a vista é aplicada uma só vez no fim. */
  private _emLote = false;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    const folha = obterFolhaEstilosMapa();
    const raizComAdotadas = shadow as ShadowRoot & { adoptedStyleSheets?: CSSStyleSheet[] };
    let usouAdotada = false;
    if (folha && Array.isArray(raizComAdotadas.adoptedStyleSheets)) {
      try {
        raizComAdotadas.adoptedStyleSheets = [...raizComAdotadas.adoptedStyleSheets, folha];
        usouAdotada = true;
      } catch {
        usouAdotada = false;
      }
    }
    shadow.appendChild(obterTemplateMapa(!usouAdotada).content.cloneNode(true));
    this.mapContainer = shadow.getElementById('map-container') as HTMLDivElement;
    this.sincronizarRotulo();
  }

  connectedCallback() {
    this.sincronizarRotulo();
    // Timeout para garantir que o elemento está renderizado e tem dimensões
    this._initTimer = setTimeout(() => {
      this._initTimer = null;
      void this.initMap();
    }, 0);
  }

  disconnectedCallback() {
    if (this._initTimer) {
      clearTimeout(this._initTimer);
      this._initTimer = null;
    }
    this._resizeObserver?.disconnect();
    this._resizeObserver = undefined;
    if (this._resizeTimer) clearTimeout(this._resizeTimer);
    if (this._invalidarTimer) clearTimeout(this._invalidarTimer);
    this._resizeTimer = undefined;
    this._invalidarTimer = undefined;
    this.camadasAtivasInstancias = [];
    this.controleCamadas = null;
    this.leafletModulo = null;
    const mapa = this.mapInstance;
    this.mapInstance = null;
    try {
      mapa?.remove();
    } catch {
      // Leaflet falhou ao se desmontar: o elemento segue sem mapa e pode ser reconectado
    }
  }

  attributeChangedCallback(name: string, oldVal: string | null, newVal: string | null) {
    if (oldVal === newVal) return;
    if (name === 'aria-label') {
      this.sincronizarRotulo();
      return;
    }
    if (!this.mapInstance) return;
    if (name === 'camadas') {
      if (this.leafletModulo) {
        try {
          this.aplicarCamadas(this.leafletModulo, this.mapInstance);
        } catch (erro) {
          this.emitirErro('erro-camadas', erro);
        }
      }
      return;
    }
    if (this._emLote) return;
    this.aplicarVista();
  }

  private aplicarVista(): void {
    if (!this.mapInstance) return;
    const v = lerVista(this.getAttribute('lat'), this.getAttribute('lng'), this.getAttribute('zoom'));
    try {
      this.mapInstance.setView([v.lat, v.lng], v.zoom);
    } catch (erro) {
      this.emitirErro('erro-vista', erro);
    }
  }

  private emitirErro(motivo: string, erro?: unknown): void {
    this.dispatchEvent(new CustomEvent('ui-mapa-erro', {
      detail: erro === undefined ? { motivo } : { motivo, erro },
      bubbles: true,
      composed: true
    }));
  }

  /** Nome acessível da região: o `aria-label` do host ou "Mapa". */
  private sincronizarRotulo(): void {
    this.mapContainer?.setAttribute('aria-label', this.getAttribute('aria-label') || ROTULO_PADRAO);
  }

  private aplicarCamadas(L: LeafletModulo, mapa: L.Map): void {
    for (const layer of this.camadasAtivasInstancias) {
      if (mapa.hasLayer(layer)) mapa.removeLayer(layer);
    }
    this.camadasAtivasInstancias = [];
    if (this.controleCamadas) {
      this.controleCamadas.remove();
      this.controleCamadas = null;
    }

    const basemaps = obterBasemaps(L);
    const camadasAtivas = lerCamadas(this.getAttribute('camadas'), Object.keys(basemaps));

    // A primeira camada da lista é a visível; as demais entram no controle de camadas
    const principal = basemaps[camadasAtivas[0]].layer();
    principal.addTo(mapa);
    this.camadasAtivasInstancias.push(principal);

    if (camadasAtivas.length > 1) {
      const baseMaps: Record<string, L.TileLayer> = { [basemaps[camadasAtivas[0]].nome]: principal };
      for (const chave of camadasAtivas.slice(1)) {
        const extra = basemaps[chave].layer();
        baseMaps[basemaps[chave].nome] = extra;
        this.camadasAtivasInstancias.push(extra);
      }
      this.controleCamadas = L.control.layers(baseMaps, undefined, { position: 'topright' }).addTo(mapa);
    }
  }

  private async initMap(): Promise<void> {
    if (this.mapInstance) return;

    const L = await carregarLeafletTipado();
    // desconectado (ou já inicializado por outra chamada) enquanto o Leaflet carregava: não cria mapa órfão
    if (!this.isConnected || this.mapInstance) return;

    if (!L) {
      this.mapContainer.innerHTML = AVISO_SEM_LEAFLET;
      this.emitirErro('leaflet-ausente');
      return;
    }

    let mapa: L.Map | null = null;
    try {
      this.mapContainer.replaceChildren();
      const v = lerVista(this.getAttribute('lat'), this.getAttribute('lng'), this.getAttribute('zoom'));
      mapa = L.map(this.mapContainer).setView([v.lat, v.lng], v.zoom);
      this.mapInstance = mapa;
      this.leafletModulo = L;

      this.aplicarCamadas(L, mapa);

      // Contorno para o problema do caminho das imagens do Leaflet no Webpack/Vite
      if (L.Icon?.Default && !L.Icon.Default.imagePath) {
        L.Icon.Default.imagePath = 'https://unpkg.com/leaflet@1.9.4/dist/images/';
      }

      // Monitora redimensionamento do contêiner com ResizeObserver
      if (typeof ResizeObserver !== 'undefined') {
        this._resizeObserver = new ResizeObserver(() => {
          if (this._resizeTimer) clearTimeout(this._resizeTimer);
          this._resizeTimer = setTimeout(() => this.mapInstance?.invalidateSize(), 60);
        });
        this._resizeObserver.observe(this.mapContainer);
      }

      // Força a atualização de tamanho após a inicialização
      this._invalidarTimer = setTimeout(() => this.mapInstance?.invalidateSize(), 100);

      // Notifica elementos filhos ou containers que o mapa está pronto
      this.dispatchEvent(new CustomEvent('ui-mapa-pronto', {
        detail: { map: mapa },
        bubbles: true,
        composed: true
      }));
    } catch (erro) {
      this._resizeObserver?.disconnect();
      this._resizeObserver = undefined;
      this.mapInstance = null;
      this.leafletModulo = null;
      this.camadasAtivasInstancias = [];
      this.controleCamadas = null;
      // Libera o contêiner: sem isso o Leaflet recusa recriar o mapa ("Map container is already initialized")
      try {
        mapa?.remove();
      } catch {
        // contêiner meio montado: nada mais a desfazer
      }
      this.emitirErro('erro-inicializacao', erro);
    }
  }

  /** Centraliza o mapa em novas coordenadas (ignora valores fora do domínio). */
  public centralizar(lat: number, lng: number, zoom?: number): void {
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) {
      return;
    }
    this._emLote = true;
    try {
      this.setAttribute('lat', String(lat));
      this.setAttribute('lng', String(lng));
      if (zoom !== undefined && Number.isFinite(zoom) && zoom >= 0 && zoom <= 22) {
        this.setAttribute('zoom', String(Math.trunc(zoom)));
      }
    } finally {
      this._emLote = false;
    }
    this.aplicarVista();
  }

  /** Força o recálculo de dimensões do contêiner Leaflet. */
  public invalidarTamanho(): void {
    this.mapInstance?.invalidateSize();
  }

  public getMap(): L.Map | null {
    return this.mapInstance;
  }
}

definirCustomElement('ui-mapa', UIMapa);
