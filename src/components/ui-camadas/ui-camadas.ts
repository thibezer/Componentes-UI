/* ====================================================
   UI Camadas - Web Component Nativo W3C
   Painel de Camadas GIS/CAD de Alto Desempenho
   Hierarquia Vetorial e Edição Profissional
   ==================================================== */

import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import '../ui-lista-flutuante/ui-lista-flutuante';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento, ehAtributoDegrade } from '../../core/degrade';
import { ListenerBag } from '../../core/listener-bag';
import { UIBus } from '../../core/ui-bus';
import estilos from './ui-camadas.css?inline';
import {
  CamadaItem,
  FeicaoItem,
  MapaBaseItem,
  AbaPainelCamadas,
  MudancaFeicoes
} from './tipos';
import {
  renderizarPainel,
  renderizarFeicoesIncremental,
  atualizarJanelaVirtual,
  type ResultadoParcial
} from './camadas-render';
import {
  ALTURA_LINHA_PADRAO,
  chavesLinhasNavegaveis,
  scrollParaRevelar,
  topoDaFeicao,
  type PlanoArvore,
  type ViewportVirtual
} from './camadas-virtual';
import { garantirLinhaTabulavel, linhaPorChave } from './camadas-janela-dom';
import { mesclarMudancasFeicoes, posicaoDaFeicao, type MudancaFeicoesAcumulada } from './camadas-colecao';
import { MAPAS_BASE_PADRAO, nomeDoMapaBase } from './camadas-mapas-base';
import { CamadasDragDropManager } from './camadas-drag-drop';
import { CamadasHostCompleto } from './camadas-host';
import { cancelarArrasteControles } from './camadas-arraste-controles';
import { conectarTecladoEAcessibilidade } from './camadas-teclado';
import {
  sincronizarCamadaAtivaDOM,
  sincronizarSelecaoDOM,
  sincronizarSelecaoCamadasDOM
} from './camadas-sincronizacao-dom';
import {
  selecionarFeicaoNoHost,
  selecionarFeicoesNoHost,
  limparSelecaoNoHost,
  emitirEventosSelecao,
  selecionarCamadaNoHost,
  selecionarCamadasNoHost,
  limparSelecaoCamadasNoHost,
  emitirEventosSelecaoCamadas
} from './camadas-selecao-api';
import { ICONES } from './camadas-icones';
import { projetarBlocos, type ProjecaoBlocos } from './camadas-blocos';
import { carregarEstadoPersistido } from './camadas-persistencia';
import { LembrancaCamadas } from './camadas-lembranca';
import {
  definirCamadasNoHost,
  definirFeicoesNoHost,
  adicionarCamadaNoHost,
  removerCamadaNoHost,
  adicionarFeicaoNoHost,
  atualizarFeicaoNoHost,
  removerFeicaoNoHost
} from './camadas-colecao';
import {
  criarControladorRedimensionamentoAltura,
  ControladorResizerCamadas
} from './camadas-resizer';

/**
 * Painel hierárquico de camadas e feições GIS/CAD (`<ui-camadas>` / `<ui-painel-camadas>`).
 *
 * @slot topo - Conteúdo exibido acima do corpo rolável do painel (banners, alertas, filtros extras).
 * @slot cabecalho-acoes - Ações extras inseridas na barra de ferramentas do cabeçalho.
 * @slot vazio - Conteúdo exibido na árvore quando não há camadas nem feições cadastradas.
 * @slot rodape-acoes - Botões ou controles extras exibidos no rodapé de ações.
 * @slot rodape-extra - Conteúdo fixo exibido abaixo do corpo rolável, acima do resizer.
 *
 * @csspart base - Container raiz do painel dentro do Shadow DOM.
 * @csspart corpo - Área rolável principal do painel.
 * @csspart toolbar - Barra de ferramentas superior com título e ações globais.
 * @csspart titulo - Título da seção no cabeçalho.
 * @csspart contador - Badge numérico de contagem no cabeçalho e no rodapé.
 * @csspart busca - Wrapper do campo de busca.
 * @csspart campo-busca - Campo `<input>` de busca por camadas e feições.
 * @csspart arvore - Container da árvore de camadas e feições.
 * @csspart grupo - Nó de grupo de uma camada na árvore.
 * @csspart camada - Linha de uma camada (combinado com `camada-ativa` e `camada-selecionada`).
 * @csspart feicao - Linha de uma feição (combinado com `feicao-selecionada`, `bloco`, `bloco-membro`).
 * @csspart barra-cor - Indicador lateral de cor da camada/feição.
 * @csspart drawer - Drawer de propriedades inline da camada.
 * @csspart estado-vazio - Mensagem/slot de estado vazio da busca ou da árvore.
 * @csspart rodape - Barra de rodapé do painel.
 * @csspart rodape-acoes - Grupos de botões de ação do rodapé.
 * @csspart mapas-base - Seção do seletor de mapas base.
 * @csspart mapa-base-card - Card individual de mapa base.
 * @csspart resizer - Alça inferior de redimensionamento vertical.
 * @csspart botao-expandir - Botão flutuante exibido quando o painel está colapsado.
 */
export class UICamadas extends SafeHTMLElement implements CamadasHostCompleto {
  static get observedAttributes() {
    return [
      'titulo',
      'mapa-base-ativo',
      'camada-ativa',
      'colapsavel',
      'colapsado',
      'flutuante',
      'mostrar-mapas-base',
      'mapas-base-recolhido',
      'mostrar-rodape',
      'mostrar-busca',
      'densidade',
      'persistir',
      'storage-key',
      'redimensionavel',
      'redimensionavel-altura',
      'altura',
      'min-altura',
      'max-altura',
      'borda-canvas',
      ...ATRIBUTOS_DEGRADE
    ];
  }

  private shadow: ShadowRoot;
  private listeners = new ListenerBag();
  private unsubDensidadeBus: (() => void) | null = null;
  private dragDropManager!: CamadasDragDropManager;
  private resizerController!: ControladorResizerCamadas;
  private bordaResizeObserver: ResizeObserver | null = null;
  private alturaCustomizada: number | null = null;
  private conectado = false;
  private profundidadeLote = 0;
  private renderPendente = false;
  /** Mudança de feições à espera do `render()` (consumida nele): permite atualizar só as linhas afetadas. */
  private mudancaFeicoes: MudancaFeicoes | null = null;
  /** Dentro de `emLote`: alguma mutação exige o render completo (camadas, expansão, busca…). */
  private loteExigeCompleto = false;
  /** Dentro de `emLote`: mudanças de feições acumuladas, aplicadas por diferença no fim do lote. */
  private loteMudanca: MudancaFeicoesAcumulada | null = null;
  /** Última área visível lida da árvore (lida em quadro de animação, nunca no meio das escritas). */
  private viewport: ViewportVirtual | null = null;
  private alturaLinhaMedida: number | null = null;
  private quadroJanela: number | null = null;
  /** @internal Plano da lista virtual em uso no DOM (o que cada container mostra e a janela de cada corrida). */
  public planoVirtual: PlanoArvore | null = null;
  /** @internal Linha que recebeu o foco por último (`L:<camada>` / `F:<feição>`), mesmo fora da janela virtual. */
  public chaveLinhaFocada: string | null = null;
  /** @internal Tipos de bloco paramétrico registrados no app (ver `tiposBloco`). */
  private tiposBlocoRegistrados: ReadonlySet<string> = new Set();
  /** `grupoId` dos blocos expandidos (a expansão dos blocos não é persistida). */
  public blocosExpandidos = new Set<string>();
  /** @internal Projeção dos blocos usada no último render (o que está no DOM); `null` sem blocos. */
  public projecaoBlocos: ProjecaoBlocos | null = null;
  /** Painéis conectados sem `id` nem `storage-key`: dividem a mesma chave de persistência. */
  private static instanciasChavePadrao = new Set<UICamadas>();
  /** @internal */
  public readonly lembranca = new LembrancaCamadas(() => ({
    persistir: this.persistir,
    conectado: this.conectado,
    storageKey: this.storageKey,
    id: this.id,
    camadas: this.camadas,
    expandedLayers: this.expandedLayers,
    camadaAtivaId: this.camadaAtivaId,
    painelColapsado: this.colapsado,
    mapaBaseAtivo: this.mapaBaseAtivo,
    densidade: this.densidade,
    altura: this.alturaCustomizada,
    ordemFilhosPorPai: this.ordemFilhosPorPai
  }));

  // Estado interno
  public camadas: CamadaItem[] = [];
  public feicoes: FeicaoItem[] = [];
  public mapasBase: MapaBaseItem[] = [...MAPAS_BASE_PADRAO];

  public expandedLayers = new Set<string>();
  public expandedFeatureLimits = new Map<string, number>();
  public ordemFilhosPorPai = new Map<string, string[]>();
  public selectedFeatureIds = new Set<string>();
  public lastClickedFeatureId: string | null = null;
  public selectedLayerIds = new Set<string>();
  public lastClickedLayerId: string | null = null;
  public activeSettingsLayerId: string | null = null;
  public editingLayerId: string | null = null;
  public editingFeatureId: string | null = null;
  public searchQuery: string = '';

  private corpoElement!: HTMLDivElement;
  private btnExpandirFlutuante!: HTMLButtonElement;

  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: 'open' });
    this.shadow.innerHTML = `
      <style>${estilos}</style>
      <div class="ui-camadas-container" id="panel-container" part="base" role="region" aria-label="Painel de Camadas">
        <slot name="topo"></slot>
        <div class="ui-camadas-corpo" id="painel-corpo" part="corpo"></div>
        <slot name="rodape-extra"></slot>
        <div class="ui-camadas-resizer-altura" id="resizer-altura" part="resizer" title="Arraste para redimensionar a altura (duplo-clique para resetar)" aria-label="Redimensionar altura">
          <span class="ui-camadas-resizer-grip"></span>
        </div>
      </div>
      <button type="button" class="ui-camadas-toggle-flutuante" id="btn-expandir-flutuante" part="botao-expandir" title="Expandir Painel de Camadas" aria-label="Expandir Painel de Camadas">
        ${ICONES.camadas}
      </button>
    `;

    this.corpoElement = this.shadow.getElementById('painel-corpo') as HTMLDivElement;
    this.btnExpandirFlutuante = this.shadow.getElementById('btn-expandir-flutuante') as HTMLButtonElement;
    this.dragDropManager = new CamadasDragDropManager(this, this.shadow);

    const resizerEl = this.shadow.getElementById('resizer-altura');
    this.resizerController = criarControladorRedimensionamentoAltura({
      hostElement: this,
      resizerElement: resizerEl,
      listeners: new ListenerBag(),
      getMinAltura: () => {
        const minAttr = this.getAttribute('min-altura');
        return minAttr ? parseFloat(minAttr) || 140 : 140;
      },
      getMaxAltura: () => {
        const maxAttr = this.getAttribute('max-altura');
        return maxAttr ? parseFloat(maxAttr) || 1600 : 1600;
      },
      onAlturaAlterada: (novaAltura) => {
        this.alturaCustomizada = novaAltura;
        this.salvarLembrancaEstado();
      }
    });
  }

  connectedCallback() {
    // Reidratação de estado preliminar (colapso do painel, mapa base, densidade, altura)
    if (this.persistir) {
      const estado = carregarEstadoPersistido(this.obterChaveStorageAtual());
      if (estado) {
        // O atributo declarado pelo autor vence o estado salvo (mesma regra dos demais campos)
        if (estado.painelColapsado === true && !this.hasAttribute('colapsado')) {
          this.colapsado = true;
        }
        if (estado.camadaAtivaId && !this.getAttribute('camada-ativa')) {
          this.camadaAtivaId = estado.camadaAtivaId;
        }
        if (estado.mapaBaseAtivo && !this.getAttribute('mapa-base-ativo')) {
          this.mapaBaseAtivo = estado.mapaBaseAtivo;
        }
        if (estado.densidade && !this.getAttribute('densidade')) {
          this.densidade = estado.densidade;
        }
        if (typeof estado.altura === 'number' && !this.getAttribute('altura') && !this.style.height) {
          this.resizerController.definirAltura(estado.altura, false);
          this.alturaCustomizada = estado.altura;
        }
      }
    }

    if (this.hasAttribute('altura')) {
      this.resizerController.definirAltura(this.getAttribute('altura'), false);
    }

    if (this.persistir && !this.storageKey && !this.id) {
      if (UICamadas.instanciasChavePadrao.size > 0) {
        console.warn(
          "[UI-Camadas] Mais de um painel sem 'id' nem 'storage-key' divide a mesma chave de persistência e um sobrescreve o estado do outro. Defina 'storage-key' (ou 'id') em cada um."
        );
      }
      UICamadas.instanciasChavePadrao.add(this);
    }

    this.resizerController.init();
    aplicarDegradeNoElemento(this, this.shadow.getElementById('panel-container'));
    this.atualizarBordaCanvas();
    if (typeof window !== 'undefined') {
      this.listeners.add(window, 'resize', () => this.atualizarBordaCanvas());
    }
    if (typeof ResizeObserver !== 'undefined') {
      this.bordaResizeObserver?.disconnect();
      this.bordaResizeObserver = new ResizeObserver(() => {
        this.atualizarBordaCanvas();
        this.agendarJanelaVirtual();
      });
      this.bordaResizeObserver.observe(this);
    }
    this.render();
    this.conectarEventosGerais();
    // `scroll` não borbulha: a captura no corpo pega a rolagem da árvore, que é recriada a cada render completo
    this.listeners.add(this.corpoElement, 'scroll', () => this.agendarJanelaVirtual(), { capture: true, passive: true });
    conectarTecladoEAcessibilidade(this, this, this.shadow, this.corpoElement, this.listeners);

    this.unsubDensidadeBus?.();
    this.unsubDensidadeBus = UIBus.on('densidade:alterada', (dados) => {
      if (!this.conectado || !dados) return;
      const d = dados.densidade;
      this.densidade = d === 'compacta' || (typeof d === 'number' && d <= 28) ? 'compacto' : 'normal';
    });

    // A partir daqui os atributos já foram lidos: é seguro gravar no storage com a chave correta
    this.conectado = true;
    if (this.camadas.length > 0) this.salvarLembrancaEstado();
  }

  disconnectedCallback() {
    this.conectado = false;
    UICamadas.instanciasChavePadrao.delete(this);
    if (this.quadroJanela !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.quadroJanela);
    this.quadroJanela = null;
    this.bordaResizeObserver?.disconnect();
    this.bordaResizeObserver = null;
    this.resizerController?.destruir();
    this.dragDropManager?.destruir();
    cancelarArrasteControles(this);
    this.unsubDensidadeBus?.();
    this.unsubDensidadeBus = null;
    this.listeners.cleanup();
  }

  attributeChangedCallback(name: string, oldVal: string | null, newVal: string | null) {
    if (oldVal === newVal) return;

    if (ehAtributoDegrade(name)) {
      aplicarDegradeNoElemento(this, this.shadow.getElementById('panel-container'));
      return;
    }

    // Mudanças de atributo vêm do aplicativo consumidor (mutação programática):
    // apenas sincronizam o DOM interno, sem redisparar eventos para fora.
    if (name === 'colapsado') {
      this.salvarLembrancaEstado();
    } else if (name === 'camada-ativa') {
      this.sincronizarCamadaAtivaDOM();
      this.salvarLembrancaEstado();
    } else if (name === 'densidade') {
      this.alturaLinhaMedida = null;
      this.agendarJanelaVirtual();
      this.salvarLembrancaEstado();
    } else if (name === 'mapa-base-ativo') {
      if (newVal) this.marcarMapaBaseAtivoNoDOM(newVal);
      this.salvarLembrancaEstado();
    } else if (
      name === 'titulo' ||
      name === 'mostrar-mapas-base' ||
      name === 'mapas-base-recolhido' ||
      name === 'mostrar-rodape' ||
      name === 'mostrar-busca' ||
      name === 'colapsavel' ||
      name === 'flutuante'
    ) {
      this.solicitarRenderizacao();
    } else if (name === 'altura') {
      this.resizerController?.definirAltura(newVal, false);
    } else if (name === 'min-altura' || name === 'max-altura') {
      if (this.alturaCustomizada !== null) {
        this.resizerController?.definirAltura(this.alturaCustomizada, false);
      }
    } else if (name === 'borda-canvas') {
      this.atualizarBordaCanvas();
    }
  }

  /**
   * Define em qual lado do painel aparece a faixinha fina de separação com o canvas:
   * nunca na borda encostada na tela, sempre no lado voltado ao canvas (ou ambos se solto).
   */
  public atualizarBordaCanvas(): void {
    const container = this.shadow.getElementById('panel-container');
    if (!container) return;

    const explicito = this.getAttribute('borda-canvas');
    if (explicito === 'esquerda' || explicito === 'direita' || explicito === 'ambas' || explicito === 'nenhuma') {
      container.setAttribute('data-borda-canvas', explicito);
      return;
    }

    let lado: 'esquerda' | 'direita' | 'ambas' | 'nenhuma' = 'esquerda';
    if (typeof window !== 'undefined' && typeof this.getBoundingClientRect === 'function') {
      const rect = this.getBoundingClientRect();
      const larguraTela = window.innerWidth || 0;
      if (rect.width > 0 && larguraTela > 0) {
        const encostadoEsquerda = rect.left <= 2;
        const encostadoDireita = larguraTela - rect.right <= 2;
        if (encostadoDireita && !encostadoEsquerda) lado = 'esquerda';
        else if (encostadoEsquerda && !encostadoDireita) lado = 'direita';
        else if (encostadoEsquerda && encostadoDireita) lado = 'nenhuma';
        else lado = 'ambas';
      }
    }
    container.setAttribute('data-borda-canvas', lado);
  }

  // --- Getters e Setters de Propriedades Reativas ---

  public get titulo(): string {
    return this.getAttribute('titulo') || 'Camadas';
  }
  public set titulo(valor: string) {
    this.setAttribute('titulo', valor);
  }

  public get camadaAtivaId(): string | null {
    return this.getAttribute('camada-ativa') || (this.camadas[0]?.id ?? null);
  }
  public set camadaAtivaId(id: string | null) {
    if (id) {
      this.setAttribute('camada-ativa', id);
    } else {
      this.removeAttribute('camada-ativa');
    }
  }

  public get mapaBaseAtivo(): string {
    return this.getAttribute('mapa-base-ativo') || 'satelite';
  }
  public set mapaBaseAtivo(valor: string) {
    this.setAttribute('mapa-base-ativo', valor);
  }

  public selecionarMapaBase(id: string, emitirEvento = false): void {
    if (!id || this.mapaBaseAtivo === id) return;
    this.mapaBaseAtivo = id;
    if (emitirEvento) {
      this.dispararEvento('ui-mapa-base-alterado', { mapaBaseId: id });
    }
  }

  private marcarMapaBaseAtivoNoDOM(id: string): void {
    this.shadow.querySelectorAll('[data-basemap-id]').forEach((c) => {
      const ativo = c.getAttribute('data-basemap-id') === id;
      c.classList.toggle('active', ativo);
      c.setAttribute('aria-pressed', String(ativo));
    });
    const atual = this.shadow.querySelector('[data-basemap-atual]');
    if (atual) atual.textContent = nomeDoMapaBase(this.mapasBase, id);
  }

  /** Seção "Mapa Base" recolhida (só o cabeçalho com o mapa ativo). Atributo `mapas-base-recolhido`. */
  public get mapasBaseRecolhido(): boolean {
    return this.hasAttribute('mapas-base-recolhido');
  }
  public set mapasBaseRecolhido(valor: boolean) {
    if (valor) {
      this.setAttribute('mapas-base-recolhido', '');
    } else {
      this.removeAttribute('mapas-base-recolhido');
    }
  }

  /** Alterna a seção de mapas base; com `emitirEvento`, dispara `ui-mapas-base-recolhimento`. */
  public alternarMapasBaseRecolhido(emitirEvento = false): void {
    this.mapasBaseRecolhido = !this.mapasBaseRecolhido;
    if (emitirEvento) {
      this.dispararEvento('ui-mapas-base-recolhimento', { recolhido: this.mapasBaseRecolhido });
    }
  }

  /** @deprecated Propriedade mantida apenas para compatibilidade; o painel exibe diretamente a árvore de camadas. */
  public get abaAtiva(): AbaPainelCamadas {
    return (this.getAttribute('aba-ativa') as AbaPainelCamadas) || 'camadas';
  }
  /** @deprecated Propriedade mantida apenas para compatibilidade; o painel exibe diretamente a árvore de camadas. */
  public set abaAtiva(aba: AbaPainelCamadas) {
    this.setAttribute('aba-ativa', aba);
  }

  public get colapsado(): boolean {
    return this.hasAttribute('colapsado');
  }
  public set colapsado(valor: boolean) {
    if (valor) {
      this.setAttribute('colapsado', '');
    } else {
      this.removeAttribute('colapsado');
    }
  }

  public get colapsavel(): boolean {
    return this.getAttribute('colapsavel') !== 'false';
  }
  public set colapsavel(valor: boolean) {
    this.setAttribute('colapsavel', String(valor));
  }

  public get flutuante(): boolean {
    return this.hasAttribute('flutuante');
  }
  public set flutuante(valor: boolean) {
    if (valor) {
      this.setAttribute('flutuante', '');
    } else {
      this.removeAttribute('flutuante');
    }
  }

  public get densidade(): 'compacto' | 'normal' {
    return (this.getAttribute('densidade') as 'compacto' | 'normal') || 'normal';
  }
  public set densidade(valor: 'compacto' | 'normal') {
    this.setAttribute('densidade', valor);
  }

  public get mostrarMapasBase(): boolean {
    return this.getAttribute('mostrar-mapas-base') !== 'false';
  }
  public set mostrarMapasBase(valor: boolean) {
    this.setAttribute('mostrar-mapas-base', String(valor));
  }

  public get mostrarRodape(): boolean {
    return this.getAttribute('mostrar-rodape') !== 'false';
  }
  public set mostrarRodape(valor: boolean) {
    this.setAttribute('mostrar-rodape', String(valor));
  }

  public get mostrarBusca(): boolean {
    return this.getAttribute('mostrar-busca') !== 'false';
  }
  public set mostrarBusca(valor: boolean) {
    this.setAttribute('mostrar-busca', String(valor));
  }

  public get persistir(): boolean {
    return this.getAttribute('persistir') !== 'false';
  }
  public set persistir(valor: boolean) {
    this.setAttribute('persistir', String(valor));
  }

  public get storageKey(): string | null {
    return this.getAttribute('storage-key');
  }
  public set storageKey(valor: string | null) {
    if (valor) {
      this.setAttribute('storage-key', valor);
    } else {
      this.removeAttribute('storage-key');
    }
  }

  public get redimensionavel(): boolean {
    return this.hasAttribute('redimensionavel') || this.hasAttribute('redimensionavel-altura');
  }
  public set redimensionavel(valor: boolean) {
    if (valor) {
      this.setAttribute('redimensionavel', '');
    } else {
      this.removeAttribute('redimensionavel');
      this.removeAttribute('redimensionavel-altura');
    }
  }

  public get altura(): string | null {
    return this.getAttribute('altura') || this.style.height || null;
  }
  public set altura(valor: string | number | null) {
    if (valor !== null && valor !== undefined) {
      this.setAttribute('altura', String(valor));
      this.definirAltura(valor);
    } else {
      this.removeAttribute('altura');
      this.definirAltura(null);
    }
  }

  public definirAltura(alturaPx: number | string | null, persistir = true): void {
    // Chamada programática: 'ui-redimensionar-altura' é exclusivo do arraste/duplo-clique no resizer
    this.resizerController?.definirAltura(alturaPx, false);
    const num = alturaPx !== null ? parseFloat(String(alturaPx)) : null;
    this.alturaCustomizada = isNaN(num as number) ? null : num;
    if (persistir) {
      this.salvarLembrancaEstado();
    }
  }

  // --- Gerenciamento de Persistência / Lembrança ---

  public obterChaveStorageAtual(): string {
    return this.lembranca.chaveAtual();
  }

  /** Versão com debounce, para interações contínuas (seletor de cor, slider de opacidade). */
  public agendarSalvarLembranca(): void {
    this.lembranca.agendar();
  }

  public salvarLembrancaEstado(): void {
    this.lembranca.salvar();
  }

  public limparLembranca(): void {
    this.expandedFeatureLimits.clear();
    this.ordemFilhosPorPai.clear();
    this.lembranca.limpar();
  }

  // --- API Pública de Alta Ergonomia ---
  //
  // Contrato de eventos: toda mutação feita pelo aplicativo consumidor (propriedades,
  // atributos e métodos públicos) atualiza apenas o DOM interno, sem disparar eventos.
  // Eventos saem do componente somente em resposta a uma interação física do usuário
  // (clique, drag-and-drop, teclado). Métodos que aceitam `emitirEvento` permitem
  // optar explicitamente pela emissão quando necessário.

  /** Atalho reativo para `definirCamadas()` — não dispara eventos. */
  public get layers(): CamadaItem[] {
    return this.camadas;
  }
  public set layers(camadas: CamadaItem[]) {
    this.definirCamadas(camadas);
  }

  /** Atalho reativo para `definirFeicoes()` — não dispara eventos. */
  public get features(): FeicaoItem[] {
    return this.feicoes;
  }
  public set features(feicoes: FeicaoItem[]) {
    this.definirFeicoes(feicoes);
  }

  /** Atalho reativo para `definirMapasBase()` — não dispara eventos. */
  public get basemaps(): MapaBaseItem[] {
    return this.mapasBase;
  }
  public set basemaps(mapas: MapaBaseItem[]) {
    this.definirMapasBase(mapas);
  }

  public definirCamadas(camadas: CamadaItem[], feicoes?: FeicaoItem[]): void {
    definirCamadasNoHost(this, camadas, feicoes);
  }

  public definirFeicoes(feicoes: FeicaoItem[]): void {
    definirFeicoesNoHost(this, feicoes);
  }

  public definirMapasBase(mapas: MapaBaseItem[]): void {
    this.mapasBase = Array.isArray(mapas) ? [...mapas] : [];
    this.solicitarRenderizacao();
  }

  public definirCamadaAtiva(camadaId: string, emitirEvento = false): void {
    if (!camadaId || this.camadaAtivaId === camadaId) return;
    this.camadaAtivaId = camadaId;
    this.sincronizarCamadaAtivaDOM();
    this.salvarLembrancaEstado();
    if (emitirEvento) {
      this.dispararEvento('ui-camada-selecionada', {
        camadaId,
        camada: this.camadas.find((l) => l.id === camadaId)
      });
    }
  }

  public obterCamada(id: string): CamadaItem | undefined {
    return this.camadas.find((l) => l.id === id);
  }

  public obterCamadaAtiva(): CamadaItem | undefined {
    return this.camadas.find((l) => l.id === this.camadaAtivaId);
  }

  public obterFeicao(id: string): FeicaoItem | undefined {
    return this.feicoes.find((f) => f.id === id);
  }

  public obterFeicoesSelecionadas(): FeicaoItem[] {
    return this.feicoes.filter((f) => this.selectedFeatureIds.has(f.id));
  }

  public obterCamadasSelecionadas(): CamadaItem[] {
    return this.camadas.filter((c) => this.selectedLayerIds.has(c.id));
  }

  public selecionarCamada(
    camadaId: string,
    acumular = false,
    intervalo = false,
    emitirEvento = false
  ): void {
    selecionarCamadaNoHost(this, camadaId, acumular, intervalo, emitirEvento);
  }

  public selecionarCamadas(ids: string[], emitirEvento = false): void {
    selecionarCamadasNoHost(this, ids, emitirEvento);
  }

  public limparSelecaoCamadas(emitirEvento = false): void {
    limparSelecaoCamadasNoHost(this, emitirEvento);
  }

  public adicionarCamada(camada: CamadaItem): void {
    adicionarCamadaNoHost(this, camada);
  }

  public removerCamada(camadaId: string): void {
    removerCamadaNoHost(this, camadaId);
  }

  public adicionarFeicao(feicao: FeicaoItem): void {
    adicionarFeicaoNoHost(this, feicao);
  }

  public atualizarFeicao(feicaoAtualizada: FeicaoItem): void {
    atualizarFeicaoNoHost(this, feicaoAtualizada);
  }

  public removerFeicao(feicaoId: string): void {
    removerFeicaoNoHost(this, feicaoId);
  }

  /** Seleciona uma feição; se a linha dela estiver fora da área visível da árvore, rola até ela. */
  public selecionarFeicao(
    feicaoId: string,
    acumular = false,
    intervalo = false,
    emitirEvento = false
  ): void {
    selecionarFeicaoNoHost(this, feicaoId, acumular, intervalo, emitirEvento);
    if (this.selectedFeatureIds.has(feicaoId)) this.revelarSelecao([feicaoId]);
  }

  /**
   * Substitui a seleção. Se nenhuma das feições estiver na área visível da árvore, rola até a primeira delas
   * (na ordem da árvore) e a destaca, mesmo que a lista virtual ainda não tenha criado a linha.
   */
  public selecionarFeicoes(ids: string[], emitirEvento = false): void {
    selecionarFeicoesNoHost(this, ids, emitirEvento);
    if (Array.isArray(ids)) this.revelarSelecao(ids);
  }

  /**
   * Rola a árvore até a linha da feição (centralizada, se estava fora da tela) e garante que ela esteja no DOM.
   * Com `expandir = true`, expande a camada da feição (e os grupos acima dela) se estiverem recolhidos.
   * Devolve `false` se a feição não tem linha na tela (não existe, camada recolhida sem `expandir`,
   * além do "Mostrar mais" quando a árvore não tem altura).
   */
  public rolarAteFeicao(feicaoId: string, expandir = false): boolean {
    if (!this.planoVirtual || typeof feicaoId !== 'string' || !feicaoId) return false;
    if (expandir && topoDaFeicao(this.planoVirtual, feicaoId) === null) this.expandirAteFeicao(feicaoId);
    const plano = this.planoVirtual;
    if (!plano) return false;
    const topo = topoDaFeicao(plano, feicaoId);
    if (topo === null) return false;
    const arvore = this.shadow.getElementById('ui-layer-tree-mount');
    if (!arvore) return false;
    const viewport = this.lerViewport();
    this.viewport = viewport;
    if (viewport) {
      const alvo = scrollParaRevelar(topo, plano.alturaLinha, viewport.topo, viewport.altura);
      if (alvo !== null) {
        arvore.scrollTop = alvo;
        // O navegador limita o scrollTop ao conteúdo: guarda o valor efetivo
        this.viewport = { ...viewport, topo: Number.isFinite(arvore.scrollTop) ? arvore.scrollTop : alvo };
      }
    }
    this.aplicarJanelaVirtual(false);
    return linhaPorChave(this.shadow, `F:${feicaoId}`) !== null;
  }

  /**
   * Relê a área visível da árvore e cria/remove as linhas da janela virtual na hora (a rolagem e o
   * redimensionamento já fazem isso sozinhos, no próximo quadro).
   */
  public atualizarJanelaVirtual(): void {
    this.viewport = this.lerViewport();
    this.aplicarJanelaVirtual(false);
  }

  /** @internal Expansão/recolhimento feito no lugar: cria ou remove as linhas das camadas afetadas. */
  public atualizarArvoreVirtual(reestruturar = true): void {
    this.aplicarJanelaVirtual(reestruturar);
  }

  /** @internal Chaves das linhas navegáveis por teclado, na ordem da tela (inclui as fora da janela virtual). */
  public ordemLinhasNavegaveis(): string[] | null {
    if (!this.planoVirtual || this.camadas.length === 0) return null;
    return chavesLinhasNavegaveis(this.planoVirtual.estrutura);
  }

  /** @internal Devolve a linha da chave, criando-a (rolagem até ela) se estiver fora da janela virtual. */
  public garantirLinhaRenderizada(chave: string): HTMLElement | null {
    const existente = linhaPorChave(this.shadow, chave);
    if (existente) return existente;
    if (chave.startsWith('F:')) this.rolarAteFeicao(chave.slice(2));
    return linhaPorChave(this.shadow, chave);
  }

  private revelarSelecao(ids: readonly string[]): void {
    const plano = this.planoVirtual;
    if (!plano || ids.length === 0) return;
    // A área visível em cache basta para decidir; só a rolagem efetiva relê o layout
    const viewport = this.viewport ?? this.lerViewport();
    if (!viewport) return; // sem layout não há o que rolar
    this.viewport = viewport;
    let primeiro: string | null = null;
    let menorTopo = Infinity;
    for (const id of ids) {
      const topo = topoDaFeicao(plano, id);
      if (topo === null) continue;
      if (scrollParaRevelar(topo, plano.alturaLinha, viewport.topo, viewport.altura) === null) return;
      if (topo < menorTopo) {
        menorTopo = topo;
        primeiro = id;
      }
    }
    if (primeiro !== null) {
      this.rolarAteFeicao(primeiro);
      return;
    }
    // Nenhuma selecionada tem linha (todas em camadas recolhidas): expande a camada da primeira e rola
    const existente = ids.find((id) => this.selectedFeatureIds.has(id) && posicaoDaFeicao(this.feicoes, id) >= 0);
    if (existente) this.rolarAteFeicao(existente, true);
  }

  /** Expande a camada da feição e os grupos acima dela (estado lembrado, sem evento). */
  private expandirAteFeicao(feicaoId: string): void {
    const feicao = this.feicoes[posicaoDaFeicao(this.feicoes, feicaoId)];
    if (!feicao?.layerId) return;
    const porId = new Map(this.camadas.map((c) => [c.id, c]));
    let mudou = false;
    const vistas = new Set<string>();
    for (let id: string | null | undefined = feicao.layerId; id && porId.has(id) && !vistas.has(id); id = porId.get(id)?.parentId) {
      vistas.add(id); // proteção contra ciclo de parentId
      if (!this.expandedLayers.has(id)) {
        this.expandedLayers.add(id);
        mudou = true;
      }
    }
    if (!mudou) return;
    this.salvarLembrancaEstado();
    // Chevron, aria-expanded e ícone global mudam junto: o render completo acerta tudo (caso raro)
    this.solicitarRenderizacao();
  }

  /** Lê a área visível da árvore (só leituras de layout). Sem altura não há virtualização. */
  private lerViewport(): ViewportVirtual | null {
    const arvore = this.shadow.getElementById('ui-layer-tree-mount');
    const altura = arvore ? arvore.clientHeight : this.corpoElement?.clientHeight ?? 0;
    if (!(altura > 0)) return null;
    const drawer = this.shadow.querySelector<HTMLElement>('.ui-layer-settings-drawer');
    const aviso = this.shadow.querySelector<HTMLElement>('.ui-truncate-notice');
    const alturaAviso = aviso ? aviso.offsetHeight : 0;
    return {
      topo: arvore ? arvore.scrollTop : 0,
      altura,
      alturaLinha: this.medirAlturaLinha(),
      alturaDrawer: drawer ? drawer.offsetHeight : undefined,
      // Margens do aviso (4px + 6px) não entram no offsetHeight
      alturaAviso: alturaAviso > 0 ? alturaAviso + 10 : undefined
    };
  }

  /** Altura real de uma linha (medida uma vez por densidade); antes da primeira medida, a do CSS. */
  private medirAlturaLinha(): number {
    if (this.alturaLinhaMedida !== null) return this.alturaLinhaMedida;
    const linha = this.shadow.querySelector<HTMLElement>('.ui-feat-row, .ui-layer-row');
    const medida = linha ? linha.offsetHeight : 0;
    if (medida > 0) {
      this.alturaLinhaMedida = medida;
      return medida;
    }
    return this.densidade === 'compacto' ? ALTURA_LINHA_PADRAO.compacto : ALTURA_LINHA_PADRAO.normal;
  }

  /** Rolagem e redimensionamento: relê a área visível e ajusta a janela no próximo quadro (uma vez por quadro). */
  private agendarJanelaVirtual(): void {
    if (this.quadroJanela !== null || !this.conectado) return;
    if (typeof requestAnimationFrame !== 'function') return;
    this.quadroJanela = requestAnimationFrame(() => {
      this.quadroJanela = null;
      if (!this.conectado) return;
      this.atualizarJanelaVirtual();
    });
  }

  private aplicarJanelaVirtual(reestruturar: boolean): void {
    if (!this.planoVirtual) return;
    if (this.profundidadeLote > 0) {
      if (reestruturar) {
        this.loteExigeCompleto = true;
        this.renderPendente = true;
      }
      return;
    }
    const resultado = atualizarJanelaVirtual(this, this.shadow, this.dragDropManager, this.viewport, reestruturar);
    if (!resultado.ok) {
      this.render();
      return;
    }
    this.depoisDeAtualizacaoParcial(resultado);
  }

  /** Linha com foco que saiu da janela: o foco fica na árvore (as setas continuam da linha lembrada). */
  private depoisDeAtualizacaoParcial(resultado: ResultadoParcial): void {
    if (!resultado.focoPerdido && !resultado.tabulavelRemovida) return;
    const arvore = this.shadow.getElementById('ui-layer-tree-mount');
    if (!arvore) return;
    garantirLinhaTabulavel(arvore, this.chaveLinhaFocada);
    if (resultado.focoPerdido) {
      if (!arvore.hasAttribute('tabindex')) arvore.setAttribute('tabindex', '-1');
      arvore.focus({ preventScroll: true });
    }
  }

  public limparSelecao(emitirEvento = false): void {
    limparSelecaoNoHost(this, emitirEvento);
  }

  public expandirTodas(): void {
    this.expandedLayers = new Set(this.camadas.map((l) => l.id));
    this.salvarLembrancaEstado();
    this.solicitarRenderizacao();
  }

  public colapsarTodas(): void {
    this.expandedLayers.clear();
    this.salvarLembrancaEstado();
    this.solicitarRenderizacao();
  }

  public alternarExpansao(camadaId: string): void {
    if (!camadaId) return;
    if (this.expandedLayers.has(camadaId)) {
      this.expandedLayers.delete(camadaId);
    } else {
      this.expandedLayers.add(camadaId);
    }
    this.salvarLembrancaEstado();
    this.solicitarRenderizacao();
  }

  /**
   * Tipos de bloco paramétrico registrados no app (os `nome` das definições passadas a `registrarBloco` do canvas).
   * Só feições cujo `properties.grupo_tipo` está aqui, com mestre (`grupo_papel: 'mestre'`), viram uma linha de bloco;
   * o resto continua sendo feição comum. Vazio (padrão) = sem agrupamento.
   */
  public get tiposBloco(): ReadonlySet<string> {
    return this.tiposBlocoRegistrados;
  }
  public set tiposBloco(valor: Iterable<string> | null | undefined) {
    const novo = new Set<string>();
    if (valor && typeof (valor as Iterable<string>)[Symbol.iterator] === 'function' && typeof valor !== 'string') {
      for (const t of valor) if (typeof t === 'string' && t.trim() !== '') novo.add(t);
    }
    const igual = novo.size === this.tiposBlocoRegistrados.size && [...novo].every((t) => this.tiposBlocoRegistrados.has(t));
    if (igual) return;
    this.tiposBlocoRegistrados = novo;
    this.solicitarRenderizacao();
  }

  /** @internal Projeção dos blocos com o estado atual; `null` quando não há o que agrupar. */
  public projetarBlocosAgora(): ProjecaoBlocos | null {
    return projetarBlocos(this.feicoes, {
      tipos: this.tiposBlocoRegistrados,
      expandidos: this.blocosExpandidos,
      buscaAtiva: (this.searchQuery || '').trim() !== ''
    });
  }

  /** Expande ou recolhe a linha de um bloco (`forcar` fixa o estado). Com `emitirEvento`, dispara `ui-bloco-expandido`. */
  public alternarBloco(grupoId: string, emitirEvento = false, forcar?: boolean): void {
    if (!grupoId) return;
    const expandir = forcar ?? !this.blocosExpandidos.has(grupoId);
    if (expandir === this.blocosExpandidos.has(grupoId)) return;
    if (expandir) this.blocosExpandidos.add(grupoId);
    else this.blocosExpandidos.delete(grupoId);
    this.solicitarRenderizacao();
    if (emitirEvento) {
      const mestreId = this.projecaoBlocos
        ? [...this.projecaoBlocos.info.values()].find((i) => i.papel === 'bloco' && i.grupoId === grupoId)?.mestreId
        : undefined;
      this.dispararEvento('ui-bloco-expandido', { grupoId, mestreId: mestreId ?? null, expandido: expandir });
    }
  }

  public incrementarLimiteFeicoes(camadaId: string): void {
    if (!camadaId) return;
    const atual = this.expandedFeatureLimits.get(camadaId) ?? 80;
    this.expandedFeatureLimits.set(camadaId, atual + 80);
    this.solicitarRenderizacao();
  }

  public alternarVisibilidadeTodas(emitirEvento = false): void {
    const algumaVisivel = this.camadas.some((l) => l.visible !== false);
    const novoVis = !algumaVisivel;
    this.camadas.forEach((l) => {
      l.visible = novoVis;
      if (emitirEvento) {
        this.dispararEvento('ui-camada-visibilidade', { camadaId: l.id, visivel: novoVis });
      }
    });
    this.salvarLembrancaEstado();
    this.solicitarRenderizacao();
  }

  public colapsar(emitirEvento = false): void {
    this.definirColapso(true, emitirEvento);
  }

  public expandir(emitirEvento = false): void {
    this.definirColapso(false, emitirEvento);
  }

  public alternarColapso(emitirEvento = false): void {
    this.definirColapso(!this.colapsado, emitirEvento);
  }

  private definirColapso(valor: boolean, emitirEvento: boolean): void {
    if (this.colapsado === valor) return;
    this.colapsado = valor;
    if (emitirEvento) {
      this.dispararEvento('ui-colapso-alterado', { colapsado: valor });
    }
  }

  // --- Renderização e Ciclo de Vida ---

  public solicitarRenderizacao(): void {
    if (this.profundidadeLote > 0) {
      this.renderPendente = true;
      this.loteExigeCompleto = true;
      return;
    }
    this.render();
  }

  /**
   * Caminho das mutações de feição: o DOM fica atualizado na volta da chamada, mas só as linhas afetadas são
   * refeitas quando possível. Em `emLote` vale o adiamento de sempre (uma renderização completa no fim).
   * Qualquer caso que o caminho incremental não garanta (busca, edição inline, drawer, camada fora da árvore…)
   * cai no render completo.
   */
  public solicitarAtualizacaoFeicoes(mudanca: MudancaFeicoes): void {
    if (this.profundidadeLote > 0) {
      this.renderPendente = true;
      this.loteMudanca = mesclarMudancasFeicoes(this.loteMudanca, mudanca);
      return;
    }
    this.mudancaFeicoes = mudanca;
    this.render();
  }

  /**
   * Agrupa várias mutações (`adicionarFeicao` em laço, por exemplo) em uma só atualização, ao fim de `fn`.
   * Se o lote só mexeu em feições, o DOM é atualizado por diferença (só as linhas que mudaram, dentro da janela
   * virtual); mudanças de camadas, expansão ou busca levam a um render completo.
   */
  public emLote(fn: () => void): void {
    this.profundidadeLote++;
    try {
      fn();
    } finally {
      this.profundidadeLote--;
      if (this.profundidadeLote === 0) {
        const pendente = this.renderPendente;
        const completo = this.loteExigeCompleto;
        const mudanca = this.loteMudanca;
        this.renderPendente = false;
        this.loteExigeCompleto = false;
        this.loteMudanca = null;
        if (pendente) {
          this.mudancaFeicoes = completo ? null : mudanca;
          this.render();
        }
      }
    }
  }

  public dispararEvento(nome: string, detalhe: unknown): void {
    this.dispatchEvent(
      new CustomEvent(nome, {
        detail: detalhe,
        bubbles: true,
        composed: true
      })
    );
  }

  private render(): void {
    const mudanca = this.mudancaFeicoes;
    this.mudancaFeicoes = null;
    if (!this.corpoElement) return;
    // A área visível vem da última leitura (rolagem/redimensionamento); só a primeira é lida aqui, antes das escritas
    if (!this.viewport) this.viewport = this.lerViewport();
    if (mudanca) {
      const resultado = renderizarFeicoesIncremental(this, this.shadow, this.dragDropManager, mudanca, this.viewport);
      if (resultado.ok) {
        this.depoisDeAtualizacaoParcial(resultado);
        return;
      }
    }
    renderizarPainel(this, this.shadow, this.corpoElement, this.dragDropManager, this.viewport);
    if (this.chaveLinhaFocada) {
      const arvore = this.shadow.getElementById('ui-layer-tree-mount');
      if (arvore && linhaPorChave(arvore, this.chaveLinhaFocada)) garantirLinhaTabulavel(arvore, this.chaveLinhaFocada);
    }
  }

  // --- Conexão de Eventos ---

  private conectarEventosGerais(): void {
    // Botão flutuante de expansão (persiste entre renders; o listener é limpo ao desconectar)
    this.listeners.add(this.btnExpandirFlutuante, 'click', () => this.expandir(true));
  }

  // --- Sincronização de DOM (delegada) ---

  private sincronizarCamadaAtivaDOM(): void {
    sincronizarCamadaAtivaDOM(this, this.shadow);
  }

  public sincronizarSelecaoDOM(): void {
    sincronizarSelecaoDOM(this, this.shadow);
  }

  public sincronizarSelecaoCamadasDOM(): void {
    sincronizarSelecaoCamadasDOM(this, this.shadow);
  }

  // --- Auxiliares Internos ---

  public notificarMudancaSelecao(): void {
    emitirEventosSelecao(this);
  }

  public notificarMudancaSelecaoCamadas(): void {
    emitirEventosSelecaoCamadas(this);
  }
}

export class UIPainelCamadas extends UICamadas {}
export class UILayerPanel extends UICamadas {}

// Registro oficial no CustomElementRegistry e aliases compatíveis
definirCustomElement('ui-camadas', UICamadas);
definirCustomElement('ui-painel-camadas', UIPainelCamadas);
definirCustomElement('ui-layer-panel', UILayerPanel);


