import L from 'leaflet';
import type {
  Ponto, Segmento, BancoPonto, Confrontante, CanvasLayerState, CanvasGraphicScale,
  ScaleMode, PontoCAD, ConexaoCAD, PoligonoCAD, DestacarElementoOpcoes
} from '../../gerencigeo-canvas/types';
import { GerenciGeoMapaController } from '../../gerencigeo-canvas/mapa_controller';
import type { CanvasLayerManager } from '../../gerencigeo-canvas/layer_manager';
import { ListenerBag } from '../../core/listener-bag';
import { exportarDxfDoCanvas, importarDxfNoCanvas, importarDxfNoCanvasAsync, type HospedeiroDxf, type OpcoesExportarDxfCad, type OpcoesImportarDxfCad, type ResultadoImportacaoDxfCad } from './cad-dxf';
import type { ResultadoExportacaoDxf } from '../../gerencigeo-canvas/dxf';
import { assinarComandosCad, ehComandoCad } from './cad-comandos-bus';
import { RegraVersoes } from '../../gerencigeo-canvas/feature_versoes';
import { lerModoPopups, liberarPopups, type ModoPopups } from '../../gerencigeo-canvas/popup_gate';
import { LayerRendererFactory } from '../../gerencigeo-canvas/layer_renderer_factory';
import type { ModoRenderizador } from '../../gerencigeo-canvas/renderers/feicoes_despachante';
import { aplicarPerfilAoMapa, lerNivelQualidade, modoRenderizadorEfetivo, perfilDe, type NivelQualidade, type PerfilQualidade } from '../../gerencigeo-canvas/qualidade';
import type { EstatisticasFeicoes, IRenderizadorFeicoes } from '../../gerencigeo-canvas/renderers/renderizador_feicoes_tipos';
import type { UsuarioRemoto } from '../../gerencigeo-canvas/feature_cursores';
import { renderizarPainelCamadas } from './cad-painel-camadas';
import { processarCliqueLivreCanvas, processarAcaoPopup, ContextoEventosCanvas } from './cad-eventos-canvas';
import { criarControladorTamanho, ControladorTamanhoCanvas } from './cad-tamanho-observer';
import { GerenciadorBroadcastConfig } from './cad-broadcast';
import { GerenciadorToolbarPainel } from './cad-toolbar-painel';
import { GerenciadorColecoesDados, listaSegura } from './cad-colecoes-dados';
import { obterTemplateCanvasCAD } from './cad-template';
import { sincronizarAtributoCAD } from './cad-atributos-sync';
import { inicializarCAD } from './cad-inicializador';
import { nomearBotoesDaBarra, marcarSnap, conectarAnuncios } from './cad-acessibilidade';
import type { EventoMapaCad, LatLngEvento, OpcoesLinhaPadrao } from './tipos';
import type { PontoPixel } from './cad-evento-coordenadas';
import { liberarContainerLeaflet } from './cad-leaflet-adaptador';
import { lerPontosSelecionados, gravarPontosSelecionados } from './cad-selecao-pontos';
import { GerenciadorFeicoes, OpcoesCamadaFeicoes, OpcoesLote, LoteFeicoes, ResultadoLote, ResultadoFeicoes, ResultadoEdicao, ResultadoFerramenta } from './cad-feicoes';
import type { HudsCad, VisuaisCad } from './cad-feicoes-tipos';
import { BarraFerramentas, interpretarFerramentas, barraPedeEdicao, posicaoDoEditar, type RotulosFerramentas } from './cad-ferramentas-barra';
import type { EstiloFeicao, Feicao } from '../../gerencigeo-canvas/feature_types';
import type { ModoOffsetCalculo } from '../../gerencigeo-canvas/feature_algoritmos';
import type { CampoEntrada, IdCampoEntrada } from '../../gerencigeo-canvas/feature_entrada_valores';
import type { TipoSnap, TiposSnapAtivos } from '../../gerencigeo-canvas/feature_snap';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento, ehAtributoDegrade } from '../../core/degrade';
import { EstilosExternosShadow, type EstilosExternos } from './cad-estilos-externos';
import { ehAtributoLinhaPadrao, lerLinhaPadrao, mesclarLinhaPadrao, opcaoDoAtributo } from './cad-linha-padrao';
import type { PatchCotas } from './cad-cotas';
import type { Cota, EstiloCota } from '../../gerencigeo-canvas/cotas';
import { executarComando, type ResultadoComando } from './cad-comando';
import type { LadoFeicao } from './cad-feicoes-operacoes';
import type { HachuraFeicao } from '../../gerencigeo-canvas/motor/hachura';
import type { DefinicaoMatriz } from '../../gerencigeo-canvas/feature_matriz';
import { LinhaComando } from './cad-linha-comando';
import { aplicarVista } from './cad-vista';
import { UIBus } from '../../core/ui-bus';
import { corCad } from '../../gerencigeo-canvas/cores_cad';
import { lerFusoUtm } from './cad-hud-coordenadas';
import { ControladorHudCoordenadasDom } from './cad-hud-coordenadas-dom';
import { GerenciadorCalibracaoCad } from './cad-calibracao';
import { ehConvencaoAngulo, ehDatumGeodesico, ehFormatoCoordenadaHud, type CalibracaoEspacial } from '../../gerencigeo-canvas/espaco/calibracao';

/**
 * Viewport georreferenciada CAD/GIS com suporte a feições, snap, camadas e medição.
 *
 * @csspart base - Contêiner raiz interno do canvas CAD.
 * @csspart viewport - Área onde o mapa e os renderizadores canvas/Leaflet são montados.
 * @csspart camadas - Painel flutuante retrátil de gerenciamento de camadas.
 * @csspart barra-rapida - Barra de botões do mapa (camadas, enquadrar, snap, limpar).
 * @csspart botao-camadas - Botão do painel de camadas.
 * @csspart botao-enquadrar - Botão de enquadrar.
 * @csspart botao-snap - Botão do snap.
 * @csspart botao-limpar-selecao - Botão de limpar a seleção.
 * @csspart barra-desenho - Barra de ferramentas do atributo `ferramentas`.
 * @csspart botao-ferramenta - Cada botão da barra de desenho; também `botao-ferramenta-<nome>` (ex.: `botao-ferramenta-linha`).
 * @csspart botao-editar - Botão "Editar" da barra de desenho.
 * @csspart hud-coordenadas - Faixa de coordenadas.
 * @csspart hud-fuso - Fuso UTM na faixa de coordenadas.
 * @csspart hud-utm - Coordenada UTM.
 * @csspart hud-geo - Latitude e longitude.
 * @csspart hud-zoom - Nível de zoom.
 * @csspart aviso - Aviso visível de recusa.
 *
 * @attr {boolean} sem-escala - Esconde a barra de escala do mapa.
 * @attr {boolean} sem-creditos - Esconde os créditos do mapa. Os provedores (Google, OSM) exigem atribuição: se esconder, exiba-a em outro lugar.
 * @attr {string} centro - Vista inicial `"lat,lon"`; mudar depois move o mapa. Valor inválido mantém a vista atual.
 * @attr {number} zoom - Zoom inicial (0 a 28); mesmas regras de `centro`.
 *
 * @cssprop --ui-cad-hud-coordenadas-base - Distância do HUD de coordenadas à base (padrão `8px`).
 * @cssprop --ui-cad-hud-coordenadas-esquerda - Distância à esquerda (padrão `auto`).
 * @cssprop --ui-cad-hud-coordenadas-direita - Distância à direita (padrão `12px`; use `auto` ao ancorar à esquerda).
 * @cssprop --ui-cad-hud-coordenadas-topo - Distância ao topo (padrão `auto`).
 */
export class UICanvasCAD extends SafeHTMLElement {
  private linhaComando = new LinhaComando((texto) => this.digitarComando(texto));
  static get observedAttributes() {
    return ['sat-opacity', 'scale-mode', 'crosshair', 'modo-sequencial', 'chave-grupo', 'zona-projecao', 'fuso', 'datum', 'convencao-angulo', 'formato-hud', 'tolerancia-snap', 'tolerancia-hit', 'grade-utm-passo', 'modo-offset', 'altitude-offset', 'canal-configuracao', 'ferramentas', 'sem-atalho-snap', 'aceitar-origem', 'sem-camadas-padrao', 'sem-painel-camadas', 'sem-barra-rapida', 'popups', 'renderizador', 'qualidade', 'sem-rotulos', 'sem-avisos', 'sem-hud-coordenadas', 'sem-popup-sigef', 'linha-comando', 'sem-escala', 'sem-creditos', 'centro', 'zoom',
      // linha padrão (`cad-linha-padrao.ts`); literais para o manifesto e os tipos React/Vue enxergarem
      'linha-cor', 'linha-espessura', 'linha-tipo', 'linha-escala', 'linha-tracejado', 'linha-deslocamento', 'linha-opacidade', 'linha-terminacao', 'linha-juncao',
      ...ATRIBUTOS_DEGRADE];
  }

  private shadow: ShadowRoot;
  private mapContainer: HTMLDivElement | null = null;
  private layersPanel: HTMLDivElement | null = null;
  private controller: GerenciGeoMapaController;
  private controladorTamanho: ControladorTamanhoCanvas;
  private toolbarPainel: GerenciadorToolbarPainel;
  private broadcastConfig: GerenciadorBroadcastConfig;
  private colecoesDados: GerenciadorColecoesDados;
  private feicoes: GerenciadorFeicoes;
  private barraFerramentas: BarraFerramentas;
  private hoverListeners = new ListenerBag();
  private desligarComandos: (() => void) | null = null;
  private desligarTema: (() => void) | null = null;
  private corSelecaoAtual = '';
  private desligarAnuncios: (() => void) | null = null;
  private layerItemListeners = new ListenerBag();
  private initTimeout?: number;
  private estilosExternos: EstilosExternosShadow;
  private lastPopupActionEmit?: { acaoId: string; elementoId: string | number; time: number };
  private lastCanvasClickTime: number = 0;
  /** Mouse sobre o componente: junto com o foco dentro dele, decide se S e Enter valem quando há vários canvases na página. */
  private ponteiroSobre = false;
  private _chaveGrupo?: string;
  /** Fuso declarado (`zona-projecao`/`fuso`/propriedade); `undefined` = o HUD usa o fuso natural do cursor. */
  private _zonaProjecao?: number;
  private _modoOffset: ModoOffsetCalculo = 'elipsoide';
  private _altitudeOffset = 0;
  private _referenciasAltitudeOffset: ReadonlyArray<readonly [number, number, number]> | null = null;
  private calibracao: GerenciadorCalibracaoCad;
  private hudDom: ControladorHudCoordenadasDom;

  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: 'open' });
    this.controller = new GerenciGeoMapaController();
    this.controladorTamanho = criarControladorTamanho(this, this.controller);
    this.shadow.innerHTML = obterTemplateCanvasCAD();
    this.estilosExternos = new EstilosExternosShadow(this.shadow);

    this.mapContainer = this.shadow.getElementById('cad-map-container') as HTMLDivElement;
    this.layersPanel = this.shadow.getElementById('qgis-layer-panel') as HTMLDivElement;

    this.calibracao = new GerenciadorCalibracaoCad((cal) => this.aoMudarCalibracao(cal));
    this.hudDom = new ControladorHudCoordenadasDom({
      shadow: this.shadow,
      obterMapa: () => this.controller.getMap(),
      obterContainer: () => this.mapContainer,
      obterCalibracao: () => this.calibracao.obter(),
      hudOculto: () => this.hasAttribute('sem-hud-coordenadas')
    });

    this.toolbarPainel = new GerenciadorToolbarPainel({
      shadow: this.shadow,
      mapContainer: this.mapContainer,
      layersPanel: this.layersPanel,
      onToggleCamadas: () => this.toggleLayersPanel(),
      onCloseCamadas: () => this.closeLayersPanel(),
      onZoomExtents: () => this.zoomExtents(),
      onLimparSelecao: () => this.limparSelecao(),
      onToggleSnap: () => this.feicoes.alternarSnap(),
      onTratarCliqueCanvas: (e) => this.tratarCliqueLivreCanvas(e),
      onDispararAcaoPopup: (acaoId, elemId) => this.dispararAcaoPopup(acaoId, elemId)
    });

    this.broadcastConfig = new GerenciadorBroadcastConfig({
      host: this,
      controller: this.controller,
      mapContainer: this.mapContainer,
      setLayerOpacity: (id, op) => this.setLayerOpacity(id, op)
    });

    this.colecoesDados = new GerenciadorColecoesDados({
      obterController: () => this.controller,
      obterChaveGrupo: () => this.chaveGrupo,
      setLayerVisibility: (id, visivel) => this.setLayerVisibility(id, visivel)
    });

    const regraVersoes = new RegraVersoes();
    // Object.assign (e não `obj.x = ...`): o analisador do manifesto confundiria a atribuição com propriedades do elemento
    const contextoRender = this.controller.context;
    const contextoInteracao = this.controller.canvasInteracao.ctx;
    Object.assign(contextoInteracao, { aoCaixaSelecao: (estado: unknown) => { this.dispatchEvent(new CustomEvent('cad-caixa-selecao', { detail: estado, bubbles: true, composed: true })); } });
    Object.assign(contextoRender, { regraVersoes, renderizador: () => this.renderizador, qualidade: () => this.perfilQualidade, rotulosVisiveis: () => this.rotulosVisiveis });
    this.feicoes = new GerenciadorFeicoes({
      obterLayerManager: () => this.controller.layerManager,
      obterMapa: () => this.controller.getMap(),
      regra: regraVersoes,
      modoPopups: () => this.popups,
      liberarPopups: (fn) => liberarPopups(this.controller.getMap(), fn),
      aoFerramenta: (f) => { this.barraFerramentas.marcar(f); },
      aoSnapMudar: (ligado) => { marcarSnap(this.shadow, ligado); },
      aoEdicao: (ativa) => { this.barraFerramentas.marcarEdicao(ativa); },
      atalhoValido: () => this.ponteiroSobre || this.matchesFocoInterno() || this.ehUnicoCanvas(),
      opcoesOffset: () => ({ modo: this._modoOffset, fusoUtm: this._zonaProjecao, altitudeM: this._altitudeOffset, referenciasAltitude: this._referenciasAltitudeOffset ?? undefined }),
      toleranciaSnapPx: () => this.calibracao.obter().toleranciaSnapPx,
      toleranciaHitPx: () => this.calibracao.obter().toleranciaHitPx,
      altitudeM: () => this.calibracao.obter().altitudeReferenciaM,
      emitir: (evento, detalhe, cancelavel) => {
        const ev = new CustomEvent(evento, { detail: detalhe, bubbles: true, composed: true, cancelable: !!cancelavel });
        this.dispatchEvent(ev);
        return ev.defaultPrevented;
      }
    });
    Object.assign(contextoRender, {
      onLayerAction: (acao: string, detalhe: { camadaId: string; feicao: Feicao; aditivo?: boolean }) => {
        const evento = this.feicoes.tratarAcaoCamada(acao, detalhe);
        if (evento) this.dispatchEvent(new CustomEvent(evento, { detail: detalhe, bubbles: true, composed: true }));
      }
    });
    this.barraFerramentas = new BarraFerramentas({
      raiz: this.shadow.getElementById('cad-root') as HTMLElement,
      aoEscolher: (f) => { this.feicoes.alternarFerramenta(f); },
      aoEditar: () => { this.feicoes.alternarEdicaoDaSelecao(); }
    });
    this.montarBarra(this.getAttribute('ferramentas'));
    Object.assign(contextoInteracao, {
      aoMenuContexto: (e: MouseEvent) => this.feicoes.menuContexto(e),
      ferramentaAtiva: () => this.feicoes.ferramentaAtiva !== null,
      edicaoAtiva: () => this.feicoes.editando,
      aoLimparSelecao: () => this.feicoes.aoPedirLimpeza(),
      selecionarFeicoesNaCaixa: (caixa: { x1: number; y1: number; x2: number; y2: number }, modo: 'window' | 'crossing', operacao: any) =>
        this.feicoes.selecionarNaCaixa(caixa, modo, operacao)
    });
    nomearBotoesDaBarra(this.shadow);
    marcarSnap(this.shadow, true);
  }

  connectedCallback() {
    const rawFuso = this.getAttribute('zona-projecao') || this.getAttribute('fuso');
    if (rawFuso && rawFuso.trim().toLowerCase() !== 'auto') {
      const parsed = lerFusoUtm(rawFuso);
      if (parsed !== null) {
        this._zonaProjecao = parsed;
        this.controller.zonaProjecao = parsed;
        this.controller.context.zonaProjecao = parsed;
        this.controller.context.fusoUtm = parsed;
        this.calibracao.definir({ fusoUtm: parsed });
      }
    }
    const datumAttr = this.getAttribute('datum');
    if (ehDatumGeodesico(datumAttr)) this.calibracao.definir({ datum: datumAttr });
    const convAttr = this.getAttribute('convencao-angulo');
    if (ehConvencaoAngulo(convAttr)) this.calibracao.definir({ convencaoAngulo: convAttr });
    const fmtHudAttr = this.getAttribute('formato-hud');
    if (ehFormatoCoordenadaHud(fmtHudAttr)) this.calibracao.definir({ formatoHud: fmtHudAttr });
    const tolSnap = Number(this.getAttribute('tolerancia-snap'));
    if (this.hasAttribute('tolerancia-snap') && Number.isFinite(tolSnap)) this.calibracao.definir({ toleranciaSnapPx: tolSnap });
    const tolHit = Number(this.getAttribute('tolerancia-hit'));
    if (this.hasAttribute('tolerancia-hit') && Number.isFinite(tolHit)) this.calibracao.definir({ toleranciaHitPx: tolHit });
    const passoGrade = this.getAttribute('grade-utm-passo');
    if (passoGrade && passoGrade.trim().toLowerCase() !== 'auto' && Number.isFinite(Number(passoGrade))) {
      this.calibracao.definir({ gradeUtmPassoM: Number(passoGrade) });
    }
    const modoAttr = this.getAttribute('modo-offset');
    if (modoAttr === 'elipsoide' || modoAttr === 'plano') this._modoOffset = modoAttr;
    const altAttr = parseFloat(this.getAttribute('altitude-offset') ?? '');
    if (Number.isFinite(altAttr)) {
      this._altitudeOffset = altAttr;
      this.calibracao.definir({ altitudeReferenciaM: altAttr });
    }
    this.controller.core.definirModoPopups(this.popups);
    this.aplicarPopupSigef();
    this.controladorTamanho.observe();
    this.feicoes.conectarTeclado();
    this.hoverListeners.cleanup();
    if (this.mapContainer) {
      this.hoverListeners.add(this.mapContainer, 'mousemove', (e: MouseEvent) => {
        this.feicoes.aoMoverMouse(e);
        this.hudDom.aoMoverMouse(e);
      });
      // cursor saiu do mapa: o HUD não fica mostrando a última posição como se fosse a atual
      this.hoverListeners.add(this.mapContainer, 'mouseleave', () => {
        this.hudDom.aoSairMouse();
      });
      this.hoverListeners.add(this.mapContainer, 'dblclick', (e: MouseEvent) => this.feicoes.aoDuploClique(e));
    }
    this.hoverListeners.add(this, 'mouseenter', () => { this.ponteiroSobre = true; });
    this.hoverListeners.add(this, 'mouseleave', () => { this.ponteiroSobre = false; });
    this.montarBarra(this.getAttribute('ferramentas'));
    this.broadcastConfig.conectar();
    this.desligarComandos?.();
    this.desligarComandos = assinarComandosCad(this, (comando, args) => this.executarComando(comando, args));
    this.desligarAnuncios?.();
    this.desligarAnuncios = conectarAnuncios(this, this.shadow);
    this.desligarTema?.();
    this.desligarTema = UIBus.on('tema:alterado', () => this.aoMudarTema());
    this.estilosExternos.aplicar();
    aplicarDegradeNoElemento(this, this.layersPanel);
    this.initTimeout = window.setTimeout(() => { this.initTimeout = undefined; this.inicializarAgora(); }, 0);
  }

  private aoMudarCalibracao(cal: CalibracaoEspacial): void {
    this._zonaProjecao = cal.fusoUtm === 'auto' ? undefined : cal.fusoUtm;
    this._altitudeOffset = cal.altitudeReferenciaM;
    this.controller.context.fusoUtm = cal.fusoUtm;
    this.controller.context.gradeUtmPassoM = cal.gradeUtmPassoM;
    this.controller.context.datum = cal.datum;
    this.controller.context.altitudeReferenciaM = cal.altitudeReferenciaM;
    if (cal.fusoUtm === 'auto') {
      this.controller.context.zonaProjecao = undefined;
    } else {
      this.controller.zonaProjecao = cal.fusoUtm;
      this.controller.context.zonaProjecao = cal.fusoUtm;
    }
    this.controller.layerManager.updateContext({
      fusoUtm: cal.fusoUtm,
      gradeUtmPassoM: cal.gradeUtmPassoM,
      datum: cal.datum,
      altitudeReferenciaM: cal.altitudeReferenciaM,
      zonaProjecao: cal.fusoUtm === 'auto' ? undefined : cal.fusoUtm
    });
    this.hudDom.atualizarAgora();
    this.feicoes.notificarCalibracaoOffset();
    this.feicoes.cotas.redesenhar();
    this.dispatchEvent(new CustomEvent('cad-calibracao-alterada', { detail: { calibracao: cal }, bubbles: true, composed: true }));
  }

  /** Aplica calibração espacial parcial e propaga imediatamente para HUD, offset, cotas, grade, linha de comando e DXF. */
  public definirCalibracaoEspacial(parcial: Partial<CalibracaoEspacial>): CalibracaoEspacial {
    this.calibracao.definir(parcial);
    return this.calibracao.obter();
  }

  /** Retorna a calibração espacial vigente. */
  public obterCalibracaoEspacial(): CalibracaoEspacial {
    return this.calibracao.obter();
  }

  /** Volta toda a calibração espacial aos padrões (`SIRGAS2000`, fuso `'auto'`, altitude `0`, etc.). */
  public resetarCalibracaoEspacial(): CalibracaoEspacial {
    this.calibracao.resetar();
    return this.calibracao.obter();
  }

  /** Fuso UTM efetivo: inteiro `1..60` quando fixado, ou `'auto'` para o fuso natural de cada ponto. */
  public get fusoUtmEfetivo(): number | 'auto' { return this.calibracao.obter().fusoUtm; }
  public set fusoUtmEfetivo(val: number | 'auto') {
    this.calibracao.definir({ fusoUtm: val });
    if (val === 'auto') {
      if (this.hasAttribute('zona-projecao')) this.removeAttribute('zona-projecao');
      if (this.hasAttribute('fuso')) this.removeAttribute('fuso');
    } else if (lerFusoUtm(val) !== null) {
      const strVal = String(lerFusoUtm(val)!);
      if (this.getAttribute('zona-projecao') !== strVal) this.setAttribute('zona-projecao', strVal);
    }
  }

  private montarBarra(valor: string | null): void {
    this.barraFerramentas?.definirRotulos(this._rotulosFerramentas);
    this.barraFerramentas?.montar(interpretarFerramentas(valor), barraPedeEdicao(valor), posicaoDoEditar(valor));
  }

  private _rotulosFerramentas: RotulosFerramentas = {};

  /** Texto e ícone (SVG) de cada botão da barra de desenho, por nome de ferramenta (e `editar`). */
  get rotulosFerramentas(): RotulosFerramentas { return this._rotulosFerramentas; }
  set rotulosFerramentas(v: RotulosFerramentas) {
    this._rotulosFerramentas = v && typeof v === 'object' ? v : {};
    this.montarBarra(this.getAttribute('ferramentas'));
    this.barraFerramentas?.marcar(this.feicoes?.ferramentaAtiva ?? null);
    this.barraFerramentas?.marcarEdicao(!!this.feicoes?.editando);
  }

  /** Único canvas da página: os atalhos valem em qualquer lugar (comportamento de sempre). Com vários, só no que está sob o mouse ou com foco. */
  private ehUnicoCanvas(): boolean {
    const raiz = this.getRootNode() as Document | ShadowRoot;
    return (raiz.querySelectorAll?.('ui-canvas-cad').length ?? 1) <= 1;
  }

  /** O foco do teclado está dentro do componente (inclusive no shadow DOM)? */
  private matchesFocoInterno(): boolean {
    try {
      return this.matches(':focus-within');
    } catch {
      return false;
    }
  }

  public destroy(): void {
    this.linhaComando.remover();
    if (this.initTimeout) {
      window.clearTimeout(this.initTimeout);
      this.initTimeout = undefined;
    }
    this.controladorTamanho.disconnect();
    this.estilosExternos.limpar();
    this.feicoes.pararEdicao();
    this.feicoes.desativarFerramenta();
    this.feicoes.limparMedicao();
    this.feicoes.desconectarTeclado();
    this.feicoes.destruir();
    this.hoverListeners.cleanup();
    this.hudDom.destruir();
    this.desligarAnuncios?.();
    this.desligarAnuncios = null;
    this.desligarTema?.();
    this.desligarTema = null;
    this.desligarComandos?.();
    this.desligarComandos = null;
    this.broadcastConfig.desconectar();
    this.limparDestaque();
    this.toolbarPainel.limpar();
    this.layerItemListeners.cleanup();
    this.barraFerramentas?.desmontar();
    this.controller.destroy();

    liberarContainerLeaflet(this.mapContainer);
  }

  disconnectedCallback() { this.destroy(); }

  /** Executa um comando do canal `cad:comando` (lista fechada em `COMANDOS_CAD`); o resto é recusado com evento. */
  private executarComando(comando: string, args: unknown[]): void {
    if (!ehComandoCad(comando)) {
      this.dispatchEvent(new CustomEvent('cad-comando-recusado', { detail: { comando, motivo: 'comando-desconhecido' }, bubbles: true, composed: true }));
      return;
    }
    try {
      (this[comando] as (...a: unknown[]) => unknown)(...args);
    } catch (e) {
      this.dispatchEvent(new CustomEvent('cad-comando-recusado', { detail: { comando, motivo: 'erro', detalhe: e instanceof Error ? e.message : String(e) }, bubbles: true, composed: true }));
    }
  }
  /** Canvas e vetores guardam a cor já resolvida: refaz as feições só se a cor de seleção mudou com o tema. */
  private aoMudarTema(): void {
    const cor = corCad(this.controller.getMap(), 'selecao');
    if (cor === this.corSelecaoAtual) return;
    this.corSelecaoAtual = cor;
    this.controller.layerManager.recriarCamadasDoTipo('feicoes');
  }

  public invalidateSizeSafely(): void { this.controladorTamanho.invalidateSizeSafely(); }

  attributeChangedCallback(name: string, oldVal: string, newVal: string) {
    if (ehAtributoDegrade(name)) {
      aplicarDegradeNoElemento(this, this.layersPanel);
      return;
    }
    if (name === 'linha-comando') this.sincronizarLinhaComando();
    if (name === 'sem-atalho-snap') {
      this.feicoes?.definirAtalhoSnap(newVal === null);
      return;
    }
    // lidos na inicialização do mapa (camadas), só por CSS (barra) ou na hora do aviso (`sem-avisos`); o painel aberto fecha ao ser desligado
    if (name === 'sem-popup-sigef') {
      this.aplicarPopupSigef();
      return;
    }
    if (name === 'sem-camadas-padrao' || name === 'sem-barra-rapida' || name === 'sem-avisos' || name === 'sem-escala' || name === 'sem-creditos') return;
    if (name === 'centro' || name === 'zoom') {
      aplicarVista(this.controller?.getMap(), this);
      return;
    }
    if (name === 'sem-painel-camadas') {
      if (newVal !== null) this.toolbarPainel?.closeLayersPanel();
      return;
    }
    if (name === 'popups') {
      this.controller?.core.definirModoPopups(lerModoPopups(newVal));
      return;
    }
    if (name === 'renderizador') {
      // as camadas de feições já desenhadas são refeitas no novo caminho; as demais camadas não são tocadas
      const perfil = this.perfilQualidade;
      if (modoRenderizadorEfetivo(oldVal, perfil) !== modoRenderizadorEfetivo(newVal, perfil)) this.controller?.layerManager.recriarCamadasDoTipo('feicoes');
      return;
    }
    if (name === 'sem-rotulos') {
      // as camadas de feições são refeitas sem (ou com) os rótulos; dados e flags `mostrarRotulo` não mudam
      if ((oldVal === null) === (newVal === null)) return;
      this.controller?.layerManager.recriarCamadasDoTipo('feicoes');
      return;
    }
    if (name === 'qualidade') {
      // opções do mapa na hora; as camadas de feições são refeitas para ler LOD, dpr e tracejado do perfil novo
      if (lerNivelQualidade(oldVal) === lerNivelQualidade(newVal)) return;
      this.aplicarQualidadeAoMapa();
      this.controller?.layerManager.recriarCamadasDoTipo('feicoes');
      return;
    }
    if (ehAtributoLinhaPadrao(name)) {
      this.feicoes?.definirEstiloDesenho(mesclarLinhaPadrao(this.feicoes.obterEstiloDesenho(), opcaoDoAtributo(name, newVal)));
      return;
    }
    if (name === 'aceitar-origem') {
      const ativo = newVal !== null && newVal !== 'false';
      if (this.feicoes) this.feicoes.aceitarOrigem = ativo;
      this.controller.context.aceitarOrigem = ativo;
      this.controller.layerManager.updateContext({ aceitarOrigem: ativo });
      return;
    }
    if (name === 'ferramentas') {
      this.montarBarra(newVal);
      this.barraFerramentas?.marcar(this.feicoes?.ferramentaAtiva ?? null);
      this.barraFerramentas?.marcarEdicao(!!this.feicoes?.editando);
      return;
    }
    sincronizarAtributoCAD(
      {
        host: this,
        controller: this.controller,
        mapContainer: this.mapContainer,
        broadcastConfig: this.broadcastConfig,
        setLayerOpacity: (id, op) => this.setLayerOpacity(id, op),
        setLayerScaleMode: (id, mode) => this.setLayerScaleMode(id, mode),
        atualizarZonaProjecao: (z) => { this._zonaProjecao = z; },
        atualizarCalibracao: (p) => { this.calibracao.definir(p); }
      },
      name,
      oldVal,
      newVal
    );
  }

  /**
   * Cria o mapa agora, sem esperar o agendamento do `connectedCallback`. Idempotente: se o mapa já existe,
   * devolve o mesmo; nunca cria um segundo. Devolve `null` se não houver contêiner (ex.: componente já destruído).
   */
  public inicializarAgora(): L.Map | null {
    if (this.initTimeout !== undefined) {
      window.clearTimeout(this.initTimeout);
      this.initTimeout = undefined;
    }
    const existente = this.controller.getMap();
    if (existente) return existente;
    if (this.hasAttribute('sem-camadas-padrao')) this.controller.layerManager.descartarCamadasPadrao();
    this.initCAD();
    return this.controller.getMap();
  }

  /**
   * CSS do consumidor dentro do shadow root (popups, rótulos...). Aceita texto ou folhas (`document.styleSheets`,
   * copiadas como texto); cada chamada substitui a anterior, `null`/`[]` remove. `destroy()` tira as folhas do
   * shadow root e uma reconexão as recoloca.
   */
  public definirEstilosExternos(css: EstilosExternos): void {
    this.estilosExternos.definir(css);
  }

  private initCAD() {
    inicializarCAD({
      host: this,
      shadow: this.shadow,
      mapContainer: this.mapContainer,
      controller: this.controller,
      toolbarPainel: this.toolbarPainel,
      colecoesDados: this.colecoesDados,
      obterContextoEventos: () => this.obterContextoEventos(),
      renderLayersUI: () => this.renderLayersUI(),
      invalidateSizeSafely: () => this.invalidateSizeSafely(),
      tratarCliqueLivreCanvas: (e, latlng, point) => this.tratarCliqueLivreCanvas(e, latlng, point),
      dispararAcaoPopup: (acao, id, elem) => this.dispararAcaoPopup(acao, id, elem)
    });
    this.aplicarQualidadeAoMapa();
    this.corSelecaoAtual = corCad(this.controller.getMap(), 'selecao');
    this.hudDom.conectarZoom();
    this.sincronizarLinhaComando();
    this.feicoes.cotas.redesenhar();
  }

  private sincronizarLinhaComando(): void {
    if (this.hasAttribute('linha-comando') && this.controller.getMap()) this.linhaComando.montar(this.controller.getMap()!.getContainer());
    else this.linhaComando.remover();
  }

  private obterContextoEventos(): ContextoEventosCanvas {
    return {
      host: this,
      controller: this.controller,
      mapContainer: this.mapContainer,
      modoSequencial: this.modoSequencial,
      mouseMovedSinceDown: this.toolbarPainel.houveMovimentoMouse,
      obterElementoPorId: (id) => this.colecoesDados.obterElementoPorId(id),
      fecharPopup: () => { this.controller.getMap()?.closePopup(); }
    };
  }

  public tratarCliqueLivreCanvas(e: MouseEvent | EventoMapaCad, latLng?: LatLngEvento, pt?: PontoPixel): void {
    const agora = Date.now();
    if (agora - this.lastCanvasClickTime < 50) return;
    this.lastCanvasClickTime = agora;
    if (e === null || typeof e !== 'object') return;
    try {
      processarCliqueLivreCanvas(this.obterContextoEventos(), e, latLng, pt);
    } catch (erro) {
      // coordenada inválida (NaN) ou evento malformado: o clique é descartado, o mapa segue de pé
      this.dispatchEvent(new CustomEvent('cad-comando-recusado', { detail: { comando: 'tratarCliqueLivreCanvas', motivo: 'erro', detalhe: erro instanceof Error ? erro.message : String(erro) }, bubbles: true, composed: true }));
    }
  }

  public dispararAcaoPopup(acaoId: string, elementoId: string | number, elemento?: any): void {
    const now = Date.now();
    if (this.lastPopupActionEmit && this.lastPopupActionEmit.acaoId === acaoId && this.lastPopupActionEmit.elementoId === elementoId && now - this.lastPopupActionEmit.time < 50) return;
    this.lastPopupActionEmit = { acaoId, elementoId, time: now };
    processarAcaoPopup(this.obterContextoEventos(), acaoId, elementoId, elemento);
  }

  public toggleLayersPanel() { if (!this.hasAttribute('sem-painel-camadas')) this.toolbarPainel.toggleLayersPanel(); }
  public closeLayersPanel() { this.toolbarPainel.closeLayersPanel(); }

  private renderLayersUI() {
    const container = this.shadow.getElementById('layers-list-container');
    renderizarPainelCamadas(container, this.controller.layerManager.getLayers(), this.layerItemListeners, {
      setLayerVisibility: (id, visivel) => this.setLayerVisibility(id, visivel),
      setLayerOpacity: (id, opacidade) => this.setLayerOpacity(id, opacidade),
      setLayerBlocked: (id, bloqueada) => this.controller.layerManager.setLayerBlocked(id, bloqueada),
      setLayerScaleMode: (id, mode) => this.setLayerScaleMode(id, mode)
    });
  }

  public get pontos(): Ponto[] { return this.colecoesDados.pontos; }
  public set pontos(val: Ponto[]) { this.colecoesDados.pontos = val; }
  public get segmentos(): Segmento[] { return this.colecoesDados.segmentos; }
  public set segmentos(val: Segmento[]) { this.colecoesDados.segmentos = val; }
  public get bancoPontos(): BancoPonto[] { return this.colecoesDados.bancoPontos; }
  public set bancoPontos(val: BancoPonto[]) { this.colecoesDados.bancoPontos = val; }
  public get pontosHomologados(): BancoPonto[] { return this.bancoPontos; }
  public set pontosHomologados(val: BancoPonto[]) { this.bancoPontos = val; }
  public get confrontantes(): Confrontante[] { return this.colecoesDados.confrontantes; }
  public set confrontantes(val: Confrontante[]) { this.colecoesDados.confrontantes = val; }
  public get vizinhos(): Confrontante[] { return this.confrontantes; }
  public set vizinhos(val: Confrontante[]) { this.confrontantes = val; }

  /**
   * Aceita a coordenada (0, 0) exata nas feições (atributo `aceitar-origem`). Padrão `false`: (0, 0) costuma ser
   * placeholder de erro e a feição com vértice ali é recusada. Vale para as feições enviadas daqui para frente.
   */
  public get aceitarOrigem(): boolean { return this.hasAttribute('aceitar-origem') && this.getAttribute('aceitar-origem') !== 'false'; }
  public set aceitarOrigem(val: boolean) {
    if (val) this.setAttribute('aceitar-origem', '');
    else this.removeAttribute('aceitar-origem');
  }

  /**
   * Atributo `sem-popup-sigef`: o clique com a camada SIGEF ativa não abre o popup do kit; o componente só consulta o
   * Geoportal do INCRA e emite `ui-sigef-parcelas` (`SigefParcelasDetail`: `consultando` → `concluida` | `erro`, com as
   * parcelas já organizadas) para o app montar o próprio popup. Sem o atributo, o popup do kit continua como antes.
   */
  private aplicarPopupSigef(): void {
    const core = this.controller?.core;
    if (!core) return;
    core.sigefPopup = !this.hasAttribute('sem-popup-sigef');
    core.aoParcelasSigef = (detalhe) => {
      this.dispatchEvent(new CustomEvent('ui-sigef-parcelas', { detail: detalhe, bubbles: true, composed: true }));
    };
  }

  /**
   * Quando os popups abrem (atributo `popups`): `sob-demanda` (padrão) só por duplo clique sobre a feição/camada ou por
   * `abrirPopupFeicao()`, sem mover o mapa; `automatico` abre ao clicar e o Leaflet ajusta a vista (comportamento antigo);
   * `desligado` só por `abrirPopupFeicao()`. Valor inválido usa o padrão.
   */
  public get popups(): ModoPopups { return lerModoPopups(this.getAttribute('popups')); }
  public set popups(val: ModoPopups) { this.setAttribute('popups', String(val)); }

  /**
   * Quem desenha as camadas de feições (atributo `renderizador`): `leaflet` (padrão; um objeto Leaflet por feição) ou
   * `canvas` (motor sem DOM + Canvas 2D: um canvas por camada e um de sobreposição para seleção, formas minúsculas
   * como marcas em lote, só um objeto Leaflet por marcador de ícone, texto, cluster e rótulo). Valor inválido usa
   * `leaflet`. Ao mudar, as camadas de feições são recriadas; a API, os eventos e os dados não mudam.
   */
  public get renderizador(): ModoRenderizador { return modoRenderizadorEfetivo(this.getAttribute('renderizador'), this.perfilQualidade); }
  public set renderizador(val: ModoRenderizador) { this.setAttribute('renderizador', String(val)); }

  /**
   * Perfil de desempenho do canvas (atributo `qualidade`): `alta` (padrão, comportamento de sempre), `media` ou `baixa`.
   * `media` e `baixa` trocam fidelidade visual por velocidade: renderizador `canvas` (se `renderizador` não foi dado),
   * marcas e simplificação mais agressivas, zoom em passos maiores; `baixa` ainda usa dpr 1, linhas sem tracejado e
   * sem animação de zoom nem inércia. Valor inválido usa `alta`. Ao mudar, o mapa é ajustado e as camadas de feições
   * são recriadas; a API, os eventos e os dados não mudam.
   */
  public get qualidade(): NivelQualidade { return lerNivelQualidade(this.getAttribute('qualidade')); }
  public set qualidade(val: NivelQualidade) { this.setAttribute('qualidade', String(val)); }

  /**
   * Rótulos das feições visíveis (inverso do atributo booleano `sem-rotulos`). `false` oculta todos os rótulos sem mexer
   * na flag `mostrarRotulo` de cada feição; ao voltar a `true`, reaparecem os que estavam ligados.
   */
  public get rotulosVisiveis(): boolean { return !this.hasAttribute('sem-rotulos'); }
  public set rotulosVisiveis(val: boolean) { this.toggleAttribute('sem-rotulos', !val); }

  /** Perfil completo vigente (valores numéricos do nível em `qualidade`). */
  public get perfilQualidade(): PerfilQualidade { return perfilDe(this.qualidade); }

  private aplicarQualidadeAoMapa(): void {
    aplicarPerfilAoMapa(this.controller?.getMap() as unknown as Parameters<typeof aplicarPerfilAoMapa>[0], this.perfilQualidade);
  }

  /**
   * Contadores do desenho de uma camada de feições (`total`, `materializadas`, `desenhadas`, `marcasLOD`, `clusters`,
   * `canvases`, `renderizador`...), para diagnóstico e benchmark. `null` se a camada não está desenhada.
   */
  public estatisticasFeicoes(camadaId: string): EstatisticasFeicoes | null {
    const instancia = this.controller.layerManager.getLayerInstance(camadaId);
    const renderer = LayerRendererFactory.get('feicoes') as IRenderizadorFeicoes | undefined;
    return instancia && renderer ? renderer.estatisticas(instancia as L.LayerGroup) : null;
  }

  public get modoSequencial(): boolean { return this.hasAttribute('modo-sequencial'); }
  public set modoSequencial(val: boolean) {
    const isTruthy = Boolean(val);
    if (isTruthy) { if (!this.hasAttribute('modo-sequencial')) this.setAttribute('modo-sequencial', ''); }
    else { if (this.hasAttribute('modo-sequencial')) this.removeAttribute('modo-sequencial'); }
    this.controller.modoCliqueSequencialAtivo = isTruthy;
    this.controller.context.modoSequencial = isTruthy;
    if (isTruthy) this.controller.getMap()?.closePopup();
  }

  public get chaveGrupo(): string | undefined { return this.getAttribute('chave-grupo') || this._chaveGrupo; }
  public set chaveGrupo(val: string | undefined) {
    this._chaveGrupo = val;
    if (val) { if (this.getAttribute('chave-grupo') !== val) this.setAttribute('chave-grupo', val); }
    else { if (this.hasAttribute('chave-grupo')) this.removeAttribute('chave-grupo'); }
    this.controller.chaveGrupo = val;
    this.controller.context.chaveGrupo = val;
    this.controller.layerManager.updateContext({ chaveGrupo: val });
  }

  /**
   * Fuso UTM declarado (1 a 60; valores fora disso são ignorados). Sem declaração devolve 22 por compatibilidade, mas o HUD
   * de coordenadas converte cada ponto no seu fuso natural.
   */
  public get zonaProjecao(): number { return this._zonaProjecao ?? 22; }
  public set zonaProjecao(val: number) {
    const parsed = lerFusoUtm(val);
    if (parsed !== null) {
      this._zonaProjecao = parsed;
      const strVal = String(parsed);
      if (this.getAttribute('zona-projecao') !== strVal) this.setAttribute('zona-projecao', strVal);
      if (this.hasAttribute('fuso') && this.getAttribute('fuso') !== strVal) this.setAttribute('fuso', strVal);
      this.controller.zonaProjecao = parsed;
      this.controller.context.zonaProjecao = parsed;
      this.calibracao.definir({ fusoUtm: parsed });
    }
  }

  /**
   * Modo matemático do offset paralelo no mapa:
   * - `'elipsoide'` (padrão): Sistema Geodésico Local (SGL) no elipsoide GRS80 (padrão INCRA/SIGEF).
   * - `'plano'`: projeção plana cartográfica UTM (SIRGAS 2000) no fuso `zonaProjecao` (ou natural).
   */
  public get modoOffset(): ModoOffsetCalculo { return this._modoOffset; }
  public set modoOffset(val: ModoOffsetCalculo) {
    if (val !== 'elipsoide' && val !== 'plano') return;
    this._modoOffset = val;
    if (this.getAttribute('modo-offset') !== val) this.setAttribute('modo-offset', val);
    this.feicoes.notificarCalibracaoOffset();
  }

  /** Altitude elipsoidal média de referência (m) usada no offset `'elipsoide'` (padrão `0`). */
  public get altitudeOffset(): number { return this._altitudeOffset; }
  public set altitudeOffset(val: number) {
    const alt = Number.isFinite(val) ? val : 0;
    this._altitudeOffset = alt;
    const str = String(alt);
    if (alt === 0) {
      if (this.hasAttribute('altitude-offset')) this.removeAttribute('altitude-offset');
    } else if (this.getAttribute('altitude-offset') !== str) {
      this.setAttribute('altitude-offset', str);
    }
    this.calibracao.definir({ altitudeReferenciaM: alt });
  }

  /**
   * Altitude elipsoidal de cada vértice de referência do offset (`[lat, lon, altitudeM]`). Vértices da feição que coincidem
   * com uma referência entram no SGL com a altitude própria (Manual SIGEF 3.3); os demais usam a média das referências.
   * `null` volta ao comportamento de altitude única (`altitudeOffset`).
   */
  public get referenciasAltitudeOffset(): ReadonlyArray<readonly [number, number, number]> | null { return this._referenciasAltitudeOffset; }
  public set referenciasAltitudeOffset(val: ReadonlyArray<readonly [number, number, number]> | null) {
    this._referenciasAltitudeOffset = Array.isArray(val) && val.length > 0 ? val : null;
    this.feicoes.notificarCalibracaoOffset();
  }

  public get canalConfiguracao(): string | null { return this.getAttribute('canal-configuracao'); }
  public set canalConfiguracao(val: string | null) {
    if (val) this.setAttribute('canal-configuracao', val);
    else this.removeAttribute('canal-configuracao');
  }

  public fitBounds(pontos?: Ponto[], padding: [number, number] = [40, 40], incluirVizinhos: boolean = false): void {
    const lista = pontos === undefined || pontos === null ? undefined : listaSegura<Ponto>(pontos);
    this.controller.fitBounds(lista, padding, incluirVizinhos);
  }
  public zoomExtents(): void { this.controller.canvasInteracao.zoomExtents(); }
  /** Seleciona o vértice. A vista só se move (e o popup abre) se `zoomLevel` for informado: é o pedido de "ir até o ponto". */
  public selectPonto(id: string | number, zoomLevel?: number): void { this.controller.selectPonto(id, zoomLevel); }
  public selecionarPonto(id: string | number, zoomLevel?: number): void { this.controller.selectPonto(id, zoomLevel); }
  public get pontosSelecionados(): (string | number)[] {
    return lerPontosSelecionados(this.controller);
  }
  public set pontosSelecionados(ids: (string | number)[]) {
    const safeIds = Array.isArray(ids) ? ids : [];
    gravarPontosSelecionados(this.controller, safeIds);
    this.controller.atualizarDestaqueMarcadores();
  }
  public atualizarDestaqueMarcadores(): void { this.controller.atualizarDestaqueMarcadores(); }
  public selectSegmento(id: string | number | null): void { this.controller.selectSegmento(id); }
  public get segmentoSelecionado(): string | number | null {
    return this.controller.context.selectedSegmentoId || null;
  }
  public set segmentoSelecionado(id: string | number | null) {
    this.controller.selectSegmento(id);
  }
  public limparSelecao(): void { this.controller.canvasInteracao.limparSelecao(); this.feicoes.limparSelecaoFeicoes(); }
  public setLayerVisibility(id: string, visivel: boolean): void { this.controller.layerManager.setLayerVisibility(id, visivel); }
  public setLayerOpacity(id: string, opacidade: number): void { this.controller.layerManager.setLayerOpacity(id, opacidade); }
  public setLayerScaleMode(id: string, mode: ScaleMode): void { this.controller.layerManager.setLayerScaleMode(id, mode); }
  public setGraphicScale(scale: Partial<CanvasGraphicScale>): void { this.controller.setGraphicScale(scale); }
  public exportState(): CanvasLayerState[] { return this.controller.exportState(); }
  public importState(state: CanvasLayerState[]): void { this.controller.importState(state); }
  public invalidateSize(): void { this.invalidateSizeSafely(); }
  public get destaqueAtivo(): boolean { return this.controller.destaqueAtivo; }
  public destacarElemento(id: string | number, opcoes?: DestacarElementoOpcoes): void {
    this.inicializarAgora();
    this.controller.destacarElemento(id, opcoes);
  }
  public limparDestaque(): void { this.controller.limparDestaque(); }

  public plotarPontos(p?: PontoCAD[] | null, c: string = 'vertices', cl?: (p: PontoCAD) => void): void { this.colecoesDados.plotarPontos(p, c, cl); }
  public plotarConexoes(conexoes?: ConexaoCAD[] | null, camadaId: string = 'linhas'): void { this.colecoesDados.plotarConexoes(conexoes, camadaId); }
  public plotarPolilinhaSequencial(p?: PontoCAD[] | null, f: boolean = true, c: string = 'polilinha', cg?: string): void { this.colecoesDados.plotarPolilinhaSequencial(p, f, c, cg); }
  public plotarPoligonos(poligonos?: PoligonoCAD[] | null, camadaId: string = 'poligonos'): void { this.colecoesDados.plotarPoligonos(poligonos, camadaId); }
  public limparCamadas(idsCamadas?: string[]): void { this.colecoesDados.limparCamadas(idsCamadas); }
  public obterMarcadores(camadaId?: string): L.Marker[] { return this.colecoesDados.obterMarcadores(camadaId); }
  public plotPontos(p?: Ponto[] | null, cl?: (id: number, viz?: boolean) => void): void { this.colecoesDados.plotPontos(p, cl); }
  public plotSegmentos(s?: Segmento[] | null, p?: Ponto[] | null): void { this.colecoesDados.plotSegmentos(s, p); }
  public plotPolilinhaTemporaria(pontos?: Ponto[] | null): void { this.colecoesDados.plotPolilinhaTemporaria(pontos); }
  public plotPoligonalHomologada(bancoPontos?: BancoPonto[] | null): void { this.colecoesDados.plotPoligonalHomologada(bancoPontos); }
  public plotPontosVizinhos(pontos?: Ponto[] | null): void { this.colecoesDados.plotPontosVizinhos(pontos); }
  public plotPoligonosVizinhos(confrontantes?: Confrontante[] | null): void { this.colecoesDados.plotPoligonosVizinhos(confrontantes); }
  public clearOverlays(manterBanco: boolean = false): void { this.colecoesDados.clearOverlays(manterBanco); }
  public getMarkers(): L.Marker[] { return this.colecoesDados.getMarkers(); }
  public getVizinhosMarkers(): L.Marker[] { return this.colecoesDados.getVizinhosMarkers(); }
  private hospedeiroDxf(): HospedeiroDxf {
    return {
      adicionar: (camadaId, lote, opcoes) => this.feicoes.aplicarLote(camadaId, lote, opcoes),
      ocultar: (camadaId) => this.controller?.layerManager.setLayerVisibility(camadaId, false),
      todas: () => this.feicoes.todasAsFeicoes(),
      selecionadas: () => this.feicoes.obterFeicoesSelecionadas(),
      sistemaPadrao: () => {
        const cal = this.calibracao.obter();
        return { fusoUtm: cal.fusoUtm, datum: cal.datum };
      }
    };
  }
  /**
   * Lê um DXF ASCII e acrescenta as feições em uma camada por camada do desenho (`dxf:<nome>`). `opcoes.sistema` diz como
   * ler o X/Y (`utm`, `geografico` ou `local`). Nunca lança: veja `erro` e `ignoradas` no retorno. DWG não é suportado.
   */
  public importarDxf(conteudo: string | ArrayBuffer | Uint8Array, opcoes: OpcoesImportarDxfCad): ResultadoImportacaoDxfCad {
    return importarDxfNoCanvas(this.hospedeiroDxf(), conteudo, opcoes);
  }
  /** `importarDxf` sem travar a tela em desenhos grandes. */
  public importarDxfAsync(conteudo: string | ArrayBuffer | Uint8Array, opcoes: OpcoesImportarDxfCad): Promise<ResultadoImportacaoDxfCad> {
    return importarDxfNoCanvasAsync(this.hospedeiroDxf(), conteudo, opcoes);
  }
  /** Gera um DXF R12 com as feições visíveis (todas, `camadas` ou `somenteSelecao`). Padrão: UTM no fuso do desenho. */
  public exportarDxf(opcoes?: OpcoesExportarDxfCad): ResultadoExportacaoDxf {
    return exportarDxfDoCanvas(this.hospedeiroDxf(), opcoes);
  }
  /** Cria (se preciso) a camada de feições e a preenche. Nenhuma camada de feições existe até esta chamada. */
  public definirFeicoes(camadaId: string, feicoes: unknown[], opcoes?: OpcoesCamadaFeicoes): ResultadoFeicoes {
    return this.feicoes.definirFeicoes(camadaId, feicoes, opcoes);
  }
  public adicionarFeicao(camadaId: string, feicao: unknown, opcoes?: OpcoesCamadaFeicoes): Feicao | null {
    return this.feicoes.adicionarFeicao(camadaId, feicao, opcoes);
  }
  /**
   * Mescla `parcial` na feição (estilo e propriedades também). Com `opcoes.substituirPropriedades`, as `propriedades`
   * informadas trocam as atuais por inteiro, para refletir atributos apagados no consumidor.
   */
  public atualizarFeicao(camadaId: string, id: string, parcial: Record<string, any>, opcoes?: { substituirPropriedades?: boolean }): Feicao | null {
    return this.feicoes.atualizarFeicao(camadaId, id, parcial, opcoes);
  }
  /**
   * Várias mudanças numa só regravação da camada: remove, atualiza e adiciona (nessa ordem). Adicionar um id existente
   * substitui a feição mantendo a posição. Devolve contagens e os ids recusados.
   */
  public aplicarLote(camadaId: string, lote: LoteFeicoes, opcoes?: OpcoesLote): ResultadoLote {
    return this.feicoes.aplicarLote(camadaId, lote, opcoes);
  }
  public removerFeicao(camadaId: string, id: string): boolean { return this.feicoes.removerFeicao(camadaId, id); }
  public obterFeicoes(camadaId: string): Feicao[] { return this.feicoes.obterFeicoes(camadaId); }
  public selecionarFeicoes(refs: Array<{ camadaId: string; id: string }>, aditivo = false): void { this.feicoes.selecionarFeicoes(refs, aditivo); }
  public selecionarFeicao(camadaId: string, id: string): void { this.feicoes.selecionarFeicoes([{ camadaId, id }]); }
  public alternarSelecaoFeicao(camadaId: string, id: string): void { this.feicoes.alternarSelecaoFeicao({ camadaId, id }); }
  public limparSelecaoFeicoes(): void { this.feicoes.limparSelecaoFeicoes(); }
  public obterFeicoesSelecionadas(): Feicao[] { return this.feicoes.obterFeicoesSelecionadas(); }
  /** Edita os vértices da feição (ponto, linha ou polígono de um anel). Recusas também saem em `cad-edicao-recusada`. */
  public editarVertices(camadaId: string, id: string): ResultadoEdicao { return this.feicoes.iniciarEdicao(camadaId, id); }
  public pararEdicaoVertices(): void { this.feicoes.pararEdicao(); }
  public get editandoVertices(): boolean { return this.feicoes.editando; }
  public get snapLigado(): boolean { return this.feicoes.snapLigado; }
  public get tiposSnap(): TiposSnapAtivos { return this.feicoes.tiposSnap; }
  public definirSnap(ligado: boolean): void { this.feicoes.definirSnap(ligado); }
  public alternarSnap(): void { this.feicoes.alternarSnap(); }
  /** Liga/desliga tipos individuais de snap (vertice, intersecao, centro, quadrante, meio, aresta). */
  public definirTiposSnap(tipos: Partial<TiposSnapAtivos>): void { this.feicoes.definirTiposSnap(tipos); }
  /** Liga/desliga um único tipo de snap. */
  public definirTipoSnap(tipo: TipoSnap, ativo: boolean): void { this.feicoes.definirTipoSnap(tipo, ativo); }
  // ---- ferramentas de desenho (nenhuma camada de desenho existe até o consumidor escolher uma) ----
  /** Camada que recebe o que for desenhado; criada na primeira feição se ainda não existir. */
  public definirCamadaDesenho(camadaId: string | null): void { this.feicoes.definirCamadaDesenho(camadaId); }
  public get camadaDesenho(): string | null { return this.feicoes.camadaDeDesenho; }
  public definirEstiloDesenho(estilo: EstiloFeicao): void { this.feicoes.definirEstiloDesenho(estilo); }
  public obterEstiloDesenho(): EstiloFeicao { return this.feicoes.obterEstiloDesenho(); }
  /**
   * Linha padrão das feições desenhadas daqui para frente (cor, espessura, tipo de linha CAD, escala, tracejado,
   * deslocamento, opacidade, terminação e junção). Mescla no estilo de desenho; `null` numa opção a remove e valor
   * inválido é ignorado (a opção volta ao padrão). Os atributos `linha-*` fazem o mesmo.
   */
  public definirLinhaPadrao(opcoes: { [K in keyof OpcoesLinhaPadrao]?: OpcoesLinhaPadrao[K] | null }): void {
    this.feicoes.definirEstiloDesenho(mesclarLinhaPadrao(this.feicoes.obterEstiloDesenho(), opcoes));
  }
  public obterLinhaPadrao(): OpcoesLinhaPadrao { return lerLinhaPadrao(this.feicoes.obterEstiloDesenho()); }
  /**
   * Ferramentas: ponto, linha, poligono, retangulo, elipse, poligono-regular, estrela, circulo, texto, caneta,
   * medir-distancia, medir-area, dividir, offset, selecao-laco, conta-gotas, mover. `iniciarEm` ([lat, lon]) registra o primeiro clique.
   * `'mover'` move a seleção pelo mouse (ver `moverFeicoesPorMouse`); sem seleção devolve `{ ok: false, motivo: 'sem-selecao' }`.
   */
  public definirFerramenta(nome: string | null, opcoes?: { fechar?: boolean; iniciarEm?: [number, number] }): ResultadoFerramenta {
    if (nome === null) { this.feicoes.desativarFerramenta(); return { ok: true }; }
    return this.feicoes.ativarFerramenta(nome, opcoes);
  }
  public get ferramentaAtiva(): string | null { return this.feicoes.ferramentaAtiva; }
  public limparMedicao(): void { this.feicoes.limparMedicao(); }
  /** Vértices já colocados na figura em andamento. */
  public get nosDesenho(): number { return this.feicoes.nosDesenho; }
  /** Desfaz o último vértice da figura em andamento; devolve se havia algo a desfazer. */
  public desfazerVerticeDesenho(): boolean { return this.feicoes.desfazerVerticeDesenho(); }
  /**
   * Valores digitáveis da figura em andamento: `comprimento`/`ângulo` (linha, polígono, caneta), `largura`/`altura`
   * (retângulo), `raio` (círculo, polígono regular, estrela), `raioX`/`raioY` (elipse). Vazio antes do primeiro ponto.
   * Ver os eventos `cad-entrada-valores` e `cad-entrada-valores-solicitada` (docs/canvas-cad-eventos.md).
   */
  public camposEntradaDesenho(): CampoEntrada[] { return this.feicoes.camposEntradaDesenho(); }
  /** Trava valores no próximo ponto (ex.: `{ raio: 12.5 }`); `null` solta o campo. Devolve os campos atualizados. */
  public definirValoresDesenho(valores: Partial<Record<IdCampoEntrada, number | null>>): CampoEntrada[] { return this.feicoes.definirValoresDesenho(valores); }
  /** Coloca o ponto dos valores digitados (o que não foi digitado vem do cursor); devolve se algo foi colocado. */
  public confirmarValoresDesenho(): boolean { return this.feicoes.confirmarValoresDesenho(); }
  /** Solta os valores digitados; a figura em andamento continua. */
  public cancelarValoresDesenho(): void { this.feicoes.cancelarValoresDesenho(); }
  // ---- precisão: trava de direção e linha de comando ----
  /** Passo da trava orto/polar em graus (`null` = livre). F8/F10 alternam com uma ferramenta ligada. */
  public get travaAngular(): number | null { return this.feicoes.travaAngular; }
  public definirTravaAngular(passo: number | null): number | null { return this.feicoes.definirTravaAngular(passo); }
  /** Executa um comando digitado (`l`, `@10;5`, `20<45`, `orto`...), com ou sem o atributo `linha-comando`. */
  public digitarComando(texto: string): ResultadoComando {
    const resultado = executarComando(texto, {
      definirFerramenta: (nome) => this.definirFerramenta(nome),
      desenho: () => this.feicoes.desenho,
      travaAtual: () => this.feicoes.travaAngular,
      definirTrava: (passo) => { this.feicoes.definirTravaAngular(passo); },
      definirMedidas: (ferramenta, valores) => this.feicoes.definirMedidas(ferramenta, valores),
      ferramentaAtiva: () => this.ferramentaAtiva,
      opcoes: () => {
        const cal = this.calibracao.obter();
        const c = this.controller.getMap()?.getCenter();
        return {
          convencaoAngulo: cal.convencaoAngulo,
          fusoUtm: cal.fusoUtm,
          datum: cal.datum,
          altitudeM: cal.altitudeReferenciaM,
          centroMapa: c ? [c.lat, c.lng] : null
        };
      }
    });
    this.dispatchEvent(new CustomEvent('cad-comando', { detail: { texto, resultado }, bubbles: true, composed: true }));
    return resultado;
  }

  // ---- cotas (ferramentas `cota`, `cota-linear`, `cota-angular`) ----
  public obterCotas(): Cota[] { return this.feicoes.cotas.obter(); }
  /** Substitui todas as cotas; devolve quantas eram válidas. */
  public definirCotas(cotas: Cota[]): number { return this.feicoes.cotas.definir(cotas); }
  public adicionarCota(cota: Omit<Cota, 'id'> & { id?: string }): Cota | null { return this.feicoes.cotas.adicionar(cota); }
  public removerCota(id: string): boolean { return this.feicoes.cotas.remover(id); }
  /** Desfaz (ou refaz) uma mudança de cota com o `inverso` de `cad-cotas-alteradas`; devolve o patch oposto. */
  public desfazerCotas(patch: PatchCotas): PatchCotas | null { return this.feicoes.cotas.aplicarPatch(patch); }
  public selecionarCota(id: string | null): void { this.feicoes.cotas.selecionar(id); }
  /** Estilo geral das cotas (o DIMSTYLE): distância do objeto, texto, setas, casas decimais... */
  public definirEstiloCota(estilo: Partial<EstiloCota>): EstiloCota { return this.feicoes.cotas.definirEstilo(estilo); }
  public obterEstiloCota(): EstiloCota { return this.feicoes.cotas.obterEstilo(); }

  /** Desliga a tecla S do snap para quem já trata a tecla; o botão e `definirSnap` seguem funcionando. */
  public definirAtalhoSnap(ligado: boolean): void { this.feicoes.definirAtalhoSnap(ligado); }
  public gerarBuffer(camadaId: string, id: string, metros: number, opcoes?: { camadaDestino?: string; id?: string }): Feicao | null { return this.feicoes.gerarBuffer(camadaId, id, metros, opcoes); }
  /** Cria a feição paralela (offset de CAD) a `metros` do `lado` do sentido do traçado; linha, polígono sem furos ou círculo. */
  public offsetFeicao(
    camadaId: string,
    id: string,
    metros: number,
    lado: 'esquerda' | 'direita',
    opcoes?: {
      camadaDestino?: string;
      id?: string;
      apagarOrigem?: boolean;
      modoCalculo?: ModoOffsetCalculo;
      fusoUtm?: number;
      altitudeM?: number;
      referenciasAltitude?: ReadonlyArray<readonly [number, number, number]>;
    }
  ): Feicao | null {
    return this.feicoes.offsetFeicao(camadaId, id, metros, lado, opcoes);
  }
  public duplicarFeicao(camadaId: string, id: string, deslocamento?: { lesteM?: number; norteM?: number }, opcoes?: { id?: string }): Feicao | null { return this.feicoes.duplicarFeicao(camadaId, id, deslocamento, opcoes); }
  public juntarFeicoes(camadaId: string, ids: string[], opcoes?: { toleranciaM?: number; id?: string }): Feicao | null { return this.feicoes.juntarFeicoes(camadaId, ids, opcoes); }
  /** Gira as feições em torno de `centro` (padrão: meio delas); `graus` positivo é anti-horário. */
  public girarFeicoes(refs: Array<{ camadaId: string; id: string }>, graus: number, centro?: [number, number]) { return this.feicoes.transformarFeicoes(refs, { tipo: 'girar', graus, centro }); }
  /** Escala as feições pelo `fator` (> 0) a partir de `centro` (padrão: meio delas). */
  public escalarFeicoes(refs: Array<{ camadaId: string; id: string }>, fator: number, centro?: [number, number]) { return this.feicoes.transformarFeicoes(refs, { tipo: 'escalar', fator, centro }); }
  /** Espelha em relação à reta `a`–`b`; com `copiar`, os originais ficam. */
  public espelharFeicoes(refs: Array<{ camadaId: string; id: string }>, a: [number, number], b: [number, number], opcoes?: { copiar?: boolean }) { return this.feicoes.transformarFeicoes(refs, { tipo: 'espelhar', a, b }, opcoes); }
  /** Apaga o trecho da linha (ou polígono) que passa por `clique`, entre os cruzamentos com as demais feições visíveis. */
  public apararFeicao(camadaId: string, id: string, clique: [number, number]) { return this.feicoes.ajustarTraco('aparar', camadaId, id, clique); }
  /** Prolonga a ponta da linha mais próxima de `clique` até a primeira feição à frente. */
  public estenderFeicao(camadaId: string, id: string, clique: [number, number]) { return this.feicoes.ajustarTraco('estender', camadaId, id, clique); }
  /**
   * Concordância (fillet) com arco de `raio` metros entre os lados clicados: duas linhas, ou dois lados vizinhos da mesma
   * linha/polígono (`a` e `b` iguais). Raio 0 só fecha o canto.
   */
  public concordarFeicoes(a: LadoFeicao, b: LadoFeicao, raio: number) { return this.feicoes.fazerCanto(a, b, { tipo: 'concordar', raio }); }
  /** Chanfro cortando `d1` metros do lado `a` e `d2` (padrão: `d1`) do lado `b`. */
  public chanfrarFeicoes(a: LadoFeicao, b: LadoFeicao, d1: number, d2: number = d1) { return this.feicoes.fazerCanto(a, b, { tipo: 'chanfrar', d1, d2 }); }
  /** Raio (m) usado pela ferramenta de mouse `concordar`. */
  public definirRaioConcordancia(raio: number): boolean { return this.feicoes.definirMedidas('concordar', [raio]); }
  /** Distâncias (m) usadas pela ferramenta de mouse `chanfrar`. */
  public definirDistanciasChanfro(d1: number, d2: number = d1): boolean { return this.feicoes.definirMedidas('chanfrar', [d1, d2]); }
  /** Hachura polígonos e círculos (`{ angulo, espacamentoMetros ou espacamento (px), cor, espessura, cruzada }`); `null` tira. */
  public hachurarFeicoes(refs: Array<{ camadaId: string; id: string }>, hachura: HachuraFeicao | null) { return this.feicoes.hachurarFeicoes(refs, hachura); }
  /** Copia as feições em grade (`retangular`) ou em volta de um centro (`polar`). */
  public matrizFeicoes(refs: Array<{ camadaId: string; id: string }>, definicao: DefinicaoMatriz) { return this.feicoes.matrizFeicoes(refs, definicao); }
  /**
   * Move feições comuns `lesteM`/`norteM` metros (curvas e alças acompanham) numa só transação: um evento `cad-feicao-movida`
   * e um patch `inverso` que `desfazerBloco(inverso)` aplica de uma vez. Camada ou feição bloqueada e feição de bloco são
   * puladas (`cad-movimento-recusado`); o resto se move. Para mover um bloco, use `moverBloco`.
   */
  public moverFeicoes(refs: Array<{ camadaId: string; id: string }>, lesteM: number, norteM: number) { return this.feicoes.moverFeicoes(refs, lesteM, norteM); }
  /**
   * Ferramenta mover pelo mouse: clique na referência, depois no destino (snap e Shift valem), com prévia ao vivo; Esc ou botão
   * direito cancela. Alvo: `refs` ou a seleção. Com um bloco selecionado usa o gesto de `moverBlocoPorMouse`.
   */
  public moverFeicoesPorMouse(refs?: Array<{ camadaId: string; id: string }>) { return this.feicoes.moverFeicoesPorMouse(refs); }
  public cancelarMoverFeicoes() { this.feicoes.cancelarMoverFeicoes(); }
  public get moverFeicoesAtivo(): boolean { return this.feicoes.moverFeicoesAtivo; }
  // ---- blocos paramétricos (docs/blocos-compostos.md) ----
  /** Registra a definição de um bloco (JSON). Definição inválida é recusada com `erros`; nunca lança. */
  public registrarBloco(definicao: unknown) { return this.feicoes.registrarBloco(definicao); }
  public listarBlocos() { return this.feicoes.listarBlocos(); }
  public obterDefinicaoBloco(nome: string) { return this.feicoes.obterDefinicaoBloco(nome); }
  /** Insere um bloco (mestre + membros) numa transação; emite `cad-bloco-inserido` e devolve o patch `inverso`. */
  public inserirBloco(nome: string, opcoes: Parameters<GerenciadorFeicoes['inserirBloco']>[1]) { return this.feicoes.inserirBloco(nome, opcoes); }
  public editarBloco(grupoId: string, opcoes: Parameters<GerenciadorFeicoes['editarBloco']>[1]) { return this.feicoes.editarBloco(grupoId, opcoes); }
  public regerarBloco(grupoId: string) { return this.feicoes.regerarBloco(grupoId); }
  public explodirBloco(grupoId: string) { return this.feicoes.explodirBloco(grupoId); }
  public moverBloco(grupoId: string, lesteM: number, norteM: number) { return this.feicoes.moverBloco(grupoId, lesteM, norteM); }
  public girarBloco(grupoId: string, graus: number) { return this.feicoes.girarBloco(grupoId, graus); }
  public escalarBloco(grupoId: string, fator: number) { return this.feicoes.escalarBloco(grupoId, fator); }
  public duplicarBloco(grupoId: string, deslocamento?: { lesteM?: number; norteM?: number }) { return this.feicoes.duplicarBloco(grupoId, deslocamento); }
  public obterBloco(grupoId: string) { return this.feicoes.obterBloco(grupoId); }
  /** Prévia dos membros para um mestre com a guia `mestre.geometria` (sem gravar). Devolve quantos membros foram previstos. */
  public previsualizarBloco(mestre: Parameters<GerenciadorFeicoes['previsualizarBloco']>[0]) { return this.feicoes.previsualizarBloco(mestre); }
  /** Insere um bloco pelo mouse: clique no ponto de inserção (ou nos vértices da guia; duplo clique/Enter conclui). Esc cancela. */
  public inserirBlocoPorMouse(nome: string, opcoes: Parameters<GerenciadorFeicoes['iniciarInserirBlocoPorMouse']>[1]) { return this.feicoes.iniciarInserirBlocoPorMouse(nome, opcoes); }
  /** Move, gira ou escala a instância pelo mouse (sem `grupoId`, usa o bloco selecionado). Esc ou botão direito cancela. */
  /** Pontos de controle (Point, Polar, XY) do bloco no mapa, para o app desenhar os grips. */
  public controlesDoBloco(grupoId: string) { return this.feicoes.controlesDoBloco(grupoId); }
  /** Arrasta um controle do bloco até a coordenada: grava os parâmetros dele numa transação (`cad-bloco-regerado`). */
  public moverControleBloco(grupoId: string, controleId: string, coordenada: [number, number]) { return this.feicoes.moverControleBloco(grupoId, controleId, coordenada); }
  public moverBlocoPorMouse(grupoId?: string) { return this.feicoes.iniciarGestoBloco('mover', grupoId); }
  public girarBlocoPorMouse(grupoId?: string) { return this.feicoes.iniciarGestoBloco('girar', grupoId); }
  public escalarBlocoPorMouse(grupoId?: string) { return this.feicoes.iniciarGestoBloco('escalar', grupoId); }
  public cancelarGestoBloco() { this.feicoes.cancelarGestoBloco(); }
  public get gestoBlocoAtivo(): boolean { return this.feicoes.gestoBlocoAtivo; }
  public blocoDaFeicao(camadaId: string, id: string) { return this.feicoes.blocoDaFeicao(camadaId, id); }
  /** Aplica um patch de bloco (o `inverso` devolvido pelas operações desfaz); devolve o patch oposto. */
  public desfazerBloco(patch: Parameters<GerenciadorFeicoes['desfazerBloco']>[0]) { return this.feicoes.desfazerBloco(patch); }
  public zoomParaFeicao(camadaId: string, id: string): boolean { return this.feicoes.zoomParaFeicao(camadaId, id); }
  public zoomParaFeicoes(refs: Array<{ camadaId: string; id: string }>): boolean { return this.feicoes.zoomParaFeicoes(refs); }
  /** Enquadra todas as feições das camadas de feições visíveis. */
  public ajustarTudo(): boolean { return this.feicoes.ajustarTudo(); }
  /** Enquadra a camada; se estiver oculta, torna-a visível. */
  public ajustarCamada(camadaId: string): boolean { return this.feicoes.ajustarCamada(camadaId); }
  // ---- versões: oficial × prévia ----
  public get previasGlobais(): boolean { return this.feicoes.previasGlobais; }
  public definirPreviasGlobais(ligado: boolean): void { this.feicoes.definirPreviasGlobais(ligado); }
  public alternarPreviasGlobais(): void { this.feicoes.alternarPreviasGlobais(); }
  public alternarPrevia(camadaId: string, id: string): boolean | null { return this.feicoes.alternarPrevia(camadaId, id); }
  public previaSolicitada(camadaId: string, id: string): boolean { return this.feicoes.previaSolicitada(camadaId, id); }
  // ---- colaboração ----
  /** Cursor de outro operador. Nome e cor vêm da rede: o nome é escapado e a cor só vale como #hex. */
  public atualizarCursorRemoto(usuario: UsuarioRemoto, posicao: [number, number] | { lat: number; lng?: number; lon?: number }): boolean { return this.feicoes.atualizarCursorRemoto(usuario, posicao); }
  public removerCursorRemoto(id: string): boolean { return this.feicoes.removerCursorRemoto(id); }
  public limparCursoresRemotos(): void { this.feicoes.limparCursoresRemotos(); }
  public fecharPopupFeicao(): void { this.feicoes.fecharPopup(); }
  /** Abre o popup da feição (pedido explícito, vale em qualquer modo de `popups`). `false` se ela não existe ou não está na tela. */
  public abrirPopupFeicao(camadaId: string, id: string): boolean { return this.feicoes.abrirPopupFeicao(camadaId, id); }
  /**
   * Opções do popup. `copiarParaAreaDeTransferencia` (padrão `true`): a ação "copiar" também grava as coordenadas na área de
   * transferência; com `false` só sai `cad-feicao-acao` e o consumidor decide (ex.: para mostrar o próprio aviso).
   */
  public definirOpcoesPopup(opcoes: { copiarParaAreaDeTransferencia?: boolean }): void { this.feicoes.definirOpcoesPopup(opcoes); }
  /** Distância (px) que o auto-pan do popup mantém de barras, tabelas ou painéis laterais sobrepostos ao mapa. */
  public definirMargensPopup(margens: { topo?: number; base?: number; esquerda?: number; direita?: number }): void { this.feicoes.definirMargensPopup(margens); }

  /**
   * Margens (px) de barras e painéis sobrepostos ao mapa; os HUDs de desenho e de edição de vértices se centralizam
   * na área visível. Padrão: `{ topo: 0, base: 16, esquerda: 0, direita: 0 }`. Em CSS: `--cad-hud-base`, `--cad-hud-esquerda`,
   * `--cad-hud-direita` e `--cad-hud-topo` no host.
   */
  public definirMargensHud(margens: { topo?: number; base?: number; esquerda?: number; direita?: number }): void { this.feicoes.definirMargensHud(margens); }

  /**
   * Barra de cada ferramenta: `{ edicao, desenho, offset }`, cada uma `'padrao'` (a do kit), `'nenhum'` ou uma função
   * `(controle) => HTMLElement` com a UI própria (que chama os métodos públicos do controle). Vale na próxima edição/ferramenta.
   * O estado (nós, medidas, snap, nó selecionado, desfazer/refazer) sai nos eventos `cad-edicao-estado`, `cad-desenho-estado`
   * e `cad-offset-estado`; recusas em `cad-edicao-aviso`, `cad-desenho-aviso` e `cad-offset-aviso`.
   */
  public definirHuds(huds: HudsCad): void { this.feicoes.definirHuds(huds); }
  public obterHuds(): HudsCad { return this.feicoes.obterHuds(); }

  /**
   * Desenho de cada elemento visual: `{ alcasEdicao, rotuloOffset, alcaEscala, cursoresRemotos, caixaSelecao }`, cada um
   * `'padrao'`, `'nenhum'` ou função `(info) => HTMLElement` (`null` = o padrão daquele item). Com `'nenhum'` o app
   * desenha o seu: estado em `cad-caixa-selecao`, `cad-cursor-remoto`, `cad-offset-estado` (`rotulo`), `cad-edicao-estado`
   * (`vertices`, `alcasBezier`) e `escalaveis`; ações em `escalarPara`, `editor.arrastarPara`, `editor.arrastarAlcaPara`...
   */
  public definirVisuais(visuais: VisuaisCad): void {
    if (visuais === null || typeof visuais !== 'object') return;
    this.feicoes.definirVisuais(visuais);
    if ('caixaSelecao' in visuais) Object.assign(this.controller.canvasInteracao.ctx, { caixaSelecao: visuais.caixaSelecao === 'nenhum' ? 'nenhum' : 'padrao' });
  }
  public obterVisuais(): VisuaisCad {
    return { ...this.feicoes.obterVisuais(), caixaSelecao: this.controller.canvasInteracao.ctx.caixaSelecao ?? 'padrao' };
  }
  /** Escala a feição selecionada (`estilo.alcaEscala`) para `raioM` sem precisar da alça do kit; emite `cad-feicao-escalada`. */
  public escalarPara(camadaId: string, id: string, raioM: number): boolean { return this.feicoes.escalarPara(camadaId, id, raioM); }
  /** Feições selecionadas que aceitam escala (centro e raio atual). */
  public get escalaveis() { return this.feicoes.escalaveis; }
  /** Cursores de outros operadores (usuário e posição). */
  public listarCursoresRemotos() { return this.feicoes.listarCursoresRemotos(); }

  public getMap(): L.Map | null { return this.controller.getMap(); }
  public getController(): GerenciGeoMapaController { return this.controller; }
  public getLayerManager(): CanvasLayerManager { return this.controller.layerManager; }
}

definirCustomElement('ui-canvas-cad', UICanvasCAD);
