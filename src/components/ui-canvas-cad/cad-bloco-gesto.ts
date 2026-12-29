/**
 * Gesto de mouse sobre blocos paramétricos no <ui-canvas-cad>: inserir (clicar o ponto de inserção, ou os vértices da guia) e
 * mover, girar e escalar a instância (clique de referência, depois clique de confirmação, com prévia ao vivo).
 * Responsabilidade única: ouvir o mapa durante o gesto e entregar o resultado ao `GerenciadorBlocos`; a conta do gesto é do
 * L2 (`gerencigeo-canvas/blocos/gesto.ts`) e a gravação (uma transação, um evento `cad-bloco-*`, patch inverso) é do gerenciador.
 *
 * Esc ou botão direito cancela e devolve a prévia ao estado gravado. Nunca lança.
 */
import L from 'leaflet';
import type { Feicao, GeometriaFeicao, LatLonPar } from '../../gerencigeo-canvas/feature_types';
import { efeitoDoGesto, mestreComTransformacao, lerMarcasDeBloco, ehMestre, type TipoGestoBloco } from '../../gerencigeo-canvas/blocos';
import { focoEmCampoDeTexto } from '../../core/alvo-digitavel';
import { ListenerBag } from '../../core/listener-bag';
import type { GerenciadorBlocos, OpcoesInserirBloco, ResultadoOperacaoBloco } from './cad-blocos';
import { corCad } from '../../gerencigeo-canvas/cores_cad';

export type ModoGestoBloco = 'inserir' | TipoGestoBloco;

export interface OpcoesGestoInserir extends Omit<OpcoesInserirBloco, 'guia'> {
  /** Continua inserindo depois de cada instância (Esc ou botão direito encerra). Padrão: uma só. */
  repetir?: boolean;
}

export type ResultadoGestoBloco =
  | { ok: true }
  | { ok: false; motivo: 'sem-mapa' | 'ocupado' | 'sem-bloco' | 'bloco-desconhecido' | 'definicao-ausente' | 'sem-transformacao' | 'camada-invalida' };

export type MotivoFimGesto = 'concluido' | 'cancelado' | 'substituido' | 'desconectado' | 'erro';

export interface PortasGestoBloco {
  obterMapa: () => L.Map | null;
  emitir: (evento: string, detalhe: unknown, cancelavel?: boolean) => unknown;
  blocos: GerenciadorBlocos;
  /** Mostra o mestre e os membros com a geometria provisória (nada é gravado). */
  previsualizarMestre: (mestre: Feicao) => void;
  /** Devolve a tela ao que está gravado no bloco (depois de cancelar ou concluir). */
  restaurarBloco: (grupoId: string) => void;
  /** Edição de vértices ou ferramenta de desenho em andamento: o gesto não começa. */
  ocupado: () => boolean;
  /** Bloco da seleção atual (uma só feição de bloco, ou várias do mesmo bloco), ou `null`. */
  grupoSelecionado: () => string | null;
  /** Há gesto em andamento (o clique é dele, não da seleção). */
  aoMudar?: (ativo: boolean) => void;
}

const MIN_VERTICES: Record<'LineString' | 'Polygon', number> = { LineString: 2, Polygon: 3 };

export class GestoBloco {
  private modoAtual: ModoGestoBloco | null = null;
  private mapa: L.Map | null = null;
  private grupoId: string | null = null;
  private nomeBloco: string | null = null;
  private opcoesInserir: OpcoesGestoInserir | null = null;
  private original: Feicao | null = null;
  private ref: LatLonPar | null = null;
  private vertices: LatLonPar[] = [];
  private cursor: LatLonPar | null = null;
  private fantasma: L.LayerGroup | null = null;
  private duploCliqueAntes = false;
  private ouvintes = new ListenerBag();

  constructor(private p: PortasGestoBloco) {}

  public get ativo(): boolean {
    return this.modoAtual !== null;
  }

  public get modo(): ModoGestoBloco | null {
    return this.modoAtual;
  }

  // ---- início ----

  /** Insere o bloco `nome` pelo mouse: um clique (guia de ponto) ou vários (linha/polígono; duplo clique ou Enter conclui). */
  public iniciarInserir(nome: string, opcoes: OpcoesGestoInserir): ResultadoGestoBloco {
    try {
      const def = this.p.blocos.registro.obter(nome);
      if (!def) return { ok: false, motivo: 'definicao-ausente' };
      if (!opcoes || typeof opcoes.camadaId !== 'string' || !opcoes.camadaId) return { ok: false, motivo: 'camada-invalida' };
      const pre = this.preparar();
      if (pre) return pre;
      this.nomeBloco = def.nome;
      this.opcoesInserir = { ...opcoes };
      this.ligar('inserir');
      return { ok: true };
    } catch {
      this.encerrar('erro');
      return { ok: false, motivo: 'sem-mapa' };
    }
  }

  /** Move, gira ou escala a instância `grupoId` (padrão: o bloco selecionado) pelo mouse. */
  public iniciarGesto(tipo: TipoGestoBloco, grupoId?: string): ResultadoGestoBloco {
    try {
      if (tipo !== 'mover' && tipo !== 'girar' && tipo !== 'escalar') return { ok: false, motivo: 'bloco-desconhecido' };
      const id = grupoId ?? this.p.grupoSelecionado();
      if (!id) return { ok: false, motivo: 'sem-bloco' };
      const b = this.p.blocos.obter(id);
      if (!b?.mestre) return { ok: false, motivo: 'bloco-desconhecido' };
      const def = this.p.blocos.registro.obter(b.tipo);
      if (!def) return { ok: false, motivo: 'definicao-ausente' };
      if (tipo !== 'mover' && def.guia !== 'ponto') return { ok: false, motivo: 'sem-transformacao' };
      const pre = this.preparar();
      if (pre) return pre;
      this.grupoId = id;
      this.original = b.mestre;
      this.ligar(tipo);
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

  private preparar(): ResultadoGestoBloco | null {
    if (this.p.ocupado()) return { ok: false, motivo: 'ocupado' };
    const mapa = this.p.obterMapa();
    if (!mapa) return { ok: false, motivo: 'sem-mapa' };
    if (this.modoAtual) this.encerrar('substituido');
    this.mapa = mapa;
    return null;
  }

  private ligar(modo: ModoGestoBloco): void {
    const map = this.mapa as L.Map;
    this.modoAtual = modo;
    this.ref = null;
    this.vertices = [];
    this.cursor = null;
    this.fantasma = L.layerGroup().addTo(map);
    const c = map.getContainer();
    c.style.cursor = 'crosshair';
    this.duploCliqueAntes = !!map.doubleClickZoom?.enabled?.();
    if (this.duploCliqueAntes) map.doubleClickZoom.disable();
    map.on('click', this.aoClicar);
    map.on('dblclick', this.aoDuploClique);
    map.on('mousemove', this.aoMover);
    map.on('contextmenu', this.aoBotaoDireito);
    this.ouvintes.add<KeyboardEvent>(window, 'keydown', this.aoTecla);
    this.p.aoMudar?.(true);
    this.p.emitir('cad-bloco-gesto-iniciado', { modo, grupoId: this.grupoId ?? undefined, nome: this.nomeBloco ?? undefined });
  }

  private encerrar(motivo: MotivoFimGesto): void {
    const modo = this.modoAtual;
    if (!modo) return;
    const map = this.mapa;
    const grupoId = this.grupoId;
    this.modoAtual = null;
    this.ouvintes.cleanup();
    if (map) {
      map.off('click', this.aoClicar);
      map.off('dblclick', this.aoDuploClique);
      map.off('mousemove', this.aoMover);
      map.off('contextmenu', this.aoBotaoDireito);
      try {
        map.getContainer().style.cursor = '';
        if (this.duploCliqueAntes) map.doubleClickZoom.enable();
      } catch { /* mapa já destruído */ }
    }
    try { this.fantasma?.remove(); } catch { /* idem */ }
    this.fantasma = null;
    if (grupoId && modo !== 'inserir') {
      try { this.p.restaurarBloco(grupoId); } catch { /* a tela se corrige no próximo desenho */ }
    }
    this.mapa = null;
    this.grupoId = null;
    this.nomeBloco = null;
    this.opcoesInserir = null;
    this.original = null;
    this.ref = null;
    this.vertices = [];
    this.cursor = null;
    this.p.aoMudar?.(false);
    this.p.emitir('cad-bloco-gesto-encerrado', { modo, grupoId: grupoId ?? undefined, motivo });
  }

  // ---- eventos do mapa ----

  private par(e: L.LeafletMouseEvent): LatLonPar | null {
    const ll = e?.latlng;
    return ll && Number.isFinite(ll.lat) && Number.isFinite(ll.lng) ? [ll.lat, ll.lng] : null;
  }

  private aoClicar = (e: L.LeafletMouseEvent): void => {
    try {
      const p = this.par(e);
      if (!p || !this.modoAtual) return;
      if (this.modoAtual === 'inserir') this.cliqueInserir(p);
      else this.cliqueGesto(p, !!e.originalEvent?.shiftKey);
    } catch (erro) {
      console.error('[ui-canvas-cad] falha no gesto de bloco', erro);
      this.encerrar('erro');
    }
  };

  private aoDuploClique = (e: L.LeafletMouseEvent): void => {
    try {
      if (this.modoAtual !== 'inserir') return;
      const def = this.p.blocos.registro.obter(this.nomeBloco ?? '');
      if (!def || def.guia === 'ponto') return;
      // os dois cliques do duplo já entraram como vértice: tira a cópia
      if (this.vertices.length >= 2) {
        const [a, b] = [this.vertices[this.vertices.length - 1], this.vertices[this.vertices.length - 2]];
        if (a[0] === b[0] && a[1] === b[1]) this.vertices.pop();
      }
      this.concluirGuia();
      e.originalEvent?.preventDefault?.();
    } catch {
      this.encerrar('erro');
    }
  };

  private aoMover = (e: L.LeafletMouseEvent): void => {
    try {
      const p = this.par(e);
      if (!p || !this.modoAtual) return;
      this.cursor = p;
      if (this.modoAtual === 'inserir') this.desenharFantasma();
      else if (this.ref) this.previa(p, !!e.originalEvent?.shiftKey);
    } catch { /* a prévia nunca derruba o mapa */ }
  };

  private aoBotaoDireito = (e: L.LeafletMouseEvent): void => {
    e.originalEvent?.preventDefault?.();
    if (this.modoAtual === 'inserir' && this.vertices.length > 0 && this.guiaDoNome()) {
      this.vertices.pop();
      this.desenharFantasma();
      return;
    }
    this.encerrar('cancelado');
  };

  private aoTecla = (e: KeyboardEvent): void => {
    try {
      if (e.defaultPrevented || focoEmCampoDeTexto(e)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.encerrar('cancelado');
      } else if (e.key === 'Enter' && this.modoAtual === 'inserir' && this.vertices.length > 0) {
        e.preventDefault();
        this.concluirGuia();
      }
    } catch { /* idem */ }
  };

  // ---- inserir ----

  private guiaDoNome(): 'ponto' | 'linha' | 'poligono' | null {
    return this.p.blocos.registro.obter(this.nomeBloco ?? '')?.guia ?? null;
  }

  private cliqueInserir(p: LatLonPar): void {
    const guia = this.guiaDoNome();
    if (guia === 'ponto') this.inserir({ tipo: 'Point', coordenada: p });
    else if (guia) {
      this.vertices.push(p);
      this.desenharFantasma();
    }
  }

  private concluirGuia(): void {
    const guia = this.guiaDoNome();
    if (!guia || guia === 'ponto') return;
    const tipo = guia === 'linha' ? 'LineString' : 'Polygon';
    if (this.vertices.length < MIN_VERTICES[tipo]) return; // ainda faltam vértices: segue esperando
    const g: GeometriaFeicao = tipo === 'LineString' ? { tipo, coordenadas: [...this.vertices] } : { tipo, aneis: [[...this.vertices]] };
    this.inserir(g);
  }

  private inserir(guia: GeometriaFeicao): void {
    const nome = this.nomeBloco;
    const op = this.opcoesInserir;
    if (!nome || !op) return;
    const { repetir, ...resto } = op;
    // uma instância nova a cada clique: um grupoId fixo só serve à primeira
    const r: ResultadoOperacaoBloco = this.p.blocos.inserir(nome, { ...resto, guia, ...(repetir ? { grupoId: undefined } : {}) });
    if (!r.ok || !repetir) {
      this.encerrar(r.ok ? 'concluido' : 'erro');
      return;
    }
    this.vertices = [];
    this.desenharFantasma();
  }

  private desenharFantasma(): void {
    const g = this.fantasma;
    if (!g) return;
    g.clearLayers();
    const estilo = { color: corCad(this.mapa, 'mover'), weight: 2, dashArray: '4 4', interactive: false } as const;
    const pts = [...this.vertices, ...(this.cursor ? [this.cursor] : [])];
    if (this.guiaDoNome() === 'poligono' && pts.length >= 3) g.addLayer(L.polygon(pts, { ...estilo, fillOpacity: 0.1 }));
    else if (pts.length >= 2) g.addLayer(L.polyline(pts, estilo));
    if (this.cursor) g.addLayer(L.circleMarker(this.cursor, { radius: 5, color: corCad(this.mapa, 'mover'), fillColor: corCad(this.mapa, 'mover'), fillOpacity: 0.6, weight: 1, interactive: false }));
  }

  // ---- mover, girar, escalar ----

  private cliqueGesto(p: LatLonPar, shift: boolean): void {
    if (!this.ref) {
      this.ref = p;
      this.cursor = p;
      return;
    }
    const e = this.efeito(p, shift);
    const id = this.grupoId;
    if (!e || !id) return; // gesto sem efeito (cursor sobre o centro): espera outro clique
    const r = this.p.blocos.editar(id, { ...(e.guia ? { guia: e.guia } : {}), ...(e.xf ? { xf: e.xf } : {}) });
    this.encerrar(r.ok ? 'concluido' : 'erro');
  }

  private efeito(p: LatLonPar, shift: boolean) {
    const modo = this.modoAtual;
    const mestre = this.original;
    if (!this.ref || !mestre || (modo !== 'mover' && modo !== 'girar' && modo !== 'escalar')) return null;
    const m = lerMarcasDeBloco(mestre);
    return efeitoDoGesto(modo, mestre.geometria, m?.xf, this.ref, p, shift ? { passoGraus: 15 } : {});
  }

  private previa(p: LatLonPar, shift: boolean): void {
    const mestre = this.original;
    const e = this.efeito(p, shift);
    if (!mestre || !e) return;
    const m = lerMarcasDeBloco(mestre);
    if (!m || !ehMestre(m)) return;
    const def = this.p.blocos.registro.obter(m.tipo);
    if (!def) return;
    let previsto: Feicao | null = e.guia ? { ...mestre, geometria: e.guia } : mestre;
    if (e.xf) previsto = mestreComTransformacao(def, previsto, e.xf);
    if (previsto) this.p.previsualizarMestre(previsto);
    // linha elástica da referência ao cursor
    const g = this.fantasma;
    if (g && this.ref) {
      g.clearLayers();
      g.addLayer(L.polyline([this.ref, p], { color: corCad(this.mapa, 'mover'), weight: 1.5, dashArray: '4 4', interactive: false }));
    }
  }
}
