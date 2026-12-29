/**
 * Ferramenta "mover" do <ui-canvas-cad>: move com o mouse as feições selecionadas (comuns, de uma ou várias camadas).
 * Gesto igual ao dos blocos (`cad-bloco-gesto.ts`): clique no ponto de referência, depois clique no destino, com prévia ao vivo.
 * Responsabilidade única: ouvir o mapa durante o gesto, aplicar snap e ortogonal (Shift) e entregar o deslocamento a
 * `moverFeicoes` (uma transação, um evento `cad-feicao-movida`, patch inverso); a conta é do L2 (`deslocarGeometria`).
 * O mesmo gesto serve a `girar` e `escalar` (centro, referência, destino), `espelhar` (dois pontos do eixo; Ctrl copia)
 * `aparar`/`estender` (cada clique num traço age nele; as demais feições visíveis são o limite) e `concordar`/`chanfrar`
 * (um clique em cada lado do canto). `matriz`/`matriz-polar` copiam a seleção  (um clique cria; no polar, é o centro).
 * `hachura` segue ligada: clique num polígono ou círculo aplica, Shift+clique tira.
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
import { transformarGeometria, type Transformacao } from '../../gerencigeo-canvas/feature_transformacoes';
import { copiasEmMatriz, type DefinicaoMatriz } from '../../gerencigeo-canvas/feature_matriz';
import { tracosDeCorte } from '../../gerencigeo-canvas/feature_transformacoes';
import { gravarMedidas, medidasPadrao, montarCampos, temMedidas, type FerramentaComMedidas } from './cad-gesto-medidas';
import type { HachuraFeicao } from '../../gerencigeo-canvas/motor/hachura';
import type { Canto } from '../../gerencigeo-canvas/feature_concordancia';
import type { LadoFeicao, PedidoTransformacao, ResultadoTransformacao } from './cad-feicoes-operacoes';
import { focoEmCampoDeTexto } from '../../core/alvo-digitavel';
import { ListenerBag } from '../../core/listener-bag';
import { BarraDicaGesto, textoDoPasso } from './cad-gesto-dicas';
import { PASSO_ORTOGONAL_GRAUS, pedidoDoGesto } from './cad-gesto-transformacao';
import type { MotivoRecusaMovimento, RecusaMovimento, ResultadoMoverFeicoes } from './cad-feicoes-tipos';
import { corCad } from '../../gerencigeo-canvas/cores_cad';

export const FERRAMENTAS_DE_GESTO = ['mover', 'girar', 'escalar', 'espelhar', 'aparar', 'estender', 'concordar', 'chanfrar', 'matriz', 'matriz-polar', 'hachura'] as const;
export type FerramentaGesto = (typeof FERRAMENTAS_DE_GESTO)[number];
export const ehFerramentaDeGesto = (v: unknown): v is FerramentaGesto => (FERRAMENTAS_DE_GESTO as readonly unknown[]).includes(v);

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
  transformar: (refs: readonly RefFeicao[], op: PedidoTransformacao, opcoes: { copiar?: boolean }) => ResultadoTransformacao;
  ajustar: (modo: 'aparar' | 'estender', camadaId: string, id: string, clique: LatLonPar) => ResultadoTransformacao;
  fazerCanto: (a: LadoFeicao, b: LadoFeicao, canto: Canto) => ResultadoTransformacao;
  matriz: (refs: readonly RefFeicao[], def: DefinicaoMatriz) => ResultadoTransformacao;
  hachurar: (refs: readonly RefFeicao[], hachura: HachuraFeicao | null) => ResultadoTransformacao;
  /** Feição sob o ponteiro (coordenadas de tela). */
  feicaoEm: (clientX: number, clientY: number) => Feicao | null;
  /** Edição de vértices ou ferramenta de desenho em andamento: o gesto não começa. */
  ocupado: () => boolean;
  /** `false` com `definirHuds({ desenho })` diferente do padrão: o app mostra a própria instrução. */
  hudPermitido?: () => boolean;
  /** A ferramenta ligou ou desligou (`null`): evento `cad-ferramenta` e botão da barra. */
  aoFerramenta?: (ferramenta: FerramentaGesto | null) => void;
}

const AVISO_CANTO: Record<string, string> = {
  paralelas: 'Lados paralelos não formam canto',
  'nao-cabe': 'A medida não cabe nesses lados',
  'lados-nao-vizinhos': 'Na mesma feição, clique em lados vizinhos'
};

export class GestoMoverFeicoes {
  private ativoAgora = false;
  private mapa: L.Map | null = null;
  private alvos: Feicao[] = [];
  private ref: LatLonPar | null = null;
  /** `girar`/`escalar`: o segundo clique (a referência em torno do centro `ref`). */
  private segundo: LatLonPar | null = null;
  private modoAtual: FerramentaGesto = 'mover';
  private fantasma: L.LayerGroup | null = null;
  private hud = new BarraDicaGesto();
  private duploCliqueAntes = false;
  private ouvintes = new ListenerBag();
  /** `concordar`/`chanfrar`: o primeiro lado já clicado. */
  private lado: LadoFeicao | null = null;
  /** Raio, distâncias e grade, lembrados entre usos da ferramenta. */
  private medidas = medidasPadrao();

  constructor(private p: PortasGestoMover) {}

  public get ativo(): boolean {
    return this.ativoAgora;
  }

  public get modo(): FerramentaGesto | null {
    return this.ativoAgora ? this.modoAtual : null;
  }

  // ---- medidas ----

  public definirMedidas(ferramenta: FerramentaComMedidas, valores: readonly number[]): boolean {
    if (!gravarMedidas(this.medidas, ferramenta, valores)) return false;
    if (this.ativoAgora && this.modoAtual === ferramenta) {
      this.montarHud();
      this.previaMatriz();
    }
    return true;
  }

  // ---- início ----

  /** Começa o gesto sobre `refs` (padrão: a seleção). Sem nada movível, recusa e emite `cad-movimento-recusado`. */
  public iniciar(refs?: readonly RefFeicao[], modo: FerramentaGesto = 'mover'): ResultadoGestoMover {
    try {
      if (this.p.ocupado()) return { ok: false, motivo: 'ocupado' };
      const mapa = this.p.obterMapa();
      if (!mapa) return { ok: false, motivo: 'sem-mapa' };
      if (modo === 'aparar' || modo === 'estender' || modo === 'concordar' || modo === 'chanfrar' || modo === 'hachura') {
        if (this.ativoAgora) this.encerrar('substituido');
        this.mapa = mapa;
        this.alvos = [];
        this.modoAtual = modo;
        this.ligar();
        return { ok: true };
      }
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
      this.modoAtual = modo;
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
    this.segundo = null;
    this.fantasma = L.layerGroup().addTo(map);
    map.getContainer().style.cursor = 'crosshair';
    this.duploCliqueAntes = !!map.doubleClickZoom?.enabled?.();
    if (this.duploCliqueAntes) map.doubleClickZoom.disable();
    map.on('click', this.aoClicar);
    map.on('mousemove', this.aoMover);
    map.on('contextmenu', this.aoBotaoDireito);
    this.ouvintes.add<KeyboardEvent>(window, 'keydown', this.aoTecla);
    this.p.aoFerramenta?.(this.modoAtual);
    this.p.emitir('cad-mover-gesto-iniciado', { refs: this.refsAlvos(), modo: this.modoAtual });
    this.lado = null;
    this.montarHud();
    this.previaMatriz();
  }

  private montarHud(): void {
    if (this.mapa && (this.p.hudPermitido?.() ?? true)) {
      this.hud.montar(this.mapa.getContainer());
      if (temMedidas(this.modoAtual)) montarCampos(this.hud, this.medidas, this.modoAtual, () => this.previaMatriz());
    }
    this.dica();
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
    this.hud.remover();
    this.fantasma = null;
    this.mapa = null;
    this.ref = null;
    this.alvos = [];
    this.lado = null;
    // devolve a tela ao gravado (depois de concluir é a posição nova; depois de cancelar, a original)
    for (const f of alvos) {
      try {
        const gravada = this.p.buscar(f.camadaId, f.id);
        if (gravada) this.p.previsualizar(gravada);
      } catch { /* a tela se corrige no próximo desenho */ }
    }
    this.p.aoFerramenta?.(null);
    this.p.emitir('cad-mover-gesto-encerrado', { refs, motivo, modo: this.modoAtual });
  }

  private refsAlvos(): RefFeicao[] {
    return this.alvos.map((f) => ({ camadaId: f.camadaId, id: f.id }));
  }

  // ---- instrução na tela ----

  /** Atualiza a instrução do passo atual (evento `cad-mover-gesto-passo` para quem tem UI própria). */
  private dica(aviso = ''): void {
    const passo = this.lado ? 1 : !this.ref ? 0 : this.segundo ? 2 : 1;
    const texto = textoDoPasso(this.modoAtual, passo, aviso);
    this.hud.mostrar(texto);
    this.p.emitir('cad-mover-gesto-passo', { modo: this.modoAtual, dica: texto });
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
      if (this.modoAtual === 'aparar' || this.modoAtual === 'estender') {
        this.ajustarNoClique(e, this.modoAtual);
        return;
      }
      if (this.modoAtual === 'hachura') {
        this.hachuraNoClique(e);
        return;
      }
      if (this.modoAtual === 'concordar' || this.modoAtual === 'chanfrar') {
        this.cantoNoClique(e, this.modoAtual);
        return;
      }
      const c = this.coordenada(e);
      if (!c) return;
      if (this.modoAtual === 'matriz' || this.modoAtual === 'matriz-polar') {
        const def = this.definicaoMatriz(c);
        const r = def ? this.p.matriz(this.refsAlvos(), def) : null;
        if (r?.ok) this.encerrar('concluido');
        else this.dica('Confira os valores da matriz');
        return;
      }
      if (this.ref && this.modoAtual !== 'mover') {
        this.concluirTransformacao(c, e);
        return;
      }
      if (!this.ref) {
        this.ref = c;
        this.desenharFantasma(c);
        this.dica();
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

  private ajustarNoClique(e: L.LeafletMouseEvent, modo: 'aparar' | 'estender'): void {
    const o = e.originalEvent;
    const ll = e.latlng;
    if (!o || !ll || !Number.isFinite(ll.lat) || !Number.isFinite(ll.lng)) return;
    const f = this.p.feicaoEm(o.clientX, o.clientY);
    if (!f) return;
    const r = this.p.ajustar(modo, f.camadaId, f.id, [ll.lat, ll.lng]); // a ferramenta segue ligada
    this.dica(r.ok ? '' : r.motivo === 'sem-limite' ? 'Nada cruza esse trecho' : 'Essa feição não pode ser alterada');
  }

  private hachuraNoClique(e: L.LeafletMouseEvent): void {
    const o = e.originalEvent;
    const f = o && this.p.feicaoEm(o.clientX, o.clientY);
    if (!o || !f) return;
    const { inclinacao, espacamento, cruzada } = this.medidas;
    const r = this.p.hachurar([{ camadaId: f.camadaId, id: f.id }], o.shiftKey ? null : { angulo: inclinacao, espacamentoMetros: espacamento, cruzada: cruzada === 1 });
    this.dica(r.ok ? '' : 'Só polígonos e círculos livres aceitam hachura');
  }

  private cantoNoClique(e: L.LeafletMouseEvent, modo: Canto['tipo']): void {
    const o = e.originalEvent;
    const ll = e.latlng;
    if (!o || !ll || !Number.isFinite(ll.lat) || !Number.isFinite(ll.lng)) return;
    const f = this.p.feicaoEm(o.clientX, o.clientY);
    if (!f) return;
    const atual: LadoFeicao = { camadaId: f.camadaId, id: f.id, clique: [ll.lat, ll.lng] };
    this.fantasma?.clearLayers();
    if (!this.lado) {
      this.lado = atual;
      this.fantasma?.addLayer(L.circleMarker(atual.clique, { radius: 5, color: corCad(this.mapa, 'mover'), fillOpacity: 0.6, weight: 1, interactive: false }));
      this.dica();
      return;
    }
    const { raio, d1, d2 } = this.medidas;
    const r = this.p.fazerCanto(this.lado, atual, modo === 'concordar' ? { tipo: modo, raio } : { tipo: modo, d1, d2 });
    this.lado = null; // a ferramenta segue ligada
    this.dica(r.ok ? '' : AVISO_CANTO[r.motivo] ?? 'Essa feição não pode ser alterada');
  }

  private definicaoMatriz(centro: LatLonPar | null): DefinicaoMatriz | null {
    const { linhas, colunas, dx, dy, quantidade, angulo } = this.medidas;
    if (this.modoAtual === 'matriz') return { tipo: 'retangular', linhas, colunas, dx, dy };
    return centro ? { tipo: 'polar', centro, quantidade, angulo } : null;
  }

  /** Contorno das cópias antes de criar (no polar, em volta do cursor). */
  private previaMatriz(centro: LatLonPar | null = null): void {
    if (!this.ativoAgora || (this.modoAtual !== 'matriz' && this.modoAtual !== 'matriz-polar')) return;
    const g = this.fantasma;
    g?.clearLayers();
    const def = this.definicaoMatriz(centro);
    const copias = def && copiasEmMatriz(this.alvos.map((f) => f.geometria), def);
    for (const geometria of (copias ?? []).slice(0, 300).flat()) {
      const estilo = { color: corCad(this.mapa, 'mover'), weight: 1, dashArray: '4 4', fill: false, interactive: false };
      if (geometria.tipo === 'Point' || geometria.tipo === 'Text') g?.addLayer(L.circleMarker(geometria.coordenada, { ...estilo, radius: 4 }));
      else for (const traco of tracosDeCorte(geometria)) g?.addLayer(L.polyline(traco, estilo));
    }
  }

  private pedido(cursor: LatLonPar, shift: boolean): Exclude<Transformacao, { tipo: 'mover' }> | null {
    const modo = this.modoAtual;
    return modo === 'girar' || modo === 'escalar' || modo === 'espelhar'
      ? pedidoDoGesto(modo, this.ref, this.segundo, cursor, shift)
      : null;
  }

  private concluirTransformacao(c: LatLonPar, e: L.LeafletMouseEvent): void {
    if (this.modoAtual !== 'espelhar' && !this.segundo) {
      this.segundo = c;
      this.dica();
      return;
    }
    const op = this.pedido(c, !!e.originalEvent?.shiftKey);
    if (!op || !this.alvos[0] || !transformarGeometria(this.alvos[0].geometria, op)) return; // ponto degenerado: espera outro clique
    const r = this.p.transformar(this.refsAlvos(), op, { copiar: this.modoAtual === 'espelhar' && !!e.originalEvent?.ctrlKey });
    this.encerrar(r.ok ? 'concluido' : 'erro');
  }

  private aoMover = (e: L.LeafletMouseEvent): void => {
    try {
      if (!this.ativoAgora) return;
      if (this.modoAtual === 'matriz-polar') {
        this.previaMatriz(this.coordenada(e));
        return;
      }
      if (!this.ref) return;
      const c = this.coordenada(e);
      if (c) this.previa(c, !!e.originalEvent?.shiftKey);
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

  private previa(atual: LatLonPar, shift = false): void {
    const ref = this.ref;
    if (!ref) return;
    if (this.modoAtual !== 'mover') {
      const op = this.pedido(atual, shift);
      for (const f of op ? this.alvos : []) {
        const geometria = transformarGeometria(f.geometria, op as Transformacao);
        if (geometria) this.p.previsualizar({ ...f, geometria });
      }
      this.desenharFantasma(atual);
      return;
    }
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
    g.addLayer(L.polyline([ref, cursor], { color: corCad(this.mapa, 'mover'), weight: 1.5, dashArray: '4 4', interactive: false }));
    g.addLayer(L.circleMarker(ref, { radius: 4, color: corCad(this.mapa, 'mover'), fillColor: corCad(this.mapa, 'mover'), fillOpacity: 0.8, weight: 1, interactive: false }));
    g.addLayer(L.circleMarker(cursor, { radius: 5, color: corCad(this.mapa, 'mover'), fillColor: corCad(this.mapa, 'mover'), fillOpacity: 0.4, weight: 1, interactive: false }));
  }
}
