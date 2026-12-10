/**
 * Ferramenta "mover" do <ui-canvas-cad>: move com o mouse as feições selecionadas (comuns, de uma ou várias camadas).
 * Gesto igual ao dos blocos (`cad-bloco-gesto.ts`): clique no ponto de referência, depois clique no destino, com prévia ao vivo.
 * Responsabilidade única: ouvir o mapa durante o gesto, aplicar snap e ortogonal (Shift) e entregar o deslocamento a
 * `moverFeicoes` (uma transação, um evento `cad-feicao-movida`, patch inverso); a conta é do L2 (`deslocarGeometria`).
 *
 * Esc ou botão direito cancela e devolve a tela ao que está gravado. Nunca lança.
 */
import L from 'leaflet';
import type { Feicao, LatLonPar } from '../../gerencigeo-canvas/feature_types';
import type { RefFeicao } from '../../gerencigeo-canvas/feature_selecao';
import type { ResultadoSnap } from '../../gerencigeo-canvas/feature_snap';
import { deslocarGeometria } from '../../gerencigeo-canvas/feature_algoritmos';
import { restringirAngulo } from '../../gerencigeo-canvas/feature_edicao_nos';
import { deslocamentoDoGesto } from '../../gerencigeo-canvas/blocos/gesto';
import { focoEmCampoDeTexto } from '../../core/alvo-digitavel';
import { ListenerBag } from '../../core/listener-bag';
import type { MotivoRecusaMovimento, RecusaMovimento, ResultadoMoverFeicoes } from './cad-feicoes-tipos';

export type MotivoFimMover = 'concluido' | 'cancelado' | 'substituido' | 'desconectado' | 'erro';

export type ResultadoGestoMover =
  | { ok: true }
  | { ok: false; motivo: 'sem-mapa' | 'ocupado' | 'sem-selecao' | MotivoRecusaMovimento };

export interface PortasGestoMover {
  obterMapa: () => L.Map | null;
  emitir: (evento: string, detalhe: unknown) => unknown;
  /** Feições selecionadas agora (alvo quando o gesto começa sem refs). */
  selecionadas: () => Feicao[];
  /** Separa o que pode se mover do que não pode (ver `OperacoesFeicoes.classificarMovimento`). */
  classificar: (refs: readonly RefFeicao[]) => { moviveis: Feicao[]; recusadas: RecusaMovimento[] };
  emitirRecusas: (recusadas: readonly RecusaMovimento[]) => void;
  buscar: (camadaId: string, id: string) => Feicao | undefined;
  buscarSnapEm: (coord: LatLonPar, referencia?: LatLonPar) => ResultadoSnap | null;
  snapAtivo: () => boolean;
  /** Mostra a feição com a geometria provisória (nada é gravado). */
  previsualizar: (f: Feicao) => void;
  mover: (refs: readonly RefFeicao[], lesteM: number, norteM: number) => ResultadoMoverFeicoes;
  /** Edição de vértices ou ferramenta de desenho em andamento: o gesto não começa. */
  ocupado: () => boolean;
  /** A ferramenta ligou (`'mover'`) ou desligou (`null`): evento `cad-ferramenta` e botão da barra. */
  aoFerramenta?: (ferramenta: 'mover' | null) => void;
}

const COR = '#e65100';
/** Shift trava a direção em múltiplos de 45° (0°, 45°, 90°...), como na edição de vértices. */
const PASSO_ORTOGONAL_GRAUS = 45;

export class GestoMoverFeicoes {
  private ativoAgora = false;
  private mapa: L.Map | null = null;
  private alvos: Feicao[] = [];
  private ref: LatLonPar | null = null;
  private fantasma: L.LayerGroup | null = null;
  private duploCliqueAntes = false;
  private ouvintes = new ListenerBag();

  constructor(private p: PortasGestoMover) {}

  public get ativo(): boolean {
    return this.ativoAgora;
  }

  // ---- início ----

  /** Começa o gesto sobre `refs` (padrão: a seleção). Sem nada movível, recusa e emite `cad-movimento-recusado`. */
  public iniciar(refs?: readonly RefFeicao[]): ResultadoGestoMover {
    try {
      if (this.p.ocupado()) return { ok: false, motivo: 'ocupado' };
      const mapa = this.p.obterMapa();
      if (!mapa) return { ok: false, motivo: 'sem-mapa' };
      const alvo = Array.isArray(refs) ? refs : this.p.selecionadas().map((f) => ({ camadaId: f.camadaId, id: f.id }));
      if (alvo.length === 0) return { ok: false, motivo: 'sem-selecao' };
      const { moviveis, recusadas } = this.p.classificar(alvo);
      if (moviveis.length === 0) {
        this.p.emitirRecusas(recusadas);
        return { ok: false, motivo: recusadas[0]?.motivo ?? 'sem-selecao' };
      }
      if (this.ativoAgora) this.encerrar('substituido');
      this.mapa = mapa;
      this.alvos = moviveis;
      this.ligar();
      return { ok: true };
    } catch {
      this.encerrar('erro');
      return { ok: false, motivo: 'sem-mapa' };
    }
  }

  /** Cancela o gesto em andamento (idempotente). */
  public cancelar(): void {
    this.encerrar('cancelado');
  }

  /** Ao desconectar o componente: solta o mapa e os ouvintes. */
  public destruir(): void {
    this.encerrar('desconectado');
  }

  // ---- ciclo ----

  private ligar(): void {
    const map = this.mapa as L.Map;
    this.ativoAgora = true;
    this.ref = null;
    this.fantasma = L.layerGroup().addTo(map);
    map.getContainer().style.cursor = 'crosshair';
    this.duploCliqueAntes = !!map.doubleClickZoom?.enabled?.();
    if (this.duploCliqueAntes) map.doubleClickZoom.disable();
    map.on('click', this.aoClicar);
    map.on('mousemove', this.aoMover);
    map.on('contextmenu', this.aoBotaoDireito);
    this.ouvintes.add<KeyboardEvent>(window, 'keydown', this.aoTecla);
    this.p.aoFerramenta?.('mover');
    this.p.emitir('cad-mover-gesto-iniciado', { refs: this.refsAlvos() });
  }

  private encerrar(motivo: MotivoFimMover): void {
    if (!this.ativoAgora) return;
    const map = this.mapa;
    const alvos = this.alvos;
    const refs = this.refsAlvos();
    this.ativoAgora = false;
    this.ouvintes.cleanup();
    if (map) {
      map.off('click', this.aoClicar);
      map.off('mousemove', this.aoMover);
      map.off('contextmenu', this.aoBotaoDireito);
      try {
        map.getContainer().style.cursor = '';
        if (this.duploCliqueAntes) map.doubleClickZoom.enable();
      } catch { /* mapa já destruído */ }
    }
    try { this.fantasma?.remove(); } catch { /* idem */ }
    this.fantasma = null;
    this.mapa = null;
    this.ref = null;
    this.alvos = [];
    // devolve a tela ao gravado (depois de concluir é a posição nova; depois de cancelar, a original)
    for (const f of alvos) {
      try {
        const gravada = this.p.buscar(f.camadaId, f.id);
        if (gravada) this.p.previsualizar(gravada);
      } catch { /* a tela se corrige no próximo desenho */ }
    }
    this.p.aoFerramenta?.(null);
    this.p.emitir('cad-mover-gesto-encerrado', { refs, motivo });
  }

  private refsAlvos(): RefFeicao[] {
    return this.alvos.map((f) => ({ camadaId: f.camadaId, id: f.id }));
  }

  // ---- eventos do mapa ----

  /** Coordenada do evento: com snap ligado, o ponto de snap; com Shift (e referência), travada em múltiplos de 45°. */
  private coordenada(e: L.LeafletMouseEvent): LatLonPar | null {
    const ll = e?.latlng;
    if (!ll || !Number.isFinite(ll.lat) || !Number.isFinite(ll.lng)) return null;
    let c: LatLonPar = [ll.lat, ll.lng];
    if (this.p.snapAtivo()) {
      const s = this.p.buscarSnapEm(c, this.ref ?? undefined);
      if (s) c = s.coordenada;
    }
    if (this.ref && e.originalEvent?.shiftKey) c = restringirAngulo(this.ref, c, PASSO_ORTOGONAL_GRAUS);
    return c;
  }

  private aoClicar = (e: L.LeafletMouseEvent): void => {
    try {
      if (!this.ativoAgora) return;
      if (e.originalEvent?.button !== undefined && e.originalEvent.button !== 0) return;
      const c = this.coordenada(e);
      if (!c) return;
      if (!this.ref) {
        this.ref = c;
        this.desenharFantasma(c);
        return;
      }
      const d = deslocamentoDoGesto(this.ref, c);
      if (!d || (d.lesteM === 0 && d.norteM === 0)) return; // destino igual à referência: espera outro clique
      const r = this.p.mover(this.alvos.map((f) => ({ camadaId: f.camadaId, id: f.id })), d.lesteM, d.norteM);
      this.encerrar(r.ok ? 'concluido' : 'erro');
    } catch (erro) {
      console.error('[ui-canvas-cad] falha no gesto de mover', erro);
      this.encerrar('erro');
    }
  };

  private aoMover = (e: L.LeafletMouseEvent): void => {
    try {
      if (!this.ativoAgora || !this.ref) return;
      const c = this.coordenada(e);
      if (c) this.previa(c);
    } catch { /* a prévia nunca derruba o mapa */ }
  };

  private aoBotaoDireito = (e: L.LeafletMouseEvent): void => {
    e.originalEvent?.preventDefault?.();
    this.encerrar('cancelado');
  };

  private aoTecla = (e: KeyboardEvent): void => {
    try {
      if (e.defaultPrevented || focoEmCampoDeTexto(e)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.encerrar('cancelado');
      }
    } catch { /* idem */ }
  };

  // ---- prévia ----

  private previa(atual: LatLonPar): void {
    const ref = this.ref;
    if (!ref) return;
    const d = deslocamentoDoGesto(ref, atual);
    if (!d) return;
    for (const f of this.alvos) {
      this.p.previsualizar({ ...f, geometria: deslocarGeometria(f.geometria, d.lesteM, d.norteM) });
    }
    this.desenharFantasma(atual);
  }

  /** Linha elástica da referência ao cursor (ou só a marca da referência, antes do cursor se mexer). */
  private desenharFantasma(cursor: LatLonPar): void {
    const g = this.fantasma;
    const ref = this.ref;
    if (!g || !ref) return;
    g.clearLayers();
    g.addLayer(L.polyline([ref, cursor], { color: COR, weight: 1.5, dashArray: '4 4', interactive: false }));
    g.addLayer(L.circleMarker(ref, { radius: 4, color: COR, fillColor: COR, fillOpacity: 0.8, weight: 1, interactive: false }));
    g.addLayer(L.circleMarker(cursor, { radius: 5, color: COR, fillColor: COR, fillOpacity: 0.4, weight: 1, interactive: false }));
  }
}
