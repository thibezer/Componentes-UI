import type L from 'leaflet';
import { parseCoordenada } from '../../gerencigeo-canvas/utils';
import { ListenerBag } from '../../core/listener-bag';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { obterLeaflet } from './mapa-leaflet';
import { COR_MARCADOR_PADRAO, corSegura } from './mapa-atributos';
import { criarIconeMarcador } from './mapa-icones';
import { VinculoMapaPai } from './mapa-vinculo-pai';
import type { FormatoMarcador } from './tipos';

/**
 * Marcador dentro de um `<ui-mapa>`.
 *
 * @attr {number} lat - Latitude (inválida: o marcador não é criado).
 * @attr {number} lng - Longitude.
 * @attr {string} titulo - Texto do popup e nome acessível do marcador (aria-label e title).
 * @attr {string} cor - Cor do ícone (hex, rgb/hsl ou nome; outro valor usa a cor padrão).
 * @attr {'pin'|'circle'} formato - Forma do ícone (padrão `pin`).
 * @fires ui-marcador-clique - Disparado ao clicar no marcador (`detail: { lat, lng, titulo }`).
 */
export class UIMapaMarcador extends SafeHTMLElement {
  static get observedAttributes() {
    return ['lat', 'lng', 'titulo', 'cor', 'formato'];
  }

  private marker: L.Marker | null = null;
  private mapaAtual: L.Map | null = null;
  private iconeListeners = new ListenerBag();
  private vinculo = new VinculoMapaPai(this, {
    rotulo: 'ui-mapa-marcador',
    aoMapa: (mapa) => {
      this.mapaAtual = mapa;
      this.criarMarcador(mapa);
    },
    aoPerderMapa: () => {
      this.mapaAtual = null;
      this.removerMarcador();
    }
  });

  get lat(): string | null {
    return this.getAttribute('lat');
  }

  set lat(valor: string | number | null) {
    this.refletirAtributo('lat', valor === null || valor === undefined ? null : String(valor));
  }

  get lng(): string | null {
    return this.getAttribute('lng');
  }

  set lng(valor: string | number | null) {
    this.refletirAtributo('lng', valor === null || valor === undefined ? null : String(valor));
  }

  get titulo(): string | null {
    return this.getAttribute('titulo');
  }

  set titulo(valor: string | null) {
    this.refletirAtributo('titulo', valor);
  }

  get cor(): string | null {
    return this.getAttribute('cor');
  }

  set cor(valor: string | null) {
    this.refletirAtributo('cor', valor);
  }

  get formato(): FormatoMarcador {
    return this.getAttribute('formato') === 'circle' ? 'circle' : 'pin';
  }

  set formato(valor: FormatoMarcador | string | null) {
    this.refletirAtributo('formato', valor);
  }

  /** Abre o popup do marcador, caso exista e possua título. */
  public abrirPopup(): void {
    this.marker?.openPopup();
  }

  /** Fecha o popup do marcador. */
  public fecharPopup(): void {
    this.marker?.closePopup();
  }

  /** Retorna a instância Leaflet do marcador atual, se montado. */
  public getMarker(): L.Marker | null {
    return this.marker;
  }

  private refletirAtributo(nome: string, valor: string | null | undefined): void {
    if (valor === null || valor === undefined) this.removeAttribute(nome);
    else this.setAttribute(nome, valor);
  }

  connectedCallback() {
    this.vinculo.conectar();
  }

  disconnectedCallback() {
    this.vinculo.desconectar();
    this.mapaAtual = null;
    this.removerMarcador();
  }

  attributeChangedCallback(name: string, oldVal: string | null, newVal: string | null) {
    if (oldVal === newVal) return;
    if (!this.marker) {
      if ((name === 'lat' || name === 'lng') && this.isConnected && this.mapaAtual) {
        this.criarMarcador(this.mapaAtual);
      }
      return;
    }
    if (name === 'lat' || name === 'lng') {
      const coord = parseCoordenada(this.getAttribute('lat'), this.getAttribute('lng'));
      if (coord) this.marker.setLatLng([coord.lat, coord.lon]);
      else this.removerMarcador();
    } else if (name === 'titulo') {
      this.marker.unbindPopup();
      if (newVal) this.marker.bindPopup(this.createPopupContent(newVal));
      this.aplicarNomeAcessivel();
    } else if (name === 'cor' || name === 'formato') {
      const L = obterLeaflet();
      if (L) {
        this.marker.setIcon(this.createIcon(L));
        this.sincronizarIconeDom();
      }
    }
  }

  private removerMarcador(): void {
    this.iconeListeners.cleanup();
    this.marker?.off();
    this.marker?.remove();
    this.marker = null;
  }

  private createPopupContent(titulo: string): HTMLElement {
    const container = document.createElement('div');
    container.className = 'ui-mapa-popup';
    container.textContent = titulo;
    return container;
  }

  private createIcon(L: NonNullable<ReturnType<typeof obterLeaflet>>): L.DivIcon {
    const formato: FormatoMarcador = this.getAttribute('formato') === 'circle' ? 'circle' : 'pin';
    return criarIconeMarcador(L, corSegura(this.getAttribute('cor'), COR_MARCADOR_PADRAO), formato);
  }

  /** O ícone é um `div`: o nome acessível vai em `aria-label` (o Leaflet já põe `role=button` e `tabindex=0`). */
  private aplicarNomeAcessivel(): void {
    const icone = this.marker?.getElement();
    if (!icone) return;
    const titulo = this.getAttribute('titulo');
    if (titulo) {
      icone.setAttribute('aria-label', titulo);
      icone.setAttribute('title', titulo);
    } else {
      icone.removeAttribute('aria-label');
      icone.removeAttribute('title');
    }
  }

  private sincronizarIconeDom(): void {
    this.aplicarNomeAcessivel();
    this.iconeListeners.cleanup();
    const icone = this.marker?.getElement();
    if (!icone) return;
    this.iconeListeners.add<KeyboardEvent>(icone, 'keydown', (e: KeyboardEvent) => {
      if (e.key === ' ') {
        e.preventDefault();
        icone.click();
      }
    });
  }

  private criarMarcador(mapa: L.Map): void {
    this.removerMarcador();
    const coord = parseCoordenada(this.getAttribute('lat'), this.getAttribute('lng'));
    if (!coord) return;
    const L = obterLeaflet();
    if (!L) return;

    const titulo = this.getAttribute('titulo');
    const marcador = L.marker([coord.lat, coord.lon], { icon: this.createIcon(L), keyboard: true, title: titulo || undefined });
    if (titulo) marcador.bindPopup(this.createPopupContent(titulo));
    marcador.on('click', () => {
      const pos = marcador.getLatLng();
      this.dispatchEvent(new CustomEvent('ui-marcador-clique', {
        detail: { lat: pos.lat, lng: pos.lng, titulo: this.getAttribute('titulo') || undefined },
        bubbles: true,
        composed: true
      }));
    });
    marcador.addTo(mapa);
    this.marker = marcador;
    this.sincronizarIconeDom();
  }
}

definirCustomElement('ui-mapa-marcador', UIMapaMarcador);
