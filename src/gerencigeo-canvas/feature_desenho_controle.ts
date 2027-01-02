import L from 'leaflet';
import { focoEmCampoDeTexto, focoEmControleAcionavel } from '../core/alvo-digitavel';
import type { GeometriaFeicao, LatLonPar } from './feature_types';
import { SessaoDesenho, entradaDaAncora, type Ferramenta, type QualAlcaCaneta, type ResultadoClique } from './feature_desenho';
import type { CampoEntrada } from './feature_entrada_valores';
import {
  areaDaGeometria, comprimentoMetros, extensaoDaGeometria, fatorAltitude, formatarArea, formatarExtensao, distanciaMetros
} from './feature_metricas';
import { htmlMarcadorSnap, type ResultadoSnap, type TipoSnap } from './feature_snap';
import { CSS_POSICAO_HUD, acoplarHud, chamarSeguro, HUD_COR, type HudAcoplado, type OpcaoHud } from './feature_hud';
import { criarCamadaCurva } from './curva_leaflet';
import { PASSO_POLAR, aplicarTrava, passoDaTecla, rotuloTrava, type PassoTrava } from './feature_trava';
import { corCad, varCad } from './cores_cad';

/*
 * Camada visual das ferramentas de desenho: traduz mouse e teclado em chamadas à `SessaoDesenho`,
 * desenha a prévia, o marcador de snap, o HUD (`#cm-draw-hud`) e o resultado das medições.
 * O que fazer com a geometria pronta (criar feição, dividir, amostrar cor) fica com quem chama.
 */

export const ID_HUD_DESENHO = 'cm-draw-hud';
export const CLASSE_FERRAMENTA_ATIVA = 'cad-ferramenta-ativa';
const PANE = 'cad-desenho';
const COR = varCad('desenho');
/** Cliques a menos que isto de distância (px) e de tempo (ms) do anterior são o 2º clique de um duplo clique. */
const REPETICAO_PX = 4;
const REPETICAO_MS = 450;
/** Distância (px) do clique ao primeiro vértice para fechar a figura. */
const FECHAR_PX = 10;
/** Distância (px) do clique a uma alça/âncora da caneta para pegá-la em vez de criar outra âncora. */
const PEGAR_PX = 8;
const AVISO_MS = 2500;

export interface InfoMedicao {
  tipo: 'distancia' | 'area';
  pontos: LatLonPar[];
  comprimentoM: number;
  areaM2?: number;
  perimetroM?: number;
}

/**
 * Estado da entrada de valores digitados (comprimento, ângulo, largura, raio...) da figura em andamento. Quem quiser
 * desenhar o campo (modal, caixinha junto do cursor) usa `posicaoPx` (px do container do mapa) e devolve os valores com
 * `definirValores`/`confirmarValores` do controle.
 */
export interface EstadoEntradaValores {
  ferramenta: Ferramenta;
  /** Campos digitáveis agora; vazio = nada a digitar (ferramenta sem entrada numérica ou ainda sem o primeiro ponto). */
  campos: CampoEntrada[];
  /** Ponto de partida das medidas (último vértice, centro ou 1º canto). */
  ancora: LatLonPar | null;
  /** Posição efetiva do próximo ponto (já com os valores digitados). */
  cursor: LatLonPar | null;
  /** O `cursor` em px no container do mapa, para posicionar um campo junto dele. */
  posicaoPx: { x: number; y: number } | null;
  /** Há valor digitado travando o próximo ponto. */
  ativa: boolean;
}

export interface DependenciasDesenho {
  map: L.Map;
  buscarSnap: (coord: LatLonPar, referencia?: LatLonPar) => ResultadoSnap | null;
  snapAtivo: () => boolean;
  /** Passo da trava de direção (orto/polar) em graus; `null` ou ausente = livre. */
  travaAngular?: () => PassoTrava;
  /** F8/F10 com a ferramenta ativa. */
  aoTravaAngular?: (passo: PassoTrava) => void;
  /** Geometria pronta de uma ferramenta de criação/divisão (`texto` vem do campo de entrada). */
  aoGeometria: (ferramenta: Ferramenta, geometria: GeometriaFeicao) => void;
  aoMedir: (info: InfoMedicao) => void;
  /** Clique do conta-gotas, na coordenada (já com snap, se ligado). */
  aoAmostrar: (coord: LatLonPar, evento: MouseEvent | undefined) => void;
  /** Ferramenta desativada (Esc sem nada em andamento, troca de ferramenta ou `desativar`). */
  aoDesativar: (ferramenta: Ferramenta) => void;
  /**
   * Clique da ferramenta texto, antes do campo inline. Devolver `true` significa que o consumidor assumiu a entrada
   * do texto (ex.: abriu um modal) e o campo inline não deve aparecer.
   */
  aoSolicitarTexto?: (coord: LatLonPar) => boolean;
  /** A cada mudança da figura em andamento enquanto há campos digitáveis (e uma vez, vazio, quando deixam de existir). */
  aoEntradaValores?: (estado: EstadoEntradaValores) => void;
  /**
   * O usuário começou a digitar um número (tecla de dígito) numa ferramenta com campos. Devolver `true` significa que o
   * consumidor assumiu a entrada (modal próprio, campo junto do cursor): o painel padrão do HUD não abre e o consumidor
   * chama `definirValores`/`confirmarValores`/`cancelarEntrada`.
   */
  aoSolicitarEntrada?: (estado: EstadoEntradaValores, primeiraTecla: string) => boolean;
  /**
   * Barra da ferramenta (`#cm-draw-hud`): `'padrao'` (omitido) = a do kit; `'nenhum'` = sem barra; função = UI própria,
   * que recebe o controle e chama `concluir`, `desativar`, `desfazerVertice`...
   */
  hud?: OpcaoHud<ControleDesenho>;
  /** A cada mudança do que a barra mostra (ferramenta, nós, medida), com ou sem barra; `ativo: false` ao desligar. */
  aoEstado?: (estado: EstadoDesenho) => void;
  /** Mensagem curta para o usuário (recusas, pontos de menos). Sem isto, só a barra padrão a mostra. */
  aoAviso?: (texto: string) => void;
  /** Altitude elipsoidal de referência (m) aplicada às medições e ao HUD de desenho. */
  altitudeM?: () => number;
}

/** O que a barra de desenho mostra, para quem desenha a própria UI. */
export interface EstadoDesenho {
  ativo: boolean;
  ferramenta: Ferramenta | null;
  /** Nome da ferramenta para exibição (ex.: "Polígono"). */
  nome: string;
  dica: string;
  /** Vértices/âncoras já colocados. */
  nos: number;
  /** Texto de medida pronto (área, perímetro, extensão ou raio) da figura em andamento. */
  medida: string;
  /** A ferramenta é de clicar vários pontos (linha, polígono, régua...): "Concluir" faz sentido. */
  sequencial: boolean;
  /** Já há pontos suficientes para concluir. */
  podeConcluir: boolean;
  /** Trava de direção ligada ("Orto", "Polar 45°") ou vazio. */
  trava: string;
}

const ESTADO_DESENHO_INATIVO: EstadoDesenho = Object.freeze({
  ativo: false, ferramenta: null, nome: '', dica: '', nos: 0, medida: '', sequencial: false, podeConcluir: false, trava: ''
});

const NOME: Record<Ferramenta, string> = {
  ponto: 'Ponto', linha: 'Linha', poligono: 'Polígono', retangulo: 'Retângulo', elipse: 'Elipse',
  'poligono-regular': 'Polígono regular (hexágono)', estrela: 'Estrela', circulo: 'Círculo',
  texto: 'Texto', caneta: 'Caneta (Bézier)', 'medir-distancia': 'Medir distância', 'medir-area': 'Medir área',
  dividir: 'Dividir polígono', offset: 'Offset', 'selecao-laco': 'Seleção por laço', 'conta-gotas': 'Conta-gotas', girar: 'Girar', escalar: 'Escalar', espelhar: 'Espelhar', aparar: 'Aparar', estender: 'Estender', concordar: 'Concordância', chanfrar: 'Chanfro', matriz: 'Matriz', 'matriz-polar': 'Matriz polar', hachura: 'Hachura',
  mover: 'Mover', cota: 'Cota alinhada', 'cota-linear': 'Cota linear', 'cota-angular': 'Cota angular'
};

const DICA: Record<Ferramenta, string> = {
  ponto: 'Clique para colocar', linha: 'Clique nos vértices · Enter ou duplo clique conclui', poligono: 'Clique nos vértices · Enter ou duplo clique conclui',
  retangulo: 'Clique nos dois cantos', elipse: 'Clique no centro e depois no canto da caixa',
  'poligono-regular': 'Clique no centro e depois num vértice', estrela: 'Clique no centro e depois numa ponta',
  circulo: 'Clique no centro e depois num ponto da borda', texto: 'Clique onde o texto vai',
  caneta: 'Clique = reta · arraste = curva · arraste as alças já colocadas para ajustar (Shift solta a simetria) · Enter conclui · 1º ponto fecha', 'medir-distancia': 'Clique nos pontos · Enter conclui',
  'medir-area': 'Clique nos vértices · Enter conclui', dividir: 'Desenhe a linha de corte · Enter aplica', offset: 'Clique no objeto e depois do lado do offset',
  'selecao-laco': 'Desenhe o laço · Enter ou 1º ponto fecha e seleciona',
  'conta-gotas': 'Clique numa feição para copiar o estilo',
  mover: 'Clique na referência e depois no destino · Shift trava a direção · Esc cancela',
  girar: 'Clique no centro, na referência e no destino · Shift trava em 45°', escalar: 'Clique no centro, na referência e no destino',
  espelhar: 'Clique em dois pontos do eixo · Ctrl no segundo mantém o original',
  aparar: 'Clique no trecho a apagar · Esc encerra', estender: 'Clique perto da ponta a prolongar · Esc encerra',
  concordar: 'Clique nos dois lados do canto · Esc encerra', chanfrar: 'Clique nos dois lados do canto · Esc encerra',
  matriz: 'Ajuste a grade e clique no mapa para criar', 'matriz-polar': 'Ajuste a quantidade e clique no centro', hachura: 'Clique num polígono ou círculo · Shift tira',
  cota: 'Clique em dois pontos e depois na posição da cota', 'cota-linear': 'Clique em dois pontos e depois na posição da cota',
  'cota-angular': 'Clique no vértice, nos dois lados e na posição do arco'
};

export class ControleDesenho {
  private sessao: SessaoDesenho | null = null;
  private fechar = false;
  private grupo: L.LayerGroup | null = null;
  private previa: L.Layer | null = null;
  private marcas: L.LayerGroup | null = null;
  private medicao: L.LayerGroup | null = null;
  private marcadorSnap: L.Marker | null = null;
  private ultimoTipoSnap: TipoSnap | null = null;
  /** Barra padrão do kit (`null` com `hud: 'nenhum'` ou UI própria). */
  private hud: HTMLElement | null = null;
  private hudAcoplado: HudAcoplado | null = null;
  private medidaAtual = '';
  private campoTexto: HTMLInputElement | null = null;
  /** Caneta: alça que o mouse está puxando (a da âncora recém-colocada ou uma já existente). */
  private arrastando: { i: number; qual: QualAlcaCaneta } | null = null;
  private ultimoClique: { x: number; y: number; t: number } | null = null;
  private avisoTimer: ReturnType<typeof setTimeout> | null = null;
  private rafId: number | null = null;
  /** Painel padrão de valores no HUD (só existe depois que o usuário digita um número e o consumidor não assume). */
  private painelEntrada: HTMLElement | null = null;
  private nosDoPainel = 0;
  private emitiuEntrada = false;
  private emitindoEntrada = false;

  constructor(private dep: DependenciasDesenho) {}

  public get ferramenta(): Ferramenta | null {
    return this.sessao?.ferramenta ?? null;
  }

  public get ativo(): boolean {
    return this.sessao !== null;
  }

  /** Vértices/âncoras já colocados na figura em andamento. */
  public get nos(): number {
    return this.sessao?.nos ?? 0;
  }

  /** Desfaz o último vértice (mesmo que Backspace/Ctrl+Z). */
  public desfazerVertice(): boolean {
    if (!this.sessao?.desfazer()) return false;
    this.atualizar();
    return true;
  }

  /** Liga uma ferramenta (troca a anterior). `fechar` faz a caneta gerar polígono em vez de linha. */
  public ativar(ferramenta: Ferramenta, opcoes: { fechar?: boolean } = {}): void {
    const anterior = this.sessao?.ferramenta;
    this.desligar();
    if (anterior) this.dep.aoDesativar(anterior);
    this.limparMedicao();

    const map = this.dep.map;
    this.fechar = !!opcoes.fechar;
    this.sessao = new SessaoDesenho(ferramenta, this.fechar);
    if (!map.getPane(PANE)) map.createPane(PANE).style.zIndex = '8500';
    this.grupo = L.layerGroup().addTo(map);
    this.marcas = L.layerGroup().addTo(this.grupo);

    const c = map.getContainer();
    c.classList.add(CLASSE_FERRAMENTA_ATIVA);
    c.style.cursor = ferramenta === 'conta-gotas' ? 'copy' : 'crosshair';
    map.on('click', this.aoClicar);
    map.on('dblclick', this.aoDuploClique);
    map.on('mousemove', this.aoMover);
    map.on('mousedown', this.aoPressionar);
    // na window (e não no mapa): soltar o botão fora do mapa também termina o arraste da alça
    window.addEventListener('mouseup', this.aoSoltar);
    window.addEventListener('keydown', this.aoTecla);
    this.montarHud();
    this.atualizar();
  }

  /** Desliga a ferramenta ativa (idempotente). A medição pronta continua na tela. */
  public desativar(): void {
    const f = this.sessao?.ferramenta;
    if (!f) return;
    this.desligar();
    this.dep.aoDesativar(f);
  }

  public limparMedicao(): void {
    this.medicao?.remove();
    this.medicao = null;
  }

  private desligar(): void {
    this.cancelarAtualizacaoAgendada();
    const map = this.dep.map;
    map.off('click', this.aoClicar);
    map.off('dblclick', this.aoDuploClique);
    map.off('mousemove', this.aoMover);
    map.off('mousedown', this.aoPressionar);
    window.removeEventListener('mouseup', this.aoSoltar);
    window.removeEventListener('keydown', this.aoTecla);
    const c = map.getContainer();
    c.classList.remove(CLASSE_FERRAMENTA_ATIVA);
    c.style.cursor = '';
    this.grupo?.remove();
    this.grupo = null;
    this.previa = null;
    this.marcas = null;
    this.marcadorSnap = null;
    this.ultimoTipoSnap = null;
    if (this.avisoTimer) clearTimeout(this.avisoTimer);
    this.avisoTimer = null;
    this.hudAcoplado?.remover();
    this.hudAcoplado = null;
    this.hud = null;
    this.medidaAtual = '';
    if (this.sessao) chamarSeguro(this.dep.aoEstado, ESTADO_DESENHO_INATIVO);
    this.campoTexto = null;
    this.painelEntrada = null;
    this.emitiuEntrada = false;
    this.sessao = null;
    this.arrastando = null;
    this.ultimoClique = null;
  }

  // ---- entrada ----

  private coordenada(e: L.LeafletMouseEvent): LatLonPar {
    const bruta: LatLonPar = [e.latlng.lat, e.latlng.lng];
    if (!this.dep.snapAtivo()) {
      this.esconderSnap();
      return this.travar(bruta, e);
    }
    const s = this.dep.buscarSnap(bruta, this.sessao?.ancoraEntrada ?? undefined);
    if (s) {
      this.mostrarSnap(s.coordenada, s.tipo);
      return s.coordenada;
    }
    this.esconderSnap();
    return this.travar(bruta, e);
  }

  /** Orto/polar (ou Shift) no ponto livre, só onde a ferramenta mede ângulo; o snap tem prioridade. */
  private travar(bruta: LatLonPar, e: L.LeafletMouseEvent): LatLonPar {
    const s = this.sessao;
    if (!s || this.arrastando) return bruta;
    const passo = this.dep.travaAngular?.() ?? (e.originalEvent?.shiftKey ? PASSO_POLAR : null);
    if (passo === null || !s.camposEntrada().some((c) => c.id === 'angulo')) return bruta;
    return aplicarTrava(s.ancoraEntrada, bruta, passo);
  }

  private repetido(e: L.LeafletMouseEvent): boolean {
    const u = this.ultimoClique;
    const agora = Date.now();
    const p = e.containerPoint;
    const igual = !!u && Math.hypot(u.x - p.x, u.y - p.y) <= REPETICAO_PX && agora - u.t <= REPETICAO_MS;
    this.ultimoClique = { x: p.x, y: p.y, t: agora };
    return igual;
  }

  private aoClicar = (e: L.LeafletMouseEvent): void => {
    const s = this.sessao;
    if (!s || s.ferramenta === 'caneta' || this.campoTexto) return;
    if (e.originalEvent?.button !== undefined && e.originalEvent.button !== 0) return;
    const coord = this.coordenada(e);

    if (s.ferramenta === 'conta-gotas') {
      this.dep.aoAmostrar(coord, e.originalEvent);
      return;
    }
    if (s.ehSequencial && this.repetido(e)) return;
    if (this.fechaNoPrimeiroVertice(e)) return;

    const r = s.clicar(coord);
    if (r.concluida) {
      if (r.concluida.tipo === 'Text') this.pedirTexto(r.concluida.coordenada);
      else this.finalizar(r.concluida);
      return;
    }
    this.atualizar();
    if (r.aviso) this.avisar(r.aviso);
  };

  /** Com 3+ vértices, um clique perto do primeiro fecha a figura em polígono. */
  private fechaNoPrimeiroVertice(e: L.LeafletMouseEvent): boolean {
    const s = this.sessao;
    const primeiro = s?.primeiro;
    if (!s || !primeiro || !s.fechaNoPrimeiro) return false;
    const a = this.dep.map.latLngToContainerPoint(primeiro);
    if (Math.hypot(a.x - e.containerPoint.x, a.y - e.containerPoint.y) > FECHAR_PX) return false;
    const g = s.concluirFechando();
    if (g) this.finalizar(g);
    return !!g;
  }

  /** Alça ou âncora da caneta sob o ponteiro (alças primeiro, da última âncora para a primeira). */
  private alcaSobOPonteiro(e: L.LeafletMouseEvent): { i: number; qual: QualAlcaCaneta } | null {
    const s = this.sessao;
    if (!s) return null;
    const map = this.dep.map;
    const perto = (c: LatLonPar): boolean => {
      const p = map.latLngToContainerPoint(c);
      return Math.hypot(p.x - e.containerPoint.x, p.y - e.containerPoint.y) <= PEGAR_PX;
    };
    for (let i = s.ancoras.length - 1; i >= 0; i--) {
      const a = s.ancoras[i];
      if (a.alca && perto(a.alca)) return { i, qual: 'saida' };
      const entrada = entradaDaAncora(a);
      if (entrada && perto(entrada)) return { i, qual: 'entrada' };
    }
    for (let i = s.ancoras.length - 1; i >= 0; i--) {
      if (perto(s.ancoras[i].ponto)) return { i, qual: 'saida' }; // puxar de uma âncora cria/ajusta a curva dela
    }
    return null;
  }

  private aoPressionar = (e: L.LeafletMouseEvent): void => {
    const s = this.sessao;
    if (!s || s.ferramenta !== 'caneta' || e.originalEvent?.button !== 0) return;
    if (this.repetido(e)) return; // 2º clique de um duplo clique: o dblclick conclui
    if (this.fechaNoPrimeiroVertice(e)) return;
    const pegou = this.alcaSobOPonteiro(e);
    if (pegou) {
      this.arrastando = pegou;
      return;
    }
    s.clicar(this.coordenada(e));
    this.arrastando = { i: s.ancoras.length - 1, qual: 'saida' };
    this.atualizar();
  };

  private aoSoltar = (): void => {
    this.arrastando = null;
  };

  private aoMover = (e: L.LeafletMouseEvent): void => {
    const s = this.sessao;
    if (!s) return;
    const coord = this.coordenada(e);
    s.mover(coord);
    if (this.arrastando) s.moverAlcaDaAncora(this.arrastando.i, this.arrastando.qual, coord, !e.originalEvent?.shiftKey);
    else if (s.ferramenta === 'caneta') this.dep.map.getContainer().style.cursor = this.alcaSobOPonteiro(e) ? 'move' : 'crosshair';
    this.agendarAtualizacao();
  };

  private agendarAtualizacao(): void {
    if (this.rafId !== null) return;
    if (typeof requestAnimationFrame !== 'function') {
      this.atualizar();
      return;
    }
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.atualizar();
    });
  }

  private cancelarAtualizacaoAgendada(): void {
    if (this.rafId === null) return;
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.rafId);
    this.rafId = null;
  }

  private aoDuploClique = (): void => {
    this.concluir();
  };

  private aoTecla = (e: KeyboardEvent): void => {
    const s = this.sessao;
    if (!s) return;
    const digitando = focoEmCampoDeTexto(e);
    if (e.key === 'Escape') {
      if (digitando && !this.campoTexto) return;
      if (this.campoTexto) this.cancelarTexto();
      else if (this.painelEntrada || s.temValores) this.cancelarEntrada();
      else if (s.nos > 0) this.reiniciar();
      else this.desativar();
      e.preventDefault();
      return;
    }
    const trava = passoDaTecla(e.key, this.dep.travaAngular?.() ?? null);
    if (trava !== undefined && this.dep.aoTravaAngular) {
      this.dep.aoTravaAngular(trava);
      e.preventDefault();
      return;
    }
    if (digitando) return;
    if (!this.campoTexto && !e.ctrlKey && !e.metaKey && !e.altKey && /^[0-9.,-]$/.test(e.key) && s.camposEntrada().length > 0) {
      this.solicitarEntrada(e.key);
      e.preventDefault();
      return;
    }
    if (e.key === 'Enter') {
      // com o foco num botão (barra de ferramentas, "Sair" do HUD), o Enter é do botão
      if (focoEmControleAcionavel(e)) return;
      if (s.temValores) this.confirmarValores();
      else this.concluir();
      e.preventDefault();
    } else if (e.key === 'Backspace' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z')) {
      if (s.desfazer()) this.atualizar();
      e.preventDefault();
    }
  };

  // ---- conclusão ----

  /** Fecha a ferramenta sequencial em andamento (Enter, duplo clique ou botão Concluir). */
  public concluir(): void {
    const s = this.sessao;
    if (!s) return;
    const g = s.concluir();
    if (g) this.finalizar(g);
    else if (s.ehSequencial && s.nos > 0 && !s.podeConcluir) this.avisar(`Faltam ${s.minimo - s.nos} ponto(s): mínimo de ${s.minimo}.`);
  }

  /** Mensagem curta no HUD (recusas, pontos de menos), que some sozinha. */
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

  /**
   * Botão direito com a ferramenta ativa: conclui se já dá figura; senão desfaz o último vértice;
   * sem nada em andamento, desliga a ferramenta (mesmo roteiro do antigo MapEngine).
   */
  public botaoDireito(): void {
    const s = this.sessao;
    if (!s) return;
    if (this.campoTexto) {
      this.cancelarTexto();
      return;
    }
    if (s.podeConcluir) this.concluir();
    else if (s.nos > 0 && s.desfazer()) this.atualizar();
    else this.desativar();
  }

  private reiniciar(): void {
    const f = this.sessao?.ferramenta;
    if (!f) return;
    this.fecharPainelEntrada();
    this.sessao = new SessaoDesenho(f, this.fechar);
    this.ultimoClique = null;
    this.arrastando = null;
    this.atualizar();
  }

  private finalizar(g: GeometriaFeicao): void {
    const f = this.sessao!.ferramenta;
    const medicao = f === 'medir-distancia' || f === 'medir-area' ? this.mostrarMedicao(g, f) : null;
    // começa outra sessão da mesma ferramenta ANTES de avisar: quem escuta pode desativar ou trocar de ferramenta,
    // e nada do que roda depois pode ressuscitar a sessão
    this.fecharPainelEntrada();
    this.sessao = new SessaoDesenho(f, this.fechar);
    this.ultimoClique = null;
    this.atualizar();
    if (medicao) this.dep.aoMedir(medicao);
    this.dep.aoGeometria(f, g);
  }

  // ---- texto ----

  private pedirTexto(coord: LatLonPar): void {
    if (!this.hud) return;
    if (this.dep.aoSolicitarTexto?.(coord)) return; // o consumidor cuida da entrada (modal próprio)
    if (!this.hud) return; // ... e pode ter desativado a ferramenta no evento
    const campo = document.createElement('input');
    campo.type = 'text';
    campo.placeholder = 'Texto…';
    campo.style.cssText = `padding:3px 6px;border-radius:4px;border:1px solid ${HUD_COR.borda};background:${HUD_COR.campo};color:${HUD_COR.texto};min-width:160px`;
    campo.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter') {
        const texto = campo.value.trim();
        this.cancelarTexto();
        if (texto) this.finalizar({ tipo: 'Text', coordenada: coord, texto });
      } else if (ev.key === 'Escape') {
        this.cancelarTexto();
      }
    });
    this.campoTexto = campo;
    this.hud.insertBefore(campo, this.hud.querySelector('[data-campo="dica"]'));
    campo.focus();
  }

  private cancelarTexto(): void {
    this.campoTexto?.remove();
    this.campoTexto = null;
  }

  // ---- desenho ----

  private atualizar(): void {
    this.cancelarAtualizacaoAgendada();
    const s = this.sessao;
    if (!s || !this.grupo || !this.marcas) return;

    if (this.previa) {
      this.grupo.removeLayer(this.previa);
      this.previa = null;
    }
    const g = s.previa();
    if (g) {
      this.previa = this.desenharGeometria(g, true);
      this.grupo.addLayer(this.previa);
    }
    this.marcas.clearLayers();
    const cor = corCad(this.dep.map, 'desenho');
    const marcados = s.ferramenta === 'caneta' ? s.ancoras.map((a) => a.ponto) : s.pontos;
    // caneta: mostra as alças (linha entre a de entrada e a de saída) para o usuário ver o que está curvando
    if (s.ferramenta === 'caneta') {
      for (const a of s.ancoras) {
        const entrada = entradaDaAncora(a);
        if (!a.alca || !entrada) continue;
        this.marcas.addLayer(L.polyline([entrada, a.ponto, a.alca], { pane: PANE, color: cor, weight: 1, opacity: 0.8, interactive: false }));
        for (const alca of [entrada, a.alca]) {
          this.marcas.addLayer(L.circleMarker(alca, { pane: PANE, radius: 4, color: cor, weight: 1.5, fillColor: '#fff', fillOpacity: 1, interactive: false }));
        }
      }
    }
    for (const p of marcados) {
      this.marcas.addLayer(L.circleMarker(p, { pane: PANE, radius: 4, color: '#111', weight: 1, fillColor: cor, fillOpacity: 1, interactive: false }));
    }
    this.atualizarHud(g);
    this.atualizarEntrada();
  }

  // ---- valores digitados ----

  /** Campos digitáveis agora (vazio sem ferramenta, sem o primeiro ponto ou em ferramenta sem entrada numérica). */
  public camposEntrada(): CampoEntrada[] {
    return this.sessao?.camposEntrada() ?? [];
  }

  public estadoEntrada(): EstadoEntradaValores | null {
    const s = this.sessao;
    if (!s) return null;
    const cursor = s.cursor;
    let posicaoPx: EstadoEntradaValores['posicaoPx'] = null;
    if (cursor) {
      const p = this.dep.map.latLngToContainerPoint(cursor);
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) posicaoPx = { x: p.x, y: p.y };
    }
    return { ferramenta: s.ferramenta, campos: s.camposEntrada(), ancora: s.ancoraEntrada, cursor, posicaoPx, ativa: s.temValores };
  }

  /** Trava valores no próximo ponto (merge; `null` solta o campo). Devolve os campos já atualizados. */
  public definirValores(valores: unknown): CampoEntrada[] {
    const s = this.sessao;
    if (!s) return [];
    const campos = s.definirValores(valores);
    this.atualizar();
    return campos;
  }

  /** Coloca o ponto dos valores digitados. Devolve se algo foi colocado (ponto novo ou figura pronta). */
  public confirmarValores(): boolean {
    const s = this.sessao;
    if (!s || s.camposEntrada().length === 0) return false;
    const antes = s.nos;
    const r = s.confirmarValores();
    this.aplicarResultado(r);
    return !!r.concluida || this.sessao !== s || s.nos !== antes;
  }

  /** Solta os valores digitados e fecha o painel padrão, se aberto. A figura em andamento continua. */
  public cancelarEntrada(): void {
    this.fecharPainelEntrada();
    this.sessao?.limparValores();
    this.atualizar();
  }

  private solicitarEntrada(tecla: string): void {
    const estado = this.estadoEntrada();
    if (!estado || estado.campos.length === 0) return;
    if (this.painelEntrada) {
      this.painelEntrada.querySelector('input')?.focus();
      return;
    }
    let assumiu = false;
    try {
      assumiu = this.dep.aoSolicitarEntrada?.(estado, tecla) === true;
    } catch {
      assumiu = false;
    }
    if (assumiu || !this.sessao) return;
    this.abrirPainelEntrada(tecla);
  }

  private abrirPainelEntrada(tecla: string): void {
    const s = this.sessao;
    if (!s || !this.hud) return;
    const painel = document.createElement('span');
    painel.dataset.campo = 'entrada';
    painel.style.cssText = 'display:inline-flex;gap:8px;align-items:center';
    for (const c of s.camposEntrada()) {
      const rotulo = document.createElement('label');
      rotulo.style.cssText = 'display:inline-flex;gap:4px;align-items:center';
      rotulo.append(`${c.rotulo} (${c.unidade})`);
      const campo = document.createElement('input');
      campo.type = 'text';
      campo.inputMode = 'decimal';
      campo.size = 7;
      campo.dataset.id = c.id;
      campo.style.cssText = `padding:2px 4px;border-radius:4px;border:1px solid ${HUD_COR.borda};background:${HUD_COR.campo};color:${HUD_COR.texto};width:70px`;
      campo.addEventListener('keydown', (ev) => {
        ev.stopPropagation(); // nada do que se digita aqui é atalho da ferramenta
        if (ev.key === 'Enter') {
          this.confirmarValores();
          ev.preventDefault();
        } else if (ev.key === 'Escape') {
          this.cancelarEntrada();
          ev.preventDefault();
        }
      });
      campo.addEventListener('input', () => this.lerPainelEntrada());
      rotulo.append(campo);
      painel.append(rotulo);
    }
    this.hud.insertBefore(painel, this.hud.querySelector('[data-campo="dica"]'));
    this.painelEntrada = painel;
    this.nosDoPainel = s.nos;
    const primeiro = painel.querySelector('input');
    if (primeiro) {
      primeiro.value = tecla;
      primeiro.focus();
      this.lerPainelEntrada();
    }
  }

  /** Passa o que está nos campos do painel para a sessão (vazio ou inválido solta o campo). */
  private lerPainelEntrada(): void {
    if (!this.painelEntrada) return;
    const valores: Record<string, number | null> = {};
    this.painelEntrada.querySelectorAll('input').forEach((campo) => {
      const txt = campo.value.trim().replace(',', '.');
      const n = txt === '' ? NaN : Number(txt);
      valores[campo.dataset.id ?? ''] = Number.isFinite(n) ? n : null;
    });
    this.definirValores(valores);
  }

  private fecharPainelEntrada(): void {
    this.painelEntrada?.remove();
    this.painelEntrada = null;
  }

  /** Avisa o consumidor e mantém o painel padrão em dia com o cursor (campos não digitados mostram o valor medido). */
  private atualizarEntrada(): void {
    const s = this.sessao;
    if (!s) return;
    if (this.painelEntrada && s.nos !== this.nosDoPainel) this.fecharPainelEntrada();
    const painel = this.painelEntrada;
    const notificar = this.dep.aoEntradaValores && !this.emitindoEntrada;
    if (!painel && !notificar) return;
    const estado = this.estadoEntrada();
    if (!estado) return;
    if (painel) {
      for (const c of estado.campos) {
        const campo = painel.querySelector<HTMLInputElement>(`input[data-id="${c.id}"]`);
        if (!campo || c.fixo || campo === document.activeElement) continue;
        campo.placeholder = c.valor === null ? '' : String(Number(c.valor.toFixed(3)));
      }
    }
    const tem = estado.campos.length > 0;
    if (!notificar || (!tem && !this.emitiuEntrada)) return;
    this.emitiuEntrada = tem;
    this.emitindoEntrada = true; // o consumidor pode chamar definirValores dentro do aviso: sem recursão
    try {
      this.dep.aoEntradaValores?.(estado);
    } catch {
      /* um ouvinte com defeito não derruba o desenho */
    } finally {
      this.emitindoEntrada = false;
    }
  }

  private desenharGeometria(g: GeometriaFeicao, provisoria: boolean): L.Layer {
    const cor = corCad(this.dep.map, 'desenho');
    const estilo: L.PathOptions = {
      pane: PANE, color: cor, weight: 2, dashArray: provisoria ? '6 4' : undefined,
      fillColor: cor, fillOpacity: 0.15, interactive: false
    };
    const curva = criarCamadaCurva(g, estilo);
    if (curva) return curva;
    if (g.tipo === 'Polygon') return L.polygon(g.aneis, estilo);
    if (g.tipo === 'Circle') return L.circle(g.centro, { ...estilo, radius: g.raioMetros });
    if (g.tipo === 'LineString') return L.polyline(g.coordenadas, estilo);
    const c = g.tipo === 'Point' ? g.coordenada : (g as { coordenada: LatLonPar }).coordenada;
    return L.circleMarker(c, { ...estilo, radius: 5 });
  }

  // ---- medição ----

  /** Desenha a medição pronta e devolve o resumo; quem chama avisa o consumidor (depois de a sessão estar estável). */
  private mostrarMedicao(g: GeometriaFeicao, f: Ferramenta): InfoMedicao {
    this.limparMedicao();
    const grupo = L.layerGroup().addTo(this.dep.map);
    this.medicao = grupo;
    grupo.addLayer(this.desenharGeometria(g, false));

    const pts = g.tipo === 'Polygon' ? g.aneis[0] : g.tipo === 'LineString' ? g.coordenadas : [];
    const fechado = g.tipo === 'Polygon';
    const rotulo = (pos: LatLonPar, texto: string): void => {
      const div = document.createElement('div');
      div.textContent = texto;
      div.style.cssText = `white-space:nowrap;font:600 11px sans-serif;color:${HUD_COR.texto};background:${HUD_COR.superficie};padding:1px 5px;border-radius:3px;transform:translate(-50%,-50%)`;
      grupo.addLayer(L.marker(pos, {
        pane: PANE, interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'custom-leaflet-marker', iconSize: undefined, html: div })
      }));
    };
    const alt = this.dep.altitudeM?.() ?? 0;
    const total = fechado ? pts.length : pts.length - 1;
    for (let i = 0; i < total; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      rotulo([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], formatarExtensao(distanciaMetros(a, b, alt)));
    }

    const info: InfoMedicao = {
      tipo: f === 'medir-area' ? 'area' : 'distancia',
      pontos: pts,
      comprimentoM: comprimentoMetros(pts, false, alt)
    };
    if (g.tipo === 'Polygon') {
      info.areaM2 = areaDaGeometria(g, undefined, alt) ?? 0;
      info.perimetroM = extensaoDaGeometria(g, undefined, alt) ?? 0;
    } else if (f === 'medir-distancia' && pts.length >= 3) {
      // régua com 3+ pontos: também a área e o perímetro do contorno fechado (sem criar feição)
      const contorno: GeometriaFeicao = { tipo: 'Polygon', aneis: [pts] };
      info.areaM2 = areaDaGeometria(contorno, undefined, alt) ?? 0;
      info.perimetroM = extensaoDaGeometria(contorno, undefined, alt) ?? 0;
    }
    return info;
  }

  // ---- snap visual ----

  private mostrarSnap(coord: LatLonPar, tipo: TipoSnap = 'vertice'): void {
    if (!this.grupo) return;
    if (!this.marcadorSnap) {
      this.ultimoTipoSnap = tipo;
      this.marcadorSnap = L.marker(coord, {
        pane: PANE, interactive: false, keyboard: false,
        icon: L.divIcon({
          className: 'custom-leaflet-marker cm-snap', iconSize: [18, 18],
          html: htmlMarcadorSnap(tipo)
        })
      }).addTo(this.grupo);
    } else {
      this.marcadorSnap.setLatLng(coord);
      if (this.ultimoTipoSnap !== tipo) {
        this.ultimoTipoSnap = tipo;
        this.marcadorSnap.setIcon(L.divIcon({
          className: 'custom-leaflet-marker cm-snap', iconSize: [18, 18],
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

  /** O que a barra mostra agora (ferramenta, nós, medida). Inativo sem ferramenta. */
  public get estado(): EstadoDesenho {
    const s = this.sessao;
    if (!s) return ESTADO_DESENHO_INATIVO;
    return {
      ativo: true,
      ferramenta: s.ferramenta,
      nome: NOME[s.ferramenta],
      dica: DICA[s.ferramenta],
      nos: s.nos,
      medida: this.medidaAtual,
      sequencial: s.ehSequencial,
      podeConcluir: s.podeConcluir,
      trava: rotuloTrava(this.dep.travaAngular?.() ?? null)
    };
  }

  /** Acopla a barra conforme `dep.hud`: padrão do kit, nenhuma ou a UI do consumidor. */
  private montarHud(): void {
    if (!this.sessao) return;
    this.hudAcoplado?.remover();
    const acoplado = acoplarHud(this.dep.hud, this, this.dep.map.getContainer(), () => this.criarHudPadrao(), (el) => { L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el); });
    this.hudAcoplado = acoplado;
    this.hud = acoplado.padrao;
  }

  private criarHudPadrao(): HTMLElement {
    const s = this.sessao!;
    const hud = document.createElement('div');
    hud.id = ID_HUD_DESENHO;
    hud.style.cssText =
      CSS_POSICAO_HUD + 'gap:10px;align-items:center;' +
      `padding:6px 12px;border-radius:8px;background:${HUD_COR.superficie};color:${HUD_COR.texto};font:12px var(--ui-fonte-base,sans-serif);` +
      `border:1px solid ${HUD_COR.borda};pointer-events:auto`;
    const campo = (n: string): HTMLElement => {
      const e = document.createElement('span');
      e.dataset.campo = n;
      return e;
    };
    const titulo = document.createElement('strong');
    titulo.textContent = NOME[s.ferramenta];
    const dica = campo('dica');
    dica.style.opacity = '.7';
    dica.textContent = DICA[s.ferramenta];
    const botao = (rotulo: string, acao: () => void, destaque = false): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = rotulo;
      b.style.cssText = `padding:3px 10px;border-radius:4px;border:1px solid ${destaque ? COR : HUD_COR.borda};background:${destaque ? COR : 'transparent'};color:${destaque ? '#111' : HUD_COR.texto};cursor:pointer;font-weight:600`;
      b.addEventListener('click', acao);
      return b;
    };
    const aviso = campo('aviso');
    aviso.style.color = 'var(--ui-cor-texto-alerta,#fbbf24)';
    aviso.setAttribute('role', 'status');
    hud.append(titulo, campo('trava'), campo('nos'), campo('medida'), dica, aviso);
    if (s.ehSequencial) hud.append(botao('Concluir', () => this.concluir(), true));
    hud.append(botao('Sair', () => this.desativar()));
    L.DomEvent.disableClickPropagation(hud);
    L.DomEvent.disableScrollPropagation(hud);
    return hud;
  }

  private atualizarHud(previa: GeometriaFeicao | null): void {
    const s = this.sessao;
    if (!s || (!this.hud && !this.dep.aoEstado)) return;
    const trava = this.hud?.querySelector('[data-campo="trava"]');
    if (trava) trava.textContent = rotuloTrava(this.dep.travaAngular?.() ?? null);
    const nos = this.hud?.querySelector('[data-campo="nos"]');
    const medida = this.hud?.querySelector('[data-campo="medida"]');
    if (nos) nos.textContent = s.nos > 0 ? `Nós: ${s.nos}` : '';
    const alt = this.dep.altitudeM?.() ?? 0;
    let t = '';
    if (previa?.tipo === 'Polygon') t = `Área: ${formatarArea(areaDaGeometria(previa, undefined, alt) ?? 0)} · Perímetro: ${formatarExtensao(extensaoDaGeometria(previa, undefined, alt) ?? 0)}`;
    else if (previa?.tipo === 'LineString') {
      t = `Extensão: ${formatarExtensao(s.comprimentoMetros() * fatorAltitude(alt))}`;
      // régua com 3+ pontos: mostra também a área e o perímetro do contorno fechado (nada é criado)
      if (s.ferramenta === 'medir-distancia' && s.nos >= 3 && previa.coordenadas.length >= 3) {
        const contorno: GeometriaFeicao = { tipo: 'Polygon', aneis: [previa.coordenadas] };
        t += ` · Área: ${formatarArea(areaDaGeometria(contorno, undefined, alt) ?? 0)} · Perímetro: ${formatarExtensao(extensaoDaGeometria(contorno, undefined, alt) ?? 0)}`;
      }
    }
    else if (previa?.tipo === 'Circle') t = `Raio: ${formatarExtensao(previa.raioMetros)}`;
    this.medidaAtual = t;
    if (medida) medida.textContent = t;
    if (this.dep.aoEstado) chamarSeguro(this.dep.aoEstado, this.estado);
  }

  /** Coloca um ponto na coordenada, sem passar pelo mapa (sem snap nem trava). `false` = recusado. */
  public clicarEm(coord: LatLonPar): boolean {
    const s = this.sessao;
    if (!s) return false;
    const r = s.clicar(coord);
    this.aplicarResultado(r);
    return !r.aviso;
  }

  /** Redesenha a barra depois de ligar ou desligar a trava. */
  public atualizarTrava(): void {
    this.atualizar();
  }

  private aplicarResultado(r: ResultadoClique): void {
    if (r.concluida) {
      if (r.concluida.tipo === 'Text') {
        this.pedirTexto(r.concluida.coordenada);
      } else {
        this.finalizar(r.concluida);
      }
    } else {
      this.atualizar();
      if (r.aviso) this.avisar(r.aviso);
    }
  }

  public moverPara(coord: LatLonPar): void {
    this.sessao?.mover(coord);
    this.atualizar();
  }
}
