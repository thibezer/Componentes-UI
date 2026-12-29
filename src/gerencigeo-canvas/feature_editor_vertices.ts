import L from 'leaflet';
import { focoEmCampoDeTexto, focoEmControleAcionavel } from '../core/alvo-digitavel';
import type { Feicao, GeometriaFeicao, LatLonPar } from './feature_types';
import { deslocamentoDoPonto } from './feature_entrada_valores';
import { ESPACO_GEOGRAFICO } from './espaco/espaco_geografico';
import {
  alcaLatente, alternarSuavidade, comPontos, MAX_NOS_COM_ALCA_LATENTE, inserirPonto, minimoVertices, moverAlca, nosDe, nosOuVertices, pontoMedioDoSegmento, pontosDe, pontosDaBordaDoCirculo, RAIO_MINIMO_EDICAO_CIRCULO_M,
  segmentosDoEditor, type QualAlca
} from './feature_edicao_ops';
import {
  arcoNoSegmento, concordarNo, curvarSegmento, definirAlcaPolar, definirTipoDoNo, endireitarSegmento, endireitarTodosNos, moldarSegmento,
  moverNoPara, removerNoPreservandoForma, suavizarTodosNos, pontoMaisProximoNoSegmento, restringirAngulo, T_MOLDE_MAX, T_MOLDE_MIN
} from './feature_edicao_nos';
import type { TipoNo } from './feature_curvas';
import { PainelNo } from './feature_editor_painel_no';
import {
  areaDaGeometria, distanciaMetros, extensaoDaGeometria, formatarArea, formatarExtensao
} from './feature_metricas';
import { htmlMarcadorSnap, type ResultadoSnap, type TipoSnap } from './feature_snap';
import {
  CSS_BARRA_HUD, CSS_POSICAO_HUD, acoplarHud, chamarSeguro, cssBotaoHud, ligarHoverHud, separadorHud, type HudAcoplado, type OpcaoHud
} from './feature_hud';
import { alcaPolar } from './feature_edicao_nos';
import { resolverVisual, type OpcaoVisual } from './feature_visuais';
import { tipoDoNo } from './feature_curvas';
import { corCad, varCad } from './cores_cad';

/*
 * Editor visual de vértices (Leaflet): uma alça arrastável por vértice, alças-fantasma nos pontos
 * médios (clique insere), botão direito ou Delete exclui, snap durante o arrasto e HUD com medidas ao vivo.
 * Cada gesto (soltar alça, inserir, excluir, curva ↔ canto) entra num histórico: Ctrl+Z desfaz, Ctrl+Shift+Z / Ctrl+Y
 * refaz e "Cancelar" volta à geometria de quando a edição começou.
 * A geometria é recalculada pelas funções puras de feature_edicao_ops.ts.
 */

export const ID_HUD_EDICAO = 'cm-vertex-edit-hud';
const PANE_EDICAO = 'cad-edicao-vertices';
/** Visual estilo Illustrator/Affinity: um só azul de acento; nó = quadrado pequeno (cheio quando selecionado), alça = bolinha ligada por haste fina. */
const COR = varCad('vertice');
const COR_ALCA = COR;
const COR_SELECIONADA = COR;
const HALO = '0 0 0 1px rgba(255,255,255,.95),0 1px 3px rgba(0,0,0,.45)';
/** Um duplo clique que começou inserindo um vértice (no fantasma) não converte o nó novo em curva dentro deste prazo. */
const JANELA_DUPLO_CLIQUE_MS = 600;
/** Gestos guardados para desfazer. */
const LIMITE_HISTORICO = 100;
/** Segmentos menores que isto na tela não ganham fantasma (ele cobriria as alças das pontas). */
const FANTASMA_MIN_PX = 24;
const AVISO_MS = 2500;
/** Distância (px) do cursor ao traçado para agarrar um segmento e moldá-lo. */
const TOLERANCIA_MOLDE_PX = 7;
/** O cursor precisa andar isto (px) para o gesto virar moldagem (clique simples não mexe na curva). */
const LIMIAR_MOLDE_PX = 3;
/** Passo do ângulo travado (Ctrl) ao arrastar uma alça. */
const PASSO_ANGULO_GRAUS = 45;

export interface DependenciasEditor {
  map: L.Map;
  /** Snap para a posição do cursor, ignorando o vértice em arrasto. Já considera se o snap está ligado. */
  buscarSnap: (coord: LatLonPar, excluir: { feicaoId: string; camadaId: string; vertice?: number }, referencia?: LatLonPar) => ResultadoSnap | null;
  snapLigado: () => boolean;
  alternarSnap: () => void;
  /** Mostra a geometria nova no mapa sem gravar (durante o arrasto). */
  previsualizar: (f: Feicao) => void;
  /** Fim de cada gesto (soltar alça, inserir, excluir, desfazer): grava a feição. */
  aoGesto: (f: Feicao) => void;
  /** A edição terminou (Concluir, Esc, ou chamada de `parar`). */
  aoEncerrar: (f: Feicao) => void;
  /**
   * Barra de ferramentas da edição: `'padrao'` (omitido) = a barra pronta do kit; `'nenhum'` = sem barra; função = UI
   * própria, que recebe o editor e chama as mesmas ações públicas (`desfazer`, `refazer`, `cancelar`, `parar`,
   * `excluirSelecionado`, `suavizarTudo`, `endireitarTudo`, `moverNoSelecionadoPara`...). O painel do nó só existe na barra padrão.
   */
  hud?: OpcaoHud<EditorVertices>;
  /** A cada mudança do que a barra mostra (nós, medidas, snap, nó selecionado, desfazer/refazer), com ou sem barra; e `ativo: false` ao encerrar. */
  aoEstado?: (estado: EstadoEditorVertices) => void;
  /** Mensagem curta para o usuário (recusa, nada a desfazer, entrada inválida). Sem isto, só a barra padrão a mostra. */
  aoAviso?: (texto: string) => void;
  /**
   * Visual das alças: `'padrao'` (omitido) = quadradinhos/bolinhas do kit; função = o elemento do app para cada alça
   * (`null` = padrão daquela alça); `'nenhum'` = o kit não desenha nem deixa arrastar alça alguma (o app desenha as suas
   * a partir de `estado.vertices` / `estado.alcasBezier` e chama `arrastarPara`, `arrastarAlcaPara`, `selecionarNo`,
   * `inserirVerticeApos`, `excluirSelecionado`).
   */
  alcas?: OpcaoVisual<InfoAlcaEditor>;
}

/** Qual alça o kit vai desenhar (entrada da função `alcas`). */
export interface InfoAlcaEditor {
  /** `no` = vértice; `ponto-medio` = fantasma que insere um nó; `bezier` = alça de curva. */
  tipo: 'no' | 'ponto-medio' | 'bezier';
  /** Nó a que a alça pertence (no `ponto-medio`, o nó anterior ao segmento). */
  indice: number;
  qual?: QualAlca;
  selecionado: boolean;
  /** Alça de curva ainda reta (só sugerida). */
  latente: boolean;
  /** Lado da área clicável, em px; o elemento do app é centralizado nela. */
  tamanho: number;
}

/** Nó selecionado: o que o painel do nó mostra. */
export interface DetalheNoEditor {
  indice: number;
  tipo: TipoNo;
  ponto: LatLonPar;
  alcaEntrada: { comprimentoM: number; azimuteGraus: number } | null;
  alcaSaida: { comprimentoM: number; azimuteGraus: number } | null;
  /** O trecho que sai deste nó existe (dá para endireitar/curvar/arco). */
  temTrechoSeguinte: boolean;
}

/** O que a barra de edição mostra, para quem desenha a própria UI. */
export interface EstadoEditorVertices {
  ativo: boolean;
  tipoGeometria: GeometriaFeicao['tipo'] | null;
  feicaoId: string | null;
  /** Quantidade de nós (vértices). */
  nos: number;
  /** Posição de cada nó (cópia). */
  vertices: LatLonPar[];
  /** Alças de curva visíveis agora, com a posição. */
  alcasBezier: Array<{ indice: number; qual: QualAlca; pos: LatLonPar; latente: boolean }>;
  /** Texto de medida pronto (área e perímetro, extensão, coordenada ou raio), igual ao da barra padrão. */
  medida: string;
  /** m², para polígono e círculo. */
  areaM2: number | null;
  /** m (perímetro ou extensão), para linha e polígono. */
  extensaoM: number | null;
  /** m, só para círculo. */
  raioM: number | null;
  snapLigado: boolean;
  noSelecionado: number | null;
  detalheNo: DetalheNoEditor | null;
  podeDesfazer: boolean;
  podeRefazer: boolean;
}

const ESTADO_INATIVO: EstadoEditorVertices = Object.freeze({
  ativo: false, tipoGeometria: null, feicaoId: null, nos: 0, vertices: [], alcasBezier: [], medida: '', areaM2: null, extensaoM: null, raioM: null,
  snapLigado: false, noSelecionado: null, detalheNo: null, podeDesfazer: false, podeRefazer: false
});

const mesmaGeometria = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

export class EditorVertices {
  private feicaoAtual: Feicao | null = null;
  /** Feição como foi gravada pela última vez (base do histórico). */
  private base: Feicao | null = null;
  /** Feição de quando a edição começou (ou da última mudança externa): destino do "Cancelar". */
  private inicial: Feicao | null = null;
  private historico: Feicao[] = [];
  private refeitos: Feicao[] = [];
  private pts: LatLonPar[] = [];
  private alcas: L.Marker[] = [];
  private fantasmas: Array<{ marker: L.Marker; i: number; j: number }> = [];
  /** Alças de Bézier (só em feição com curva): marcador + haste até o nó. */
  private alcasBezier: Array<{ marker: L.Marker; haste: L.Polyline; i: number; qual: QualAlca; latente: boolean }> = [];
  private marcadorSnap: L.Marker | null = null;
  private ultimoTipoSnap: TipoSnap | null = null;
  /** Barra padrão do kit (`null` com `hud: 'nenhum'` ou UI própria). */
  private hud: HTMLElement | null = null;
  private hudAcoplado: HudAcoplado | null = null;
  private grupo: L.LayerGroup | null = null;
  private ultimaInsercao = 0;
  private selecionado: number | null = null;
  /** Alças sendo arrastadas agora (a feição não é refeita por fora enquanto houver arraste). */
  private arrastando = 0;
  /** A gravação do gesto está em andamento: o eco vindo dos dados é nosso, não uma mudança externa. */
  private gravando = false;
  /** Polígono de 4 cantos alinhado aos eixos: arrastar um canto mantém o retângulo (Shift solta). */
  private retangulo = false;
  private avisoTimer: ReturnType<typeof setTimeout> | null = null;
  private painel: PainelNo | null = null;
  private moldeArrastoDoMapa = false;
  /** Moldagem de segmento em curso (arrastar o traçado): segmento, parâmetro agarrado e ponto de partida na tela. */
  private molde: { i: number; t: number; x: number; y: number; moveu: boolean; antes: Feicao } | null = null;

  constructor(private dep: DependenciasEditor) {}

  public get ativo(): boolean {
    return this.feicaoAtual !== null;
  }

  private get ehCirculo(): boolean {
    return this.feicaoAtual?.geometria.tipo === 'Circle';
  }

  public get feicao(): Feicao | null {
    return this.feicaoAtual;
  }

  /** Nó selecionado (clique na alça), ou `null`. */
  public get noSelecionado(): number | null {
    return this.selecionado;
  }

  public get podeDesfazer(): boolean {
    return this.historico.length > 0;
  }

  public get podeRefazer(): boolean {
    return this.refeitos.length > 0;
  }

  public iniciar(f: Feicao): void {
    this.parar();
    this.feicaoAtual = f;
    this.base = f;
    this.inicial = f;
    this.historico = [];
    this.refeitos = [];
    this.selecionado = null;
    this.pts = this.pontosDoEditor(f.geometria).map((p) => [p[0], p[1]] as LatLonPar);
    this.retangulo = this.detectarRetangulo();
    const map = this.dep.map;
    if (!map.getPane(PANE_EDICAO)) {
      const pane = map.createPane(PANE_EDICAO);
      pane.style.zIndex = '9000';
    }
    this.grupo = L.layerGroup().addTo(map);
    map.on('zoomend', this.aoZoom);
    window.addEventListener('keydown', this.aoTecla);
    map.getContainer().addEventListener('mousedown', this.aoMouseDownMapa, true);
    this.montarHud();
    this.reconstruir();
  }

  /** Encerra a edição (idempotente). */
  public parar(): void {
    const f = this.feicaoAtual;
    if (!f) return;
    this.feicaoAtual = null;
    this.base = null;
    this.inicial = null;
    this.historico = [];
    this.refeitos = [];
    this.selecionado = null;
    this.arrastando = 0;
    this.alcas = [];
    this.fantasmas = [];
    this.alcasBezier = [];
    this.dep.map.off('zoomend', this.aoZoom);
    window.removeEventListener('keydown', this.aoTecla);
    this.dep.map.getContainer().removeEventListener('mousedown', this.aoMouseDownMapa, true);
    this.finalizarMolde(false);
    this.painel = null;
    if (this.avisoTimer) clearTimeout(this.avisoTimer);
    this.avisoTimer = null;
    this.grupo?.remove();
    this.grupo = null;
    this.marcadorSnap = null;
    this.ultimoTipoSnap = null;
    this.hudAcoplado?.remover();
    this.hudAcoplado = null;
    this.hud = null;
    chamarSeguro(this.dep.aoEstado, ESTADO_INATIVO);
    this.dep.aoEncerrar(f);
  }

  /** O que a barra mostra agora (nós, medidas, snap, nó selecionado, desfazer/refazer). Inativo fora da edição. */
  public get estado(): EstadoEditorVertices {
    return this.calcularEstado();
  }

  /** Detalhe do nó selecionado (tipo, coordenada, alças), ou `null` sem seleção. */
  public get detalheDoNoSelecionado(): DetalheNoEditor | null {
    return this.detalheNo(this.feicaoAtual ? this.geometriaAtual() : null);
  }

  private detalheNo(g: GeometriaFeicao | null): DetalheNoEditor | null {
    const i = this.selecionado;
    const nos = g ? nosOuVertices(g) : null;
    const no = nos && i !== null ? nos[i] : undefined;
    if (!g || !nos || !no || i === null) return null;
    return {
      indice: i,
      tipo: tipoDoNo(no),
      ponto: [no.ponto[0], no.ponto[1]],
      alcaEntrada: alcaPolar(g, i, 'entrada'),
      alcaSaida: alcaPolar(g, i, 'saida'),
      temTrechoSeguinte: i < nos.length - 1 || g.tipo === 'Polygon'
    };
  }

  private calcularEstado(geometria?: GeometriaFeicao): EstadoEditorVertices {
    if (!this.feicaoAtual) return ESTADO_INATIVO;
    const g = geometria ?? this.geometriaAtual();
    const m = this.medidasDe(g);
    return {
      ativo: true,
      tipoGeometria: g.tipo,
      feicaoId: this.feicaoAtual.id,
      nos: this.pts.length,
      vertices: this.pts.map((p) => [p[0], p[1]] as LatLonPar),
      alcasBezier: this.alcasBezier.map((a) => {
        const { lat, lng } = a.marker.getLatLng();
        return { indice: a.i, qual: a.qual, pos: [lat, lng] as LatLonPar, latente: a.latente };
      }),
      medida: m.medida,
      areaM2: m.areaM2,
      extensaoM: m.extensaoM,
      raioM: g.tipo === 'Circle' ? g.raioMetros : null,
      snapLigado: this.dep.snapLigado(),
      noSelecionado: this.selecionado,
      detalheNo: this.detalheNo(g),
      podeDesfazer: this.historico.length > 0,
      podeRefazer: this.refeitos.length > 0
    };
  }

  /** Avisa o consumidor (se ele escuta) do estado atual; barato quando ninguém escuta. */
  private emitirEstado(geometria?: GeometriaFeicao): void {
    if (!this.dep.aoEstado || !this.feicaoAtual) return;
    chamarSeguro(this.dep.aoEstado, this.calcularEstado(geometria));
  }

  private medidasDe(g: GeometriaFeicao): { medida: string; areaM2: number | null; extensaoM: number | null } {
    if (g.tipo === 'Polygon') {
      const area = areaDaGeometria(g) ?? 0;
      const ext = extensaoDaGeometria(g) ?? 0;
      return { medida: `Área ${formatarArea(area)} · perím. ${formatarExtensao(ext)}`, areaM2: area, extensaoM: ext };
    }
    if (g.tipo === 'LineString') {
      const ext = extensaoDaGeometria(g) ?? 0;
      return { medida: formatarExtensao(ext), areaM2: null, extensaoM: ext };
    }
    if (g.tipo === 'Point') {
      return { medida: `${g.coordenada[0].toFixed(6)}, ${g.coordenada[1].toFixed(6)}`, areaM2: null, extensaoM: null };
    }
    if (g.tipo === 'Circle') {
      const area = areaDaGeometria(g) ?? 0;
      return { medida: `Raio: ${formatarExtensao(g.raioMetros)} · Área: ${formatarArea(area)}`, areaM2: area, extensaoM: null };
    }
    return { medida: '', areaM2: null, extensaoM: null };
  }

  /** Descarta tudo o que foi feito desde o começo da edição (um gesto só: o histórico não é percorrido) e encerra. */
  public cancelar(): void {
    const f = this.feicaoAtual;
    const inicial = this.inicial;
    if (!f || !inicial) return;
    if (!mesmaGeometria(inicial.geometria, f.geometria)) {
      const volta = { ...f, geometria: inicial.geometria };
      this.feicaoAtual = volta;
      this.dep.previsualizar(volta);
      this.gravar(volta);
    }
    this.parar();
  }

  /** A feição foi alterada por fora (API, outro operador): refaz as alças com a geometria nova. */
  public sincronizar(f: Feicao): void {
    if (!this.feicaoAtual || this.feicaoAtual.id !== f.id) return;

    if (this.gravando) {
      // eco da nossa própria gravação (já normalizado): mantém o histórico
      this.feicaoAtual = f;
      this.base = f;
      if (!(this.ehCirculo && this.circuloCompativel(f))) {
        this.pts = this.pontosDoEditor(f.geometria).map((p) => [p[0], p[1]] as LatLonPar);
      }
      this.retangulo = this.detectarRetangulo();
      this.reconstruir();
      return;
    }

    if (this.arrastando > 0) {
      // não destrói a alça em arrasto: o resto da feição vem de fora e a geometria do gesto em curso vence ao soltar
      this.feicaoAtual = { ...f, geometria: this.feicaoAtual.geometria };
      return;
    }

    if (this.base && mesmaGeometria(f.geometria, this.base.geometria)) {
      // só estilo/propriedades mudaram: nada a refazer nem a esquecer
      this.feicaoAtual = f;
      this.base = f;
      return;
    }

    // outra geometria vinda de fora: desfazer passaria por cima dela, então o histórico recomeça daqui
    this.feicaoAtual = f;
    this.base = f;
    this.inicial = f;
    this.historico = [];
    this.refeitos = [];
    this.selecionado = null;
    this.pts = this.pontosDoEditor(f.geometria).map((p) => [p[0], p[1]] as LatLonPar);
    this.retangulo = this.detectarRetangulo();
    this.reconstruir();
  }

  /** O círculo da feição bate com as alças atuais (centro e raio): a alça da borda fica onde o usuário a soltou. */
  private circuloCompativel(f: Feicao): boolean {
    const g = f.geometria;
    if (g.tipo !== 'Circle' || this.pts.length < 2) return false;
    return g.centro[0] === this.pts[0][0] && g.centro[1] === this.pts[0][1]
      && Math.abs(distanciaMetros(this.pts[0], this.pts[1]) - g.raioMetros) < 0.01;
  }

  /** Atualiza o texto "Snap" do HUD (e avisa `aoEstado`) quando o snap é ligado/desligado. */
  public atualizarSnapNoHud(): void {
    const el = this.hud?.querySelector('[data-campo="snap"]');
    if (el) el.textContent = `Snap ${this.dep.snapLigado() ? 'on' : 'off'} (S)`;
    this.emitirEstado();
  }

  // ---- construção ----

  private geometriaAtual() {
    return comPontos(this.feicaoAtual!.geometria, this.pts);
  }

  private feicaoComPontos(): Feicao {
    return { ...this.feicaoAtual!, geometria: this.geometriaAtual() };
  }

  private detectarRetangulo(): boolean {
    const g = this.feicaoAtual?.geometria;
    if (!g || g.tipo !== 'Polygon' || g.curva || this.pts.length !== 4) return false;
    const [a, b, c, d] = this.pts;
    const horizontalPrimeiro = a[0] === b[0] && b[1] === c[1] && c[0] === d[0] && d[1] === a[1];
    const verticalPrimeiro = a[1] === b[1] && b[0] === c[0] && c[1] === d[1] && d[0] === a[0];
    return horizontalPrimeiro || verticalPrimeiro;
  }

  /** Alças da feição: as de sempre e, no círculo, o centro e as 4 da borda (leste, norte, oeste, sul; só a de leste define o raio na geometria). */
  private pontosDoEditor(g: GeometriaFeicao): LatLonPar[] {
    if (g.tipo === 'Circle') return [g.centro, ...pontosDaBordaDoCirculo(g.centro, g.raioMetros)].map((p) => [p[0], p[1]] as LatLonPar);
    return pontosDe(g).map((p) => [p[0], p[1]] as LatLonPar);
  }

  private reconstruir(): void {
    this.grupo?.clearLayers();
    this.alcas = [];
    this.fantasmas = [];
    this.alcasBezier = [];
    if (!this.feicaoAtual || !this.grupo) return;
    if (this.selecionado !== null && this.selecionado >= this.pts.length) this.selecionado = null;

    const g = this.feicaoAtual.geometria;
    this.pts.forEach((p, i) => {
      const alca = this.criarAlca(p, i);
      this.alcas.push(alca);
      this.grupo!.addLayer(alca);
    });

    this.criarAlcasBezier();

    if (g.tipo !== 'Point') {
      for (const [i, j] of segmentosDoEditor(this.geometriaAtual())) {
        if (!this.segmentoLongoNaTela(i, j)) continue;
        const f = this.criarFantasma(i, j);
        this.fantasmas.push(f);
        this.grupo.addLayer(f.marker);
      }
    }
    this.atualizarHud();
  }

  /** Segmento curto demais na tela não ganha fantasma: ele ficaria por cima das alças das pontas. */
  private segmentoLongoNaTela(i: number, j: number): boolean {
    const a = this.pts[i];
    const b = this.pts[j];
    if (!a || !b) return false;
    const pa = this.dep.map.latLngToContainerPoint(a);
    const pb = this.dep.map.latLngToContainerPoint(b);
    return Math.hypot(pa.x - pb.x, pa.y - pb.y) >= FANTASMA_MIN_PX;
  }

  private aoZoom = (): void => {
    if (this.feicaoAtual && this.arrastando === 0) this.reconstruir();
  };

  /** Área de clique de `tam` px com o desenho de `visivel` px centralizado (o alvo fica confortável, o ponto fino). */
  private icone(classe: string, tam: number, estilo: string, visivel = tam): L.DivIcon {
    return L.divIcon({
      className: `custom-leaflet-marker ${classe}`,
      iconSize: [tam, tam],
      html: `<div style="width:${tam}px;height:${tam}px;display:flex;align-items:center;justify-content:center"><div style="width:${visivel}px;height:${visivel}px;box-sizing:border-box;${estilo}"></div></div>`
    });
  }

  /** O app desenha as alças (função) ou ninguém desenha (`'nenhum'`): decide o ícone; `null` = o padrão do kit. */
  private iconeDoApp(classe: string, info: InfoAlcaEditor): L.DivIcon | null {
    const v = resolverVisual(this.dep.alcas, info);
    if (v === 'padrao') return null;
    if (v === 'nenhum') return L.divIcon({ className: '', iconSize: [0, 0], html: '' });
    const caixa = document.createElement('div');
    caixa.style.cssText = `width:${info.tamanho}px;height:${info.tamanho}px;display:flex;align-items:center;justify-content:center`;
    caixa.appendChild(v);
    return L.divIcon({ className: `custom-leaflet-marker ${classe}`, iconSize: [info.tamanho, info.tamanho], html: caixa });
  }

  /** As alças existem para o usuário pegar (`false` com `alcas: 'nenhum'`). */
  private get alcasInterativas(): boolean {
    return this.dep.alcas !== 'nenhum';
  }

  private iconeAlca(indice: number): L.DivIcon {
    const borda = this.ehCirculo && indice >= 1;
    const selecionada = this.selecionado === indice;
    const doApp = this.iconeDoApp('cad-vertex-handle', { tipo: 'no', indice, selecionado: selecionada, latente: false, tamanho: 16 });
    if (doApp) return doApp;
    const fundo = selecionada ? COR_SELECIONADA : '#fff';
    return this.icone(
      'cad-vertex-handle', 16,
      `background:${fundo};border:1.5px solid ${COR};box-shadow:${HALO};border-radius:${borda ? '50%' : '1px'};cursor:${borda ? (indice % 2 === 1 ? 'ew-resize' : 'ns-resize') : 'move'}`,
      selecionada ? 9 : 8
    );
  }

  private criarAlca(p: LatLonPar, indice: number): L.Marker {
    const marker = L.marker(p, {
      icon: this.iconeAlca(indice),
      draggable: this.alcasInterativas,
      interactive: this.alcasInterativas,
      pane: PANE_EDICAO,
      keyboard: false
    });

    marker.on('dragstart', () => { this.arrastando++; });
    marker.on('drag', (ev: L.LeafletEvent) => {
      const o = (ev as unknown as { originalEvent?: MouseEvent }).originalEvent;
      this.aoArrastar(marker, indice, !!o?.shiftKey);
    });
    marker.on('dragend', () => {
      this.arrastando = Math.max(0, this.arrastando - 1);
      this.esconderSnap();
      this.selecionado = indice;
      this.retangulo = this.detectarRetanguloDe(this.pts);
      this.confirmar(this.feicaoComPontos());
      this.atualizarSelecaoVisual();
    });
    // clique (sem arrasto) seleciona o nó: Delete ou o botão do HUD o exclui
    marker.on('click', (ev: L.LeafletMouseEvent) => {
      L.DomEvent.stopPropagation(ev.originalEvent);
      this.selecionarNo(indice);
    });
    marker.on('contextmenu', (ev: L.LeafletMouseEvent) => {
      L.DomEvent.preventDefault(ev.originalEvent);
      L.DomEvent.stopPropagation(ev.originalEvent);
      this.excluir(indice);
    });
    // duplo clique: canto ↔ suave (numa linha/polígono comum, é o que converte em curva)
    marker.on('dblclick', (ev: L.LeafletMouseEvent) => {
      L.DomEvent.stopPropagation(ev.originalEvent);
      // duplo clique num fantasma: o 1º clique inseriu o vértice e o 2º caiu na alça nova; não é pedido de curva
      if (Date.now() - this.ultimaInsercao < JANELA_DUPLO_CLIQUE_MS) return;
      this.alternarSuave(indice);
    });
    return marker;
  }

  private detectarRetanguloDe(pts: LatLonPar[]): boolean {
    const antes = this.pts;
    this.pts = pts;
    try {
      return this.detectarRetangulo();
    } finally {
      this.pts = antes;
    }
  }

  // ---- seleção de nó ----

  /** Seleciona o nó `indice` (destacado na tela); `null` limpa. */
  public selecionarNo(indice: number | null): void {
    this.selecionado = indice !== null && indice >= 0 && indice < this.pts.length ? indice : null;
    this.atualizarSelecaoVisual();
    this.atualizarBotoes();
  }

  private atualizarSelecaoVisual(): void {
    this.alcas.forEach((a, i) => a.setIcon(this.iconeAlca(i)));
    // as alças de Bézier mostradas dependem do nó selecionado; os marcadores dos nós ficam (o 2× clique precisa deles)
    this.refazerAlcasBezier();
    this.atualizarBotoes();
  }

  // ---- alças de Bézier ----

  private criarAlcasBezier(): void {
    const g = this.feicaoAtual?.geometria;
    if (!g || (g.tipo !== 'LineString' && g.tipo !== 'Polygon')) return;
    this.pts.forEach((_, i) => this.completarAlcasDoNo(i));
  }

  /**
   * Quais alças aparecem: sem nó selecionado, só as reais (o que já é curva); com nó selecionado, as dele (reais e latentes)
   * e as dos vizinhos que moldam os trechos ligados a ele. Todas ao mesmo tempo seria ruído.
   */
  private alcaVisivel(i: number, qual: QualAlca, latente: boolean): boolean {
    const s = this.selecionado;
    if (s === null) return !latente;
    if (i === s) return true;
    if (latente) return false;
    const n = this.pts.length;
    const fechada = this.feicaoAtual?.geometria.tipo === 'Polygon';
    const ant = s > 0 ? s - 1 : fechada ? n - 1 : -1;
    const prox = s < n - 1 ? s + 1 : fechada ? 0 : -1;
    return (i === ant && qual === 'saida') || (i === prox && qual === 'entrada');
  }

  private refazerAlcasBezier(): void {
    for (const a of this.alcasBezier) {
      this.grupo?.removeLayer(a.marker);
      this.grupo?.removeLayer(a.haste);
    }
    this.alcasBezier = [];
    if (this.feicaoAtual && this.grupo) this.criarAlcasBezier();
  }

  /** Posição da alça: a real do nó ou, se o nó é de canto, a latente (sempre à mão para curvar). */
  private posicaoDaAlca(g: GeometriaFeicao, i: number, qual: QualAlca): { pos: LatLonPar; latente: boolean } | null {
    const real = nosDe(g)?.[i]?.[qual];
    if (real) return { pos: real, latente: false };
    if (this.pts.length > MAX_NOS_COM_ALCA_LATENTE) return null;
    const pos = alcaLatente(g, i, qual);
    return pos ? { pos, latente: true } : null;
  }

  private iconeDaAlca(latente: boolean, indice = -1, qual: QualAlca = 'saida'): L.DivIcon {
    const doApp = this.iconeDoApp('cad-bezier-handle', { tipo: 'bezier', indice, qual, selecionado: this.selecionado === indice, latente, tamanho: 14 });
    if (doApp) return doApp;
    return this.icone(
      'cad-bezier-handle', 14,
      latente
        ? `background:rgba(255,255,255,.55);border:1px solid ${COR_ALCA};box-shadow:${HALO};opacity:.75;border-radius:50%;cursor:move`
        : `background:${COR_ALCA};border:1.5px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.35);border-radius:50%;cursor:move`,
      latente ? 6 : 8
    );
  }

  /** Cria os marcadores das alças do nó que ainda não têm (reais, ou latentes nos nós de canto e nas poligonais). */
  private completarAlcasDoNo(i: number): void {
    const g = this.feicaoAtual && this.geometriaAtual();
    const no = g && nosOuVertices(g)?.[i];
    if (!g || !no || !this.grupo) return;
    for (const qual of ['entrada', 'saida'] as const) {
      const p = this.posicaoDaAlca(g, i, qual);
      if (!p || !this.alcaVisivel(i, qual, p.latente) || this.alcasBezier.some((a) => a.i === i && a.qual === qual)) continue;
      const haste = L.polyline([no.ponto, p.pos], {
        pane: PANE_EDICAO, color: corCad(this.dep.map, 'vertice'), weight: 1, opacity: !this.alcasInterativas ? 0 : p.latente ? 0.4 : 1, dashArray: undefined, interactive: false
      });
      const marker = L.marker(p.pos, { icon: this.iconeDaAlca(p.latente, i, qual), draggable: this.alcasInterativas, interactive: this.alcasInterativas, pane: PANE_EDICAO, keyboard: false });
      const entrada = { marker, haste, i, qual, latente: p.latente };
      marker.on('dragstart', () => { this.arrastando++; });
      marker.on('drag', (ev: L.LeafletEvent) => {
        const o = (ev as unknown as { originalEvent?: MouseEvent }).originalEvent;
        this.aoArrastarAlca(entrada, !o?.shiftKey, !!(o?.ctrlKey || o?.metaKey));
      });
      marker.on('dragend', () => {
        this.arrastando = Math.max(0, this.arrastando - 1);
        this.esconderSnap();
        this.confirmar(this.feicaoAtual!);
        // puxar uma alça seleciona o nó dela: o painel e as alças vizinhas passam a mostrá-lo
        if (this.selecionado !== i) {
          this.selecionado = i;
          this.atualizarSelecaoVisual();
        }
      });
      this.alcasBezier.push(entrada);
      this.grupo.addLayer(haste);
      this.grupo.addLayer(marker);
    }
  }

  /** Reposiciona marcadores e hastes de todas as alças conforme a geometria atual. */
  private sincronizarAlcasBezier(): void {
    const g = this.feicaoAtual && this.geometriaAtual();
    const nos = g && nosOuVertices(g);
    if (!g || !nos) return;
    for (const a of this.alcasBezier) {
      const p = this.posicaoDaAlca(g, a.i, a.qual);
      if (!p || !nos[a.i]) continue;
      const { lat, lng } = a.marker.getLatLng();
      if (lat !== p.pos[0] || lng !== p.pos[1]) a.marker.setLatLng(p.pos);
      a.haste.setLatLngs([nos[a.i].ponto, p.pos]);
      if (a.latente !== p.latente) {
        a.latente = p.latente;
        a.marker.setIcon(this.iconeDaAlca(p.latente, a.i, a.qual));
        a.haste.setStyle({ opacity: p.latente ? 0.4 : 1, dashArray: undefined });
      }
    }
  }

  /** `simetrica = false` (Shift): alça independente. `travar` (Ctrl): ângulo em múltiplos de 45° em relação ao nó. */
  private aoArrastarAlca(a: { marker: L.Marker; i: number; qual: QualAlca }, simetrica: boolean, travar = false): void {
    const f = this.feicaoAtual;
    if (!f) return;
    let pos: LatLonPar = [a.marker.getLatLng().lat, a.marker.getLatLng().lng];
    const no = nosOuVertices(f.geometria)?.[a.i];
    if (travar && no) {
      pos = restringirAngulo(no.ponto, pos, PASSO_ANGULO_GRAUS);
      a.marker.setLatLng(pos);
      this.esconderSnap();
    } else if (this.dep.snapLigado()) {
      // a alça pode encostar em vértices/arestas de OUTRAS feições (os pontos de apoio da própria curva não atraem)
      const snap = this.dep.buscarSnap(pos, { feicaoId: f.id, camadaId: f.camadaId, vertice: a.i });
      if (snap && snap.feicaoId !== f.id) {
        pos = snap.coordenada;
        a.marker.setLatLng(pos);
        this.mostrarSnap(pos, snap.tipo);
      } else {
        this.esconderSnap();
      }
    } else {
      this.esconderSnap();
    }
    const nova = moverAlca(f.geometria, a.i, a.qual, pos, simetrica);
    this.feicaoAtual = { ...f, geometria: nova };
    this.completarAlcasDoNo(a.i);
    this.sincronizarAlcasBezier();
    this.dep.previsualizar(this.feicaoAtual);
    this.atualizarHud();
  }

  private alternarSuave(indice: number): void {
    const f = this.feicaoAtual;
    if (!f) return;
    const nova = alternarSuavidade(f.geometria, indice);
    if (nova === f.geometria) return;
    this.feicaoAtual = { ...f, geometria: nova };
    this.reconstruir();
    this.dep.previsualizar(this.feicaoAtual);
    this.confirmar(this.feicaoAtual);
  }

  private criarFantasma(i: number, j: number): { marker: L.Marker; i: number; j: number } {
    const marker = L.marker(pontoMedioDoSegmento(this.geometriaAtual(), i, j), {
      icon: this.iconeDoApp('cad-vertex-ghost', { tipo: 'ponto-medio', indice: i, selecionado: false, latente: false, tamanho: 14 })
        ?? this.icone('cad-vertex-ghost', 14, `background:#fff;opacity:.8;border:1.5px solid ${COR};box-shadow:${HALO};border-radius:50%;cursor:copy`, 6),
      draggable: this.alcasInterativas,
      interactive: this.alcasInterativas,
      pane: PANE_EDICAO,
      keyboard: false
    });
    // o editor reconstrói tudo a cada inserção/exclusão, então `i` nunca fica desatualizado
    // clique: insere no ponto médio; arraste: insere o nó já na posição solta (um gesto só, como o arraste de uma alça)
    marker.on('click', (ev: L.LeafletMouseEvent) => {
      L.DomEvent.stopPropagation(ev.originalEvent);
      this.ultimaInsercao = Date.now();
      this.inserir(i);
    });
    marker.on('drag', () => this.aoArrastarFantasma(marker, i));
    marker.on('dragend', () => {
      this.esconderSnap();
      this.ultimaInsercao = Date.now();
      this.inserir(i, this.posicaoDoFantasma(marker));
    });
    return { marker, i, j };
  }

  /** Posição do fantasma em arrasto, com snap (ignorando o vértice que ainda não existe). */
  private posicaoDoFantasma(marker: L.Marker): LatLonPar {
    const f = this.feicaoAtual;
    const pos: LatLonPar = [marker.getLatLng().lat, marker.getLatLng().lng];
    if (!f || !this.dep.snapLigado()) return pos;
    return this.dep.buscarSnap(pos, { feicaoId: f.id, camadaId: f.camadaId })?.coordenada ?? pos;
  }

  private aoArrastarFantasma(marker: L.Marker, depoisDe: number): void {
    const f = this.feicaoAtual;
    const bruta: LatLonPar = [marker.getLatLng().lat, marker.getLatLng().lng];
    const snap = f && this.dep.snapLigado()
      ? this.dep.buscarSnap(bruta, { feicaoId: f.id, camadaId: f.camadaId })
      : null;
    const pos = snap ? snap.coordenada : bruta;
    if (snap) {
      marker.setLatLng(pos);
      this.mostrarSnap(pos, snap.tipo);
    } else {
      this.esconderSnap();
    }
    const previa = this.comInsercao(depoisDe, pos);
    if (!previa) return;
    this.dep.previsualizar(previa.feicao);
    this.atualizarHud(previa.feicao.geometria);
  }

  // ---- gestos ----

  private aoArrastar(alca: L.Marker, indice: number, livre = false): void {
    const f = this.feicaoAtual;
    if (!f) return;
    let pos: LatLonPar = [alca.getLatLng().lat, alca.getLatLng().lng];

    const ref = this.pts.length >= 2 && f.geometria.tipo !== 'Circle'
      ? (indice > 0 ? this.pts[indice - 1] : (f.geometria.tipo === 'Polygon' ? this.pts[this.pts.length - 1] : this.pts[1]))
      : undefined;
    const snap = this.dep.snapLigado()
      ? this.dep.buscarSnap(pos, { feicaoId: f.id, camadaId: f.camadaId, vertice: indice }, ref)
      : null;
    if (snap) {
      pos = snap.coordenada;
      alca.setLatLng(pos);
      this.mostrarSnap(pos, snap.tipo);
    } else {
      this.esconderSnap();
    }

    if (f.geometria.tipo === 'Circle' && indice === 0) {
      // mover o centro leva as 4 alças da borda junto: o raio não muda
      const dLat = pos[0] - this.pts[0][0];
      const dLon = pos[1] - this.pts[0][1];
      for (let k = 1; k < this.pts.length; k++) {
        this.pts[k] = [this.pts[k][0] + dLat, this.pts[k][1] + dLon];
        this.alcas[k]?.setLatLng(this.pts[k]);
      }
    } else if (f.geometria.tipo === 'Circle') {
      // qualquer alça da borda define o raio e fica onde foi solta; as outras três a acompanham a 90°, 180° e 270°
      this.reposicionarBordaDoCirculo(indice, pos);
      this.dep.previsualizar(this.feicaoComPontos());
      this.atualizarHud();
      return;
    }
    if (this.retangulo && !livre) this.moverCantoDoRetangulo(indice, pos);
    else this.pts[indice] = pos;
    // fantasmas vizinhos acompanham o vértice
    for (const fan of this.fantasmas) {
      if (this.retangulo && !livre) fan.marker.setLatLng(pontoMedioDoSegmento(this.geometriaAtual(), fan.i, fan.j));
      else if (fan.i === indice || fan.j === indice) fan.marker.setLatLng(pontoMedioDoSegmento(this.geometriaAtual(), fan.i, fan.j));
    }
    this.dep.previsualizar(this.feicaoComPontos());
    this.atualizarAlcasDoNo(indice);
    this.atualizarHud();
  }

  /** Alça `indice` (1 a 4) em `pos`; as demais da borda ficam a múltiplos de 90° dela, no mesmo raio (raio mínimo respeitado). */
  private reposicionarBordaDoCirculo(indice: number, pos: LatLonPar): void {
    const c = this.pts[0];
    let { dx, dy } = deslocamentoDoPonto(ESPACO_GEOGRAFICO, c, pos);
    if (!Number.isFinite(Math.hypot(dx, dy)) || Math.hypot(dx, dy) < RAIO_MINIMO_EDICAO_CIRCULO_M) {
      // alça em cima do centro (ou fora de escala): mantém a direção de leste e o raio mínimo
      dx = RAIO_MINIMO_EDICAO_CIRCULO_M;
      dy = 0;
      pos = ESPACO_GEOGRAFICO.deslocar(c, dx, dy);
    }
    for (let m = 0; m < 4; m++) {
      const k = 1 + ((indice - 1 + m) % 4);
      this.pts[k] = m === 0 ? pos : ESPACO_GEOGRAFICO.deslocar(c, dx, dy);
      if (k !== indice) this.alcas[k]?.setLatLng(this.pts[k]);
      [dx, dy] = [-dy, dx]; // gira 90° anti-horário (dx leste, dy norte, em metros)
    }
  }

  /** Move o canto `i` para `pos` e arrasta os dois vizinhos para o retângulo continuar alinhado, com o canto oposto fixo. */
  private moverCantoDoRetangulo(i: number, pos: LatLonPar): void {
    const oposto = this.pts[(i + 2) % 4];
    const n1 = (i + 1) % 4;
    const n3 = (i + 3) % 4;
    const n1CompartilhaLat = this.pts[n1][0] === this.pts[i][0];
    this.pts[i] = pos;
    this.pts[n1] = n1CompartilhaLat ? [pos[0], oposto[1]] : [oposto[0], pos[1]];
    this.pts[n3] = n1CompartilhaLat ? [oposto[0], pos[1]] : [pos[0], oposto[1]];
    this.alcas[n1]?.setLatLng(this.pts[n1]);
    this.alcas[n3]?.setLatLng(this.pts[n3]);
  }

  /** Durante o arrasto de um nó, as alças dele (e as latentes dos vizinhos) acompanham; a geometria só é gravada no fim. */
  private atualizarAlcasDoNo(_indice: number): void {
    this.sincronizarAlcasBezier();
  }

  /**
   * Feição com um nó novo logo depois de `depoisDe`, já em `destino` (padrão: o meio do segmento). Não grava nada.
   * Na curva o nó nasce sobre o traçado (sem mudar o desenho) e só depois vai para `destino`.
   */
  private comInsercao(depoisDe: number, destino?: LatLonPar): { feicao: Feicao; pts: LatLonPar[] } | null {
    const f = this.feicaoAtual;
    if (!f || this.pts.length === 0) return null;
    const g = this.geometriaAtual();
    const meio = pontoMedioDoSegmento(g, depoisDe, (depoisDe + 1) % this.pts.length);
    const nova = inserirPonto(g, depoisDe, meio);
    if (nova === g) return null;
    const pts = this.pontosDoEditor(nova).map((p) => [p[0], p[1]] as LatLonPar);
    if (destino && Number.isFinite(destino[0]) && Number.isFinite(destino[1])) pts[depoisDe + 1] = destino;
    return { feicao: { ...f, geometria: comPontos(nova, pts) }, pts };
  }

  private inserir(depoisDe: number, destino?: LatLonPar): void {
    const r = this.comInsercao(depoisDe, destino);
    if (!r) {
      // nada a inserir: refaz as alças (o fantasma arrastado volta ao ponto médio) e a prévia da geometria gravada
      this.reconstruir();
      if (this.feicaoAtual) this.dep.previsualizar(this.feicaoComPontos());
      return;
    }
    this.pts = r.pts;
    this.feicaoAtual = r.feicao;
    this.retangulo = false;
    this.selecionado = depoisDe + 1;
    this.reconstruir();
    this.dep.previsualizar(r.feicao);
    this.confirmar(r.feicao);
  }

  /** Grava o gesto: guarda a geometria anterior no histórico (se mudou) e avisa quem escuta. */
  private confirmar(f: Feicao): void {
    const antes = this.base;
    if (antes && !mesmaGeometria(antes.geometria, f.geometria)) {
      this.historico.push(antes);
      if (this.historico.length > LIMITE_HISTORICO) this.historico.shift();
      this.refeitos = [];
    }
    this.feicaoAtual = f;
    this.base = f;
    this.gravar(f);
    this.atualizarBotoes();
  }

  private gravar(f: Feicao): void {
    this.gravando = true;
    try {
      this.dep.aoGesto(f);
    } finally {
      this.gravando = false;
    }
  }

  private excluir(indice: number): boolean {
    const f = this.feicaoAtual;
    if (!f) return false;
    const g = this.geometriaAtual();
    const nova = removerNoPreservandoForma(g, indice);
    if (!nova) {
      if (g.tipo === 'Circle') this.avisar('Círculo: mova o centro ou a borda (não há nós para excluir).');
      else if (g.tipo === 'Point') this.avisar('Um ponto tem um único nó.');
      else this.avisar(`Mínimo de ${minimoVertices(g)} nós: não dá para excluir mais.`);
      return false;
    }
    this.pts = this.pontosDoEditor(nova).map((p) => [p[0], p[1]] as LatLonPar);
    this.retangulo = false;
    this.selecionado = null;
    this.reconstruir();
    const atualizada = this.feicaoComPontos();
    this.dep.previsualizar(atualizada);
    this.confirmar(atualizada);
    return true;
  }

  /** Exclui o nó selecionado (Delete/Backspace ou botão do HUD). */
  public excluirSelecionado(): boolean {
    if (this.selecionado === null) {
      this.avisar('Clique num nó para selecioná-lo e então exclua.');
      return false;
    }
    return this.excluir(this.selecionado);
  }

  /** Atalho para testes/API: mesma operação do botão direito. */
  public excluirVertice(indice: number): boolean {
    const antes = this.pts.length;
    this.excluir(indice);
    return this.pts.length < antes;
  }

  public inserirVerticeApos(indice: number): void {
    if (indice < 0 || indice >= this.pts.length) return;
    this.inserir(indice);
  }

  // ---- edição fina do nó selecionado (painel, API e testes) ----

  /** Troca a geometria por `nova` num gesto só (histórico, gravação, alças). `null` = recusada: mostra `recusa`. */
  private aplicarGeometria(nova: GeometriaFeicao | null, selecao: number | null, recusa: string): boolean {
    const f = this.feicaoAtual;
    if (!f) return false;
    if (!nova) {
      if (recusa) this.avisar(recusa);
      return false;
    }
    if (mesmaGeometria(nova, this.geometriaAtual())) return false;
    this.pts = this.pontosDoEditor(nova).map((p) => [p[0], p[1]] as LatLonPar);
    this.feicaoAtual = { ...f, geometria: nova };
    this.retangulo = false;
    this.selecionado = selecao !== null && selecao >= 0 && selecao < this.pts.length ? selecao : null;
    this.reconstruir();
    this.dep.previsualizar(this.feicaoAtual);
    this.confirmar(this.feicaoAtual);
    return true;
  }

  /** Índice do nó selecionado numa linha/polígono; sem seleção avisa e devolve `null`. */
  private noParaEditar(): number | null {
    const t = this.feicaoAtual?.geometria.tipo;
    if (t !== 'LineString' && t !== 'Polygon') return null;
    if (this.selecionado === null) {
      this.avisar('Clique num nó para selecioná-lo.');
      return null;
    }
    return this.selecionado;
  }

  /** Muda o tipo do nó selecionado (canto, suave, simétrico, livre). */
  public definirTipoDoNoSelecionado(tipo: TipoNo): boolean {
    const i = this.noParaEditar();
    return i !== null && this.aplicarGeometria(definirTipoDoNo(this.geometriaAtual(), i, tipo), i, '');
  }

  /** Move o nó selecionado para a coordenada digitada, levando as alças junto. */
  public moverNoSelecionadoPara(coord: LatLonPar): boolean {
    const i = this.noParaEditar();
    if (i === null) return false;
    const g = this.geometriaAtual();
    const nova = moverNoPara(g, i, coord);
    return this.aplicarGeometria(nova === g ? null : nova, i, 'Coordenada inválida.');
  }

  /** Põe a alça do nó selecionado a `comprimentoM` metros, no azimute dado (0 = norte, horário). */
  public definirAlcaDoNoSelecionado(qual: QualAlca, valor: { comprimentoM: number; azimuteGraus: number }): boolean {
    const i = this.noParaEditar();
    if (i === null) return false;
    const g = this.geometriaAtual();
    const nova = definirAlcaPolar(g, i, qual, valor);
    return this.aplicarGeometria(nova === g ? null : nova, i, 'Alça inválida.');
  }

  /** O trecho que sai do nó selecionado perde as alças (vira reta). */
  public endireitarSegmentoSeguinte(): boolean {
    const i = this.noParaEditar();
    return i !== null && this.aplicarGeometria(endireitarSegmento(this.geometriaAtual(), i), i, '');
  }

  /** O trecho que sai do nó selecionado ganha alças (as latentes viram reais). */
  public curvarSegmentoSeguinte(): boolean {
    const i = this.noParaEditar();
    return i !== null && this.aplicarGeometria(curvarSegmento(this.geometriaAtual(), i), i, '');
  }

  /** Troca o trecho que sai do nó selecionado por um arco de raio `raioM`, abaulado para `lado`. */
  public arcoNoSegmentoSeguinte(raioM: number, lado: 'esquerda' | 'direita' = 'esquerda'): boolean {
    const i = this.noParaEditar();
    return i !== null && this.aplicarGeometria(arcoNoSegmento(this.geometriaAtual(), i, raioM, lado), i, 'Arco: o nó precisa ter um trecho seguinte e o raio deve ser maior que zero.');
  }

  /** Arredonda o canto do nó selecionado com um arco tangente de raio `raioM` (reduzido se os vizinhos forem curtos). */
  public concordarNoSelecionado(raioM: number): boolean {
    const i = this.noParaEditar();
    return i !== null && this.aplicarGeometria(concordarNo(this.geometriaAtual(), i, raioM), null, 'Concordância: só em nó de canto com dois trechos que não estejam alinhados.');
  }

  // ---- moldar o segmento arrastando o traçado ----

  /** Segmento mais perto de `coord` (a até `toleranciaPx` pixels) e o parâmetro `t` do ponto dele; `null` se nenhum. */
  public segmentoMaisProximo(coord: LatLonPar, toleranciaPx = TOLERANCIA_MOLDE_PX): { i: number; t: number } | null {
    const f = this.feicaoAtual;
    if (!f || !Number.isFinite(coord[0]) || !Number.isFinite(coord[1])) return null;
    const g = this.geometriaAtual();
    const nos = nosOuVertices(g);
    if (!nos || (g.tipo !== 'LineString' && g.tipo !== 'Polygon')) return null;
    const map = this.dep.map;
    const alvo = map.latLngToContainerPoint(coord);
    let melhor: { i: number; t: number } | null = null;
    let menor = toleranciaPx;
    for (const [i, j] of segmentosDoEditor(g)) {
      const a = nos[i];
      const b = nos[j];
      // caixa do segmento (nós e alças) na tela: longe do cursor, nem amostra a curva
      const pts = [a.ponto, b.ponto, a.saida, b.entrada].filter((p): p is LatLonPar => !!p).map((p) => map.latLngToContainerPoint(p));
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      if (alvo.x < Math.min(...xs) - toleranciaPx || alvo.x > Math.max(...xs) + toleranciaPx
        || alvo.y < Math.min(...ys) - toleranciaPx || alvo.y > Math.max(...ys) + toleranciaPx) continue;
      const r = pontoMaisProximoNoSegmento(g, i, coord);
      if (!r) continue;
      const q = map.latLngToContainerPoint(r.ponto);
      const d = Math.hypot(q.x - alvo.x, q.y - alvo.y);
      if (d <= menor) {
        menor = d;
        melhor = { i, t: r.t };
      }
    }
    return melhor;
  }

  /** Molda o segmento `i` de uma vez: o ponto em `t` passa a ser `coord` (mesma operação do arraste do traçado). */
  public moldarSegmentoPara(i: number, t: number, coord: LatLonPar): boolean {
    return this.aplicarGeometria(moldarSegmento(this.geometriaAtual(), i, t, coord), i, 'Segmento inexistente.');
  }

  private aoMouseDownMapa = (e: MouseEvent): void => {
    const f = this.feicaoAtual;
    if (!f || e.button !== 0 || e.defaultPrevented || this.arrastando > 0 || this.molde) return;
    if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    const g = f.geometria.tipo;
    if (g !== 'LineString' && g !== 'Polygon') return;
    const map = this.dep.map;
    const alvo = e.target instanceof Element ? e.target : null;
    // só o desenho no mapa pode ser agarrado: o próprio contêiner (camadas de interação por cima do mapa) ou algo dentro de um painel
    // do Leaflet; alças, controles e o HUD (filhos do contêiner) seguem o caminho deles
    if (!alvo || (alvo !== map.getContainer() && !alvo.closest('.leaflet-pane')) || alvo.closest('.leaflet-marker-icon, .leaflet-control')) return;
    const pt = map.mouseEventToContainerPoint(e);
    const ll = map.containerPointToLatLng(pt);
    const hit = this.segmentoMaisProximo([ll.lat, ll.lng]);
    if (!hit) return;
    e.stopPropagation(); // o mapa não começa a arrastar: o gesto agora é do traçado
    e.preventDefault();
    this.molde = { i: hit.i, t: Math.min(T_MOLDE_MAX, Math.max(T_MOLDE_MIN, hit.t)), x: pt.x, y: pt.y, moveu: false, antes: f };
    this.arrastando++;
    this.moldeArrastoDoMapa = map.dragging.enabled();
    if (this.moldeArrastoDoMapa) map.dragging.disable();
    window.addEventListener('mousemove', this.aoMoverMolde);
    window.addEventListener('mouseup', this.aoSoltarMolde);
  };

  private aoMoverMolde = (e: MouseEvent): void => {
    const m = this.molde;
    const f = this.feicaoAtual;
    if (!m || !f) return;
    const pt = this.dep.map.mouseEventToContainerPoint(e);
    if (!m.moveu && Math.hypot(pt.x - m.x, pt.y - m.y) < LIMIAR_MOLDE_PX) return;
    m.moveu = true;
    const ll = this.dep.map.containerPointToLatLng(pt);
    // sempre a partir da geometria de quando agarrou: o resultado só depende de onde o cursor está agora
    const nova = moldarSegmento(m.antes.geometria, m.i, m.t, [ll.lat, ll.lng]);
    if (!nova) return;
    this.feicaoAtual = { ...f, geometria: nova };
    this.sincronizarAlcasBezier();
    this.dep.previsualizar(this.feicaoAtual);
    this.atualizarHud(nova);
  };

  private aoSoltarMolde = (): void => this.finalizarMolde(true);

  /** Fim da moldagem: grava (se o cursor andou) ou só encerra o gesto. */
  private finalizarMolde(confirmar: boolean): void {
    const m = this.molde;
    if (!m) return;
    this.molde = null;
    window.removeEventListener('mousemove', this.aoMoverMolde);
    window.removeEventListener('mouseup', this.aoSoltarMolde);
    this.arrastando = Math.max(0, this.arrastando - 1);
    if (this.moldeArrastoDoMapa) this.dep.map.dragging.enable();
    const f = this.feicaoAtual;
    if (!confirmar || !f || !m.moveu) return;
    this.pts = this.pontosDoEditor(f.geometria).map((p) => [p[0], p[1]] as LatLonPar);
    this.retangulo = false;
    this.selecionado = m.i;
    this.reconstruir();
    this.confirmar(f);
  }

  // ---- histórico ----

  /** Desfaz o último gesto. Devolve se havia algo a desfazer. */
  public desfazer(): boolean {
    const anterior = this.historico.pop();
    if (!anterior || !this.base) {
      this.avisar('Nada a desfazer.');
      return false;
    }
    this.refeitos.push(this.base);
    this.aplicarEstado(anterior);
    return true;
  }

  /** Refaz o último gesto desfeito. */
  public refazer(): boolean {
    const proximo = this.refeitos.pop();
    if (!proximo || !this.base) {
      this.avisar('Nada a refazer.');
      return false;
    }
    this.historico.push(this.base);
    this.aplicarEstado(proximo);
    return true;
  }

  private aplicarEstado(alvo: Feicao): void {
    if (!this.feicaoAtual) return;
    const nova = { ...this.feicaoAtual, geometria: alvo.geometria };
    this.feicaoAtual = nova;
    this.base = nova;
    this.pts = this.pontosDoEditor(nova.geometria).map((p) => [p[0], p[1]] as LatLonPar);
    this.retangulo = this.detectarRetangulo();
    this.reconstruir();
    this.dep.previsualizar(nova);
    this.gravar(nova);
    this.atualizarBotoes();
  }

  private aoTecla = (e: KeyboardEvent): void => {
    if (!this.feicaoAtual || e.defaultPrevented || focoEmCampoDeTexto(e)) return;
    const mod = e.ctrlKey || e.metaKey;
    const tecla = e.key.toLowerCase();
    if (mod && !e.altKey && tecla === 'z') {
      if (e.shiftKey) this.refazer();
      else this.desfazer();
    } else if (mod && !e.altKey && tecla === 'y') {
      this.refazer();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.selecionado === null) return; // sem nó selecionado, a tecla segue o rumo normal
      this.excluir(this.selecionado);
    } else if (e.key === 'Escape') {
      if (this.selecionado !== null) {
        this.selecionarNo(null);
      } else {
        this.cancelar();
      }
    } else if (e.key === 'Enter') {
      if (focoEmControleAcionavel(e)) return; // com o foco num botão do HUD, o Enter é do botão
      this.parar();
    } else {
      return;
    }
    e.preventDefault();
  };

  // ---- snap visual ----

  private mostrarSnap(coord: LatLonPar, tipo: TipoSnap = 'vertice'): void {
    if (!this.grupo) return;
    if (!this.marcadorSnap) {
      this.ultimoTipoSnap = tipo;
      this.marcadorSnap = L.marker(coord, {
        icon: L.divIcon({
          className: 'custom-leaflet-marker cm-snap',
          iconSize: [18, 18],
          html: htmlMarcadorSnap(tipo)
        }),
        interactive: false,
        pane: PANE_EDICAO,
        keyboard: false
      }).addTo(this.grupo);
    } else {
      this.marcadorSnap.setLatLng(coord);
      if (this.ultimoTipoSnap !== tipo) {
        this.ultimoTipoSnap = tipo;
        this.marcadorSnap.setIcon(L.divIcon({
          className: 'custom-leaflet-marker cm-snap',
          iconSize: [18, 18],
          html: htmlMarcadorSnap(tipo)
        }));
      }
    }
  }

  private esconderSnap(): void {
    if (this.marcadorSnap) {
      this.grupo?.removeLayer(this.marcadorSnap);
      this.marcadorSnap = null;
    }
    this.ultimoTipoSnap = null;
  }

  // ---- HUD ----

  /** Acopla a barra conforme `dep.hud`: padrão do kit, nenhuma ou a UI do consumidor. */
  private montarHud(): void {
    this.hudAcoplado?.remover();
    this.painel = null;
    this.hud = null;
    const acoplado = acoplarHud(this.dep.hud, this, this.dep.map.getContainer(), () => this.criarHudPadrao(), (el) => { L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el); });
    this.hudAcoplado = acoplado;
    this.hud = acoplado.padrao;
    if (this.hud) this.atualizarSnapNoHud();
    this.atualizarBotoes();
  }

  /** A barra pronta do kit (título, medidas, snap, ações e painel do nó). Quem a acopla é `montarHud`. */
  private criarHudPadrao(): HTMLElement {
    const hud = document.createElement('div');
    hud.id = ID_HUD_EDICAO;
    hud.style.cssText = CSS_POSICAO_HUD + CSS_BARRA_HUD;
    const campo = (nome: string): HTMLElement => {
      const s = document.createElement('span');
      s.dataset.campo = nome;
      return s;
    };
    const botao = (acao: string, rotulo: string, titulo: string, aoClicar: () => void, destaque = false): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.acao = acao;
      b.textContent = rotulo;
      b.title = titulo;
      b.style.cssText = cssBotaoHud(destaque);
      ligarHoverHud(b);
      b.addEventListener('click', aoClicar);
      return b;
    };
    const geom = this.feicaoAtual?.geometria.tipo;
    const titulo = document.createElement('strong');
    titulo.textContent = this.ehCirculo ? 'Círculo' : 'Editando';
    const snap = campo('snap');
    snap.style.cursor = 'pointer';
    snap.style.whiteSpace = 'nowrap';
    snap.title = 'Alternar snap (S). Alt desliga temporariamente.';
    snap.style.opacity = '.85';
    snap.addEventListener('click', () => this.dep.alternarSnap());
    const dica = campo('dica');
    dica.style.opacity = '.7';
    dica.textContent = geom === 'Circle'
      ? 'Ctrl+Z desfaz · Enter conclui'
      : geom === 'Point'
        ? 'Arraste para mover · Ctrl+Z desfaz · Enter conclui'
        : 'Arraste o traçado p/ curvar · clique no nó: alças e painel · ponto do meio: novo nó · botão direito ou Delete: excluir · Shift: alça livre · Ctrl: 45°';
    dica.title = 'Alças pontilhadas ainda são retas. Shift e Ctrl valem durante o arraste de uma alça. Enter, Esc ou Concluir sai; clicar fora não sai.';
    dica.style.fontSize = '10px';
    const aviso = campo('aviso');
    aviso.style.color = '#fbbf24';
    aviso.setAttribute('role', 'status');

    const nosEl = campo('nos');
    const medidaEl = campo('medida');
    for (const e of [nosEl, medidaEl]) e.style.color = 'var(--cad-hud-suave,#888899)';
    hud.append(titulo, nosEl, medidaEl, snap, dica, aviso, separadorHud());
    hud.append(botao('desfazer', 'Desfazer', 'Desfazer o último gesto (Ctrl+Z)', () => this.desfazer()));
    hud.append(botao('refazer', 'Refazer', 'Refazer (Ctrl+Shift+Z ou Ctrl+Y)', () => this.refazer()));
    if (geom === 'LineString' || geom === 'Polygon') {
      hud.append(botao('excluir-no', 'Excluir nó', 'Exclui o nó selecionado (Delete); clique num nó para selecioná-lo', () => this.excluirSelecionado()));
    }
    if (geom === 'LineString' || geom === 'Polygon') {
      hud.append(botao('suavizar-tudo', 'Suavizar', 'Suaviza todos os nós de canto (alças pela direção dos vizinhos)', () => this.suavizarTudo()));
      hud.append(botao('endireitar-tudo', 'Retas', 'Tira as alças de todos os nós (volta a poligonal)', () => this.endireitarTudo()));
    }
    hud.append(separadorHud());
    hud.append(botao('cancelar', 'Cancelar', 'Descartar tudo o que foi alterado nesta edição', () => this.cancelar()));
    hud.append(botao('concluir', 'Concluir', 'Concluir a edição (Enter ou Esc)', () => this.parar(), true));
    if (geom === 'LineString' || geom === 'Polygon') {
      this.painel = new PainelNo({
        moverNo: (c) => this.moverNoSelecionadoPara(c),
        definirAlca: (q, v) => this.definirAlcaDoNoSelecionado(q, v),
        definirTipo: (t) => this.definirTipoDoNoSelecionado(t),
        endireitarSegmento: () => this.endireitarSegmentoSeguinte(),
        curvarSegmento: () => this.curvarSegmentoSeguinte(),
        arco: (r, lado) => this.arcoNoSegmentoSeguinte(r, lado),
        concordar: (r) => this.concordarNoSelecionado(r),
        avisar: (t) => this.avisar(t)
      });
      hud.append(this.painel.el);
    }
    // não deixa o HUD iniciar caixa de seleção nem pan
    L.DomEvent.disableClickPropagation(hud);
    L.DomEvent.disableScrollPropagation(hud);
    this.hud = hud;
    return hud;
  }

  private atualizarPainel(): void {
    this.painel?.atualizar(this.feicaoAtual ? this.geometriaAtual() : null, this.selecionado);
  }

  private atualizarBotoes(): void {
    this.atualizarPainel();
    this.emitirEstado();
    if (!this.hud) return;
    const estado: Record<string, boolean> = {
      desfazer: this.historico.length > 0,
      refazer: this.refeitos.length > 0,
      'excluir-no': this.selecionado !== null
    };
    for (const [acao, ligado] of Object.entries(estado)) {
      const b = this.hud.querySelector<HTMLButtonElement>(`[data-acao="${acao}"]`);
      if (!b) continue;
      b.disabled = !ligado;
      b.style.opacity = ligado ? '1' : '.4';
      b.style.cursor = ligado ? 'pointer' : 'default';
    }
  }

  /** Mensagem curta no HUD (recusas, nada a desfazer), que some sozinha. */
  public avisar(texto: string): void {
    chamarSeguro(this.dep.aoAviso, texto);
    const el = this.hud?.querySelector('[data-campo="aviso"]');
    if (!el) return;
    el.textContent = texto;
    if (this.avisoTimer) clearTimeout(this.avisoTimer);
    this.avisoTimer = setTimeout(() => {
      el.textContent = '';
      this.avisoTimer = null;
    }, AVISO_MS);
  }

  private atualizarHud(geometria?: GeometriaFeicao): void {
    if (!this.feicaoAtual) return;
    if (!this.hud) {
      this.emitirEstado(geometria);
      return;
    }
    if (!geometria) this.atualizarPainel();
    const g = geometria ?? this.geometriaAtual();
    const nos = this.hud.querySelector('[data-campo="nos"]');
    const medida = this.hud.querySelector('[data-campo="medida"]');
    if (nos) nos.textContent = g.tipo === 'Circle' ? 'Centro move · 4 alças da borda = raio' : `${this.pts.length} nós`;
    if (medida) medida.textContent = this.medidasDe(g).medida;
    this.emitirEstado(g);
  }

  /** Para os testes: posição atual dos vértices. */
  public vertices(): LatLonPar[] {
    return this.pts.map((p) => [p[0], p[1]] as LatLonPar);
  }

  /** Para os testes: quantas alças de Bézier estão na tela. */
  public get totalAlcasBezier(): number {
    return this.alcasBezier.length;
  }

  /** Para os testes/API: arrasta uma alça do nó `indice` até `coord` (`independente` = Shift). */
  public arrastarAlcaPara(indice: number, qual: QualAlca, coord: LatLonPar, independente = false): void {
    const a = this.alcasBezier.find((x) => x.i === indice && x.qual === qual);
    if (!a) return;
    a.marker.setLatLng(coord);
    this.aoArrastarAlca(a, !independente);
    this.confirmar(this.feicaoAtual!);
  }

  /** Suaviza todos os nós de canto num gesto só. */
  public suavizarTudo(): boolean {
    const g = this.geometriaAtual();
    return this.aplicarGeometria(suavizarTodosNos(g), this.selecionado, 'Nada a suavizar: todos os nós já têm alças.');
  }

  /** Tira as alças de todos os nós num gesto só. */
  public endireitarTudo(): boolean {
    const g = this.geometriaAtual();
    return this.aplicarGeometria(endireitarTodosNos(g), this.selecionado, 'Nenhum nó tem alças.');
  }

  /** Para os testes/API: mesma operação do duplo clique no nó. */
  public alternarSuavidadeDoNo(indice: number): void {
    this.alternarSuave(indice);
  }

  /** Para os testes: move um vértice como se a alça tivesse sido arrastada até `coord` (`livre` = Shift). */
  public arrastarPara(indice: number, coord: LatLonPar, livre = false): void {
    const alca = this.alcas[indice];
    if (!alca) return;
    alca.setLatLng(coord);
    this.aoArrastar(alca, indice, livre);
    alca.fire('dragend');
  }
}
