/**
 * Consultas espaciais das feições do <ui-canvas-cad>: candidatas por envelope, snap e feição sob o cursor.
 * Responsabilidade única: ler o índice espacial das camadas desenhadas; nunca altera estado.
 */
import type L from 'leaflet';
import type { CanvasLayerManager } from '../../gerencigeo-canvas/layer_manager';
import type { Feicao, LatLonPar } from '../../gerencigeo-canvas/feature_types';
import { LayerRendererFactory } from '../../gerencigeo-canvas/layer_renderer_factory';
import type { IRenderizadorFeicoes } from '../../gerencigeo-canvas/renderers/renderizador_feicoes_tipos';
import type { CaixaGeo } from '../../gerencigeo-canvas/feature_indice';
import { buscarSnap, TOLERANCIA_SNAP_PX, type ExcluirSnap, type OpcoesSnap } from '../../gerencigeo-canvas/feature_snap';
import { feicaoNoPonto } from '../../gerencigeo-canvas/feature_amostra';
import { pontoClienteParaContainer } from './cad-hud-coordenadas-dom';
import { TIPO_CAMADA_FEICOES } from './cad-feicoes-tipos';

export interface PortasConsulta {
  obterMapa: () => L.Map | null;
  obterLayerManager: () => CanvasLayerManager;
  desenhada: (f: Feicao) => boolean;
  /** Tolerância de snap calibrável (px). Padrão `TOLERANCIA_SNAP_PX` (10). */
  toleranciaSnapPx?: () => number;
  /** Tolerância de hit-test calibrável (px). Padrão `8`. */
  toleranciaHitPx?: () => number;
}

/** Projeção Float64 sem o `_round()` do Leaflet, com fallback seguro para mocks de mapa em testes. */
function projetorContainerExato(map: L.Map): (p: LatLonPar) => { x: number; y: number } {
  const m = map as L.Map & {
    project?: (ll: LatLonPar, z?: number) => L.Point;
    getPixelOrigin?: () => L.Point;
    _getMapPanePos?: () => L.Point;
  };
  if (typeof m.project === 'function' && typeof m.getPixelOrigin === 'function' && typeof m._getMapPanePos === 'function') {
    const origem = m.getPixelOrigin();
    const panePos = m._getMapPanePos();
    const zoom = m.getZoom();
    return (p: LatLonPar) => {
      const world = m.project!(p, zoom);
      return { x: world.x - origem.x + panePos.x, y: world.y - origem.y + panePos.y };
    };
  }
  return (p: LatLonPar) => map.latLngToContainerPoint(p);
}

export class ConsultaEspacialFeicoes {
  constructor(private p: PortasConsulta) {}

  /** Feições visíveis das camadas de feições cujo envelope toca um quadrado de `tolPx` px em volta de `coord`. */
  public candidatasEm(coord: LatLonPar, tolPx: number): Feicao[] {
    const map = this.p.obterMapa();
    const lm = this.p.obterLayerManager();
    const renderer = LayerRendererFactory.get(TIPO_CAMADA_FEICOES) as IRenderizadorFeicoes | undefined;
    if (!map || !renderer) return [];
    const cursor = map.latLngToContainerPoint(coord);
    const a = map.containerPointToLatLng([cursor.x - tolPx, cursor.y + tolPx]);
    const b = map.containerPointToLatLng([cursor.x + tolPx, cursor.y - tolPx]);
    const caixa: CaixaGeo = {
      minLon: Math.min(a.lng, b.lng), maxLon: Math.max(a.lng, b.lng),
      minLat: Math.min(a.lat, b.lat), maxLat: Math.max(a.lat, b.lat)
    };
    const achadas: Feicao[] = [];
    for (const camada of lm.getLayers()) {
      if (camada.tipo !== TIPO_CAMADA_FEICOES || !camada.visivel) continue;
      const instancia = lm.getLayerInstance(camada.id);
      if (instancia) achadas.push(...renderer.consultarProximas(instancia as L.LayerGroup, caixa).filter((f) => this.p.desenhada(f)));
    }
    return achadas;
  }

  /** Snap de uma coordenada contra as feições visíveis de todas as camadas de feições (via índice espacial). */
  public buscarSnapEm(coord: [number, number], excluir?: ExcluirSnap, opcoes: OpcoesSnap = {}) {
    const map = this.p.obterMapa();
    if (!map) return null;

    const tolPadrao = this.p.toleranciaSnapPx?.() ?? TOLERANCIA_SNAP_PX;
    const tol = Number.isFinite(opcoes.toleranciaPx) && (opcoes.toleranciaPx as number) > 0
      ? (opcoes.toleranciaPx as number)
      : tolPadrao;
    const projetar = projetorContainerExato(map);
    const cursor = projetar(coord);
    const candidatas = this.candidatasEm(coord, Math.max(TOLERANCIA_SNAP_PX, tol));
    return buscarSnap(cursor, candidatas, projetar, { ...opcoes, toleranciaPx: tol }, excluir);
  }

  public feicaoSob(clientX: number, clientY: number): { feicao: Feicao | null; coordenada: LatLonPar } | null {
    const map = this.p.obterMapa();
    if (!map) return null;
    const px = pontoClienteParaContainer(map.getContainer(), clientX, clientY);
    const ll = map.containerPointToLatLng(px);
    const coordenada: LatLonPar = [ll.lat, ll.lng];
    const tol = this.p.toleranciaHitPx?.() ?? 8;
    const f = feicaoNoPonto({ x: px.x, y: px.y }, this.candidatasEm(coordenada, tol), projetorContainerExato(map), tol);
    return { feicao: f, coordenada };
  }
}
