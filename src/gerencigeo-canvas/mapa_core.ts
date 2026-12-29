import L from 'leaflet';
import { MapaConfigManager } from './mapa_config';
import type { MapaConfiguracoes } from './types';
import { consultarSigefNoPonto, consultarSigefParaEvento, SigefConsultorState } from './sigef_consultor';
import type { SigefParcelasDetail } from './sigef_dados';
import { preCarregarTilesRegiao } from './tile_preloader';
import { PortaoPopups, lerModoPopups, MODO_POPUPS_PADRAO, type ModoPopups } from './popup_gate';
import { OPCOES_ZOOM_FINO, ZOOM_MAXIMO_MAPA } from './zoom_opcoes';
import { liberarEscDoPopup } from './popup_residual';

export interface MapaCoreControllerRef {
  modoCliqueSequencialAtivo?: boolean;
  canvasInteracao?: { selectionHappened?: boolean; ctx?: { ferramentaAtiva?: () => boolean; edicaoAtiva?: () => boolean } };
  layerManager?: any;
}

export class MapaCore {
  public map: L.Map | null = null;
  public configManager = MapaConfigManager.getInstance();
  public config: MapaConfiguracoes = this.configManager.getConfig();
  public apiBaseUrl: string = '/api';
  public bancoPontosGroup: L.LayerGroup = L.layerGroup();
  public pontosVizinhosGroup: L.LayerGroup = L.layerGroup();
  private controller: MapaCoreControllerRef;
  private containerElement: HTMLElement | null = null;
  private bc?: BroadcastChannel;
  private sigefState: SigefConsultorState = {};
  /** `true` (padrão): o clique com a camada SIGEF ativa abre o popup do kit. `false`: só avisa `aoParcelasSigef` e o consumidor monta o popup. */
  public sigefPopup: boolean = true;
  /** Recebe cada etapa da consulta SIGEF quando `sigefPopup` é `false` (o `<ui-canvas-cad>` a repassa como `ui-sigef-parcelas`). */
  public aoParcelasSigef?: (detalhe: SigefParcelasDetail) => void;
  /** Decide quando os popups do mapa abrem (ver `popup_gate.ts`). Existe enquanto houver mapa. */
  public popups: PortaoPopups | null = null;
  private modoPopups: ModoPopups = MODO_POPUPS_PADRAO;

  constructor(controller: MapaCoreControllerRef) {
    this.controller = controller;
  }

  /** Vale já, ou assim que o mapa for criado (o atributo `popups` pode ser lido antes do mapa existir). */
  public definirModoPopups(modo: ModoPopups): void {
    this.modoPopups = lerModoPopups(modo);
    this.popups?.definirModo(this.modoPopups);
  }

  public init(containerIdOrElement: string | HTMLElement): L.Map | null {
    if (this.map) {
      this.popups?.destruir();
      this.popups = null;
      try {
        this.map.off();
        this.map.remove();
      } catch {
        // Silencia exceções caso o container já tenha sido reciclado ou desanexado pelo SPA
      } finally {
        this.map = null;
      }
    }

    const container = typeof containerIdOrElement === 'string'
      ? document.getElementById(containerIdOrElement)
      : containerIdOrElement;

    if (!container) return null;
    this.containerElement = container;

    // Limpa preventivamente a propriedade do Leaflet caso o container tenha sido reaproveitado
    if ((container as any)._leaflet_id) {
      try {
        delete (container as any)._leaflet_id;
      } catch {
        (container as any)._leaflet_id = undefined;
      }
    }

    this.map = L.map(container, {
      maxZoom: ZOOM_MAXIMO_MAPA,
      scrollWheelZoom: true,
      preferCanvas: this.config.preferCanvas !== undefined ? this.config.preferCanvas : true,
      zoomControl: false,
      ...OPCOES_ZOOM_FINO
    }).setView([-23.7661, -53.3204], 14);

    this.popups = new PortaoPopups(this.map, this.modoPopups);

    this.listenConfigBroadcast();
    this.applyMapStyles();
    liberarEscDoPopup(this.map);

    // Criação dos panes cartográficos padronizados
    if (!this.map.getPane('sigefPane')) {
      const p = this.map.createPane('sigefPane');
      p.style.zIndex = '390';
    }
    if (!this.map.getPane('perimetroPane')) {
      const p = this.map.createPane('perimetroPane');
      p.style.zIndex = '520';
    }
    if (!this.map.getPane('verticesPane')) {
      const p = this.map.createPane('verticesPane');
      p.style.zIndex = '650';
    }

    L.control.scale({
      metric: true,
      imperial: false,
      position: 'bottomleft'
    }).addTo(this.map);

    this.map.on('click', (e: L.LeafletMouseEvent) => {
      if (this.controller.modoCliqueSequencialAtivo) return;
      if (this.controller.canvasInteracao && this.controller.canvasInteracao.selectionHappened) return;
      // ferramenta de desenho ou edição de vértices em andamento: o clique é dela, não abre consulta/popup
      const ctx = this.controller.canvasInteracao?.ctx;
      if (ctx?.ferramentaAtiva?.() || ctx?.edicaoAtiva?.()) return;

      const isSigefActive = this.controller.layerManager 
        ? this.controller.layerManager.isLayerActiveAndSelectable('sigef')
        : false;

      if (isSigefActive) {
        this.consultarSigef(e);
      }
    });

    setTimeout(() => {
      this.invalidateSize();
    }, 250);

    return this.map;
  }

  public invalidateSize(animate: boolean = false): void {
    if (!this.map) return;
    try {
      const container = this.map.getContainer?.();
      if (!container || !container.parentNode) return;
      this.map.invalidateSize({ animate, pan: false });
    } catch {}
  }

  private applyMapStyles() {
    const container = this.containerElement || document.getElementById('mapa-triagem');
    if (container) {
      container.style.cursor = this.config.crosshair ? 'crosshair' : '';
    }
  }

  private fecharBroadcast(): void {
    if (!this.bc) return;
    try {
      this.bc.close();
    } catch {}
    this.bc = undefined;
  }

  private listenConfigBroadcast() {
    if (typeof BroadcastChannel === 'undefined') return;
    this.fecharBroadcast(); // init() repetido não deixa o canal anterior (e o onmessage) vivo
    try {
      this.bc = new BroadcastChannel('gerencigeo_map_config');
      this.bc.onmessage = (event) => {
        if (event.data === 'RELOAD_REQUIRED') {
          this.config = this.configManager.getConfig();
          this.applyMapStyles();
          window.dispatchEvent(new CustomEvent('gerencigeo:map_config_changed', { detail: this.config }));
        }
      };
    } catch {}
  }

  public destroy(): void {
    if (this.sigefState.currentAbortController) {
      this.sigefState.currentAbortController.abort();
      this.sigefState.currentAbortController = undefined;
    }
    this.fecharBroadcast();

    if (this.map) {
      this.popups?.destruir();
      this.popups = null;
      try {
        this.map.off();
        this.map.remove();
      } catch {
      } finally {
        this.map = null;
      }
    }

    if (this.containerElement && (this.containerElement as any)._leaflet_id) {
      try {
        delete (this.containerElement as any)._leaflet_id;
      } catch {
        (this.containerElement as any)._leaflet_id = undefined;
      }
    }
  }

  public preCarregarTilesRegiao(bounds: L.LatLngBounds): void {
    preCarregarTilesRegiao(this.map, bounds, this.controller.layerManager?.getLayerDef?.('satelite'));
  }

  private async consultarSigef(e: L.LeafletMouseEvent): Promise<void> {
    if (!this.map) return;
    if (!this.sigefPopup) {
      if (this.aoParcelasSigef) await consultarSigefParaEvento(this.map, e, this.apiBaseUrl, this.sigefState, this.aoParcelasSigef);
      return;
    }
    await consultarSigefNoPonto(this.map, e, this.apiBaseUrl, this.sigefState);
  }
}
