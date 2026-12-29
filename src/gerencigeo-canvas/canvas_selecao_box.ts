import L from 'leaflet';
import type { CanvasInteracaoContext } from './canvas_interacao';
import { varCad } from './cores_cad';

export const CAD_INTERACTIVE_PANES = [
  'verticesPane',
  'perimetroPane',
  'overlayPane',
  'markerPane',
  'pane-vertices',
  'pane-perimetro',
  'pane-vizinhos',
  'pane-homologados',
  'pane-homologados-pontos'
];

/** A caixa de seleção em andamento (px, relativos ao contêiner do mapa), para o app desenhar a sua. */
export interface EstadoCaixaSelecao {
  ativa: boolean;
  x: number;
  y: number;
  largura: number;
  altura: number;
  /** Esquerda → direita = `window` (só o que está dentro); direita → esquerda = `crossing` (basta tocar). */
  modo: 'window' | 'crossing';
  /** Ctrl/Cmd subtrai, Shift soma, sem tecla substitui. */
  operacao: 'adicionar' | 'subtrair' | 'substituir';
}

const CAIXA_INATIVA: EstadoCaixaSelecao = Object.freeze({ ativa: false, x: 0, y: 0, largura: 0, altura: 0, modo: 'window', operacao: 'substituir' });

export class CanvasSelecaoBox {
  private map: L.Map;
  private mapContainer: HTMLElement;
  private ctx: CanvasInteracaoContext;
  private selectionDiv: HTMLDivElement | null = null;
  public isSelecting: boolean = false;
  public selectStartPos = { x: 0, y: 0 };
  public selectStartPoint: L.Point | null = null;

  constructor(map: L.Map, mapContainer: HTMLElement, ctx: CanvasInteracaoContext) {
    this.map = map;
    this.mapContainer = mapContainer;
    this.ctx = ctx;
    this.criarDivSelecao();
  }

  /** `ctx.caixaSelecao: 'nenhum'` = o kit não desenha a caixa (o app desenha, lendo `ctx.aoCaixaSelecao`). */
  private get desenhaCaixa(): boolean {
    return this.ctx.caixaSelecao !== 'nenhum';
  }

  private avisarCaixa(estado: EstadoCaixaSelecao): void {
    try { this.ctx.aoCaixaSelecao?.(estado); } catch { /* callback do consumidor */ }
  }

  private operacaoDe(e: MouseEvent): EstadoCaixaSelecao['operacao'] {
    return e.shiftKey ? 'adicionar' : (e.ctrlKey || e.metaKey) ? 'subtrair' : 'substituir';
  }

  private criarDivSelecao(): void {
    if (!this.selectionDiv) {
      this.selectionDiv = document.createElement('div');
      this.selectionDiv.className = 'cad-selection-box';
      this.selectionDiv.style.position = 'absolute';
      this.selectionDiv.style.zIndex = '9999';
      this.selectionDiv.style.pointerEvents = 'none';
      this.selectionDiv.style.display = 'none';
      this.selectionDiv.style.borderRadius = '2px';

      this.mapContainer.style.position = 'relative';
      this.mapContainer.appendChild(this.selectionDiv);
    }
  }

  public setPanesPointerEvents(value: 'auto' | 'none'): void {
    CAD_INTERACTIVE_PANES.forEach(p => {
      const paneEl = this.map.getPane(p);
      if (paneEl) {
        paneEl.style.pointerEvents = value;
      }
    });
  }

  public iniciarSelecao(e: MouseEvent): void {
    const rect = this.mapContainer.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;

    this.isSelecting = true;
    this.selectStartPos = { x: localX, y: localY };
    this.selectStartPoint = this.map.mouseEventToContainerPoint(e);

    this.avisarCaixa({ ativa: true, x: localX, y: localY, largura: 0, altura: 0, modo: 'window', operacao: this.operacaoDe(e) });
    if (this.selectionDiv && this.desenhaCaixa) {
      this.selectionDiv.style.left = `${localX}px`;
      this.selectionDiv.style.top = `${localY}px`;
      this.selectionDiv.style.width = '0px';
      this.selectionDiv.style.height = '0px';
      this.selectionDiv.style.display = 'block';
    }

    this.setPanesPointerEvents('none');
  }

  public atualizarSelecao(e: MouseEvent): void {
    if (!this.isSelecting || !this.selectionDiv) return;

    const rect = this.mapContainer.getBoundingClientRect();
    const currentX = e.clientX - rect.left;
    const currentY = e.clientY - rect.top;

    const width = Math.abs(currentX - this.selectStartPos.x);
    const height = Math.abs(currentY - this.selectStartPos.y);
    const left = Math.min(currentX, this.selectStartPos.x);
    const top = Math.min(currentY, this.selectStartPos.y);
    this.avisarCaixa({
      ativa: true, x: Math.round(left), y: Math.round(top), largura: Math.round(width), altura: Math.round(height),
      modo: currentX >= this.selectStartPos.x ? 'window' : 'crossing', operacao: this.operacaoDe(e)
    });
    if (!this.desenhaCaixa) return;

    this.selectionDiv.style.left = `${Math.round(left)}px`;
    this.selectionDiv.style.top = `${Math.round(top)}px`;
    this.selectionDiv.style.width = `${Math.round(width)}px`;
    this.selectionDiv.style.height = `${Math.round(height)}px`;

    // Direção e modificador do arrasto:
    const subtraindo = e.ctrlKey || e.metaKey;
    if (subtraindo) {
      // Modo Subtração (Ctrl/Cmd): Vermelho translúcido
      this.selectionDiv.style.background = 'var(--ui-cad-selecao-subtrair-fundo,rgba(239, 68, 68, 0.22))';
      this.selectionDiv.style.border = currentX >= this.selectStartPos.x ? `1px solid ${varCad('selecao-subtrair')}` : `1px dashed ${varCad('selecao-subtrair')}`;
    } else if (currentX >= this.selectStartPos.x) {
      // Window Selection (Esquerda -> Direita): Azul Sólida
      this.selectionDiv.style.background = 'var(--ui-cad-selecao-janela-fundo,rgba(14, 116, 144, 0.22))';
      this.selectionDiv.style.border = `1px solid ${varCad('selecao-janela')}`;
    } else {
      // Crossing Selection (Direita -> Esquerda): Verde Tracejada
      this.selectionDiv.style.background = 'var(--ui-cad-selecao-cruzamento-fundo,rgba(16, 185, 129, 0.22))';
      this.selectionDiv.style.border = `1px dashed ${varCad('selecao-cruzamento')}`;
    }
  }

  public finalizarSelecao(e: MouseEvent, onNotificar: () => void, onLimpar: () => void): boolean {
    if (!this.isSelecting) return false;
    this.isSelecting = false;
    this.avisarCaixa(CAIXA_INATIVA);

    if (this.selectionDiv) {
      this.selectionDiv.style.display = 'none';
    }

    this.map.closePopup();
    // O click pós-arrasto é engolido por CanvasInteracao (listener de captura), então os panes
    // podem voltar a receber eventos já aqui, sem timer.
    try {
      this.setPanesPointerEvents('auto');
      this.ctx.layerManager?.ensurePanes();
    } catch {}

    const rectBounds = this.mapContainer.getBoundingClientRect();
    const currentX = e.clientX - rectBounds.left;
    const currentY = e.clientY - rectBounds.top;

    const endPoint = this.map.mouseEventToContainerPoint(e);
    const width = Math.abs(currentX - this.selectStartPos.x);
    const height = Math.abs(currentY - this.selectStartPos.y);

    // Clique curto no vazio -> limpa seleção
    if (width < 4 && height < 4) {
      const target = e.target as HTMLElement;
      if (target && (target.classList?.contains('leaflet-container') || target.id === 'mapa-triagem' || target.closest?.('.leaflet-pane'))) {
        const clicouNoMarcador = target.closest?.('.custom-leaflet-marker') || target.closest?.('.custom-div-icon');
        // Ctrl/Cmd/Shift = modo aditivo: o clique que vem a seguir alterna a feição, não pode zerar a seleção antes
        const aditivo = e.ctrlKey || e.metaKey || e.shiftKey;
        if (!clicouNoMarcador && !aditivo) {
          onLimpar();
        }
      }
      return false;
    }

    if (!this.selectStartPoint) return false;

    const rect = {
      x1: Math.min(this.selectStartPoint.x, endPoint.x),
      y1: Math.min(this.selectStartPoint.y, endPoint.y),
      x2: Math.max(this.selectStartPoint.x, endPoint.x),
      y2: Math.max(this.selectStartPoint.y, endPoint.y)
    };

    // Esquerda → direita = window (tudo dentro); direita → esquerda = crossing (basta tocar)
    const modo = endPoint.x >= this.selectStartPoint.x ? 'window' : 'crossing';
    const subtraindo = !!(e.ctrlKey || e.metaKey);
    const adicionando = !!e.shiftKey;
    const operacao = adicionando ? 'adicionar' : subtraindo ? 'subtrair' : 'substituir';
    this.ctx.selecionarFeicoesNaCaixa?.(rect, modo, operacao);

    const markers = (this.ctx.mapaController?.getMarkers() || []) as L.Marker[];
    const vizinhosMarkers = (this.ctx.mapaController?.getVizinhosMarkers() || []) as L.Marker[];

    const selectedIds: number[] = [];
    const selectedVizinhoIds: number[] = [];

    const canSelectMain = !this.ctx.layerManager || this.ctx.layerManager.isLayerActiveAndSelectable('vertices');
    const canSelectVizinhos = !this.ctx.layerManager || this.ctx.layerManager.isLayerActiveAndSelectable('vizinhos');

    if (canSelectMain) {
      markers.forEach(m => {
        const pId = (m as any).pontoId;
        if (!pId) return;

        const mPos = this.map.latLngToContainerPoint(m.getLatLng());
        const inside = mPos.x >= rect.x1 && mPos.x <= rect.x2 && mPos.y >= rect.y1 && mPos.y <= rect.y2;
        if (inside) selectedIds.push(pId);
      });
    }

    if (canSelectVizinhos) {
      vizinhosMarkers.forEach(m => {
        const pId = (m as any).pontoId;
        if (!pId) return;

        const mPos = this.map.latLngToContainerPoint(m.getLatLng());
        const inside = mPos.x >= rect.x1 && mPos.x <= rect.x2 && mPos.y >= rect.y1 && mPos.y <= rect.y2;
        if (inside) selectedVizinhoIds.push(pId);
      });
    }

    if (adicionando) {
      selectedIds.forEach(id => {
        if (!this.ctx.selectedPontoIds.includes(id)) {
          this.ctx.selectedPontoIds.push(id);
        }
      });

      selectedVizinhoIds.forEach(id => {
        if (!this.ctx.selectedVizinhoPontoIds.includes(id)) {
          this.ctx.selectedVizinhoPontoIds.push(id);
        }
      });
    } else if (subtraindo) {
      this.ctx.selectedPontoIds = this.ctx.selectedPontoIds.filter((sid: number) => !selectedIds.includes(sid));
      this.ctx.selectedVizinhoPontoIds = this.ctx.selectedVizinhoPontoIds.filter((sid: number) => !selectedVizinhoIds.includes(sid));
    } else {
      this.ctx.selectedPontoIds = selectedIds;
      this.ctx.selectedVizinhoPontoIds = selectedVizinhoIds;
    }

    if (this.ctx.selectedPontoIds.length > 0) {
      this.ctx.lastSelectedPontoId = this.ctx.selectedPontoIds[this.ctx.selectedPontoIds.length - 1];
    }

    onNotificar();
    return true;
  }

  public cancelarSelecao(): void {
    if (this.isSelecting) {
      this.isSelecting = false;
      this.avisarCaixa(CAIXA_INATIVA);
      if (this.selectionDiv) {
        this.selectionDiv.style.display = 'none';
      }
      this.setPanesPointerEvents('auto');
      if (this.ctx.layerManager) {
        this.ctx.layerManager.ensurePanes();
      }
    }
  }

  public destruir(): void {
    if (this.selectionDiv && this.selectionDiv.parentNode) {
      this.selectionDiv.parentNode.removeChild(this.selectionDiv);
      this.selectionDiv = null;
    }
    this.setPanesPointerEvents('auto');
  }
}
