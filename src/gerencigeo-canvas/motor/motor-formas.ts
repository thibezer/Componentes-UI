import { partesDaLinha, type Feicao, type LatLonPar } from '../feature_types';
import type { CaixaGeo } from '../feature_indice';
import { caixasSeTocam } from '../feature_indice';
import { AgrupadorCluster, deveAgrupar } from '../feature_cluster';
import { LIMITE_MARCA_PX, LIMITE_MIUDA_PX, OPACIDADE_MARCA, diagonalPx, ladoMarca, nivelDetalhe, type NivelDetalhe } from '../feature_lod';
import { MIN_VERTICES_SIMPLIFICAR, ZOOM_SEM_SIMPLIFICACAO } from '../feature_simplificacao';
import { controlesDoSegmento, nosDaGeometria, type NoCurva } from '../feature_curvas';
import { textoRotulo } from '../feature_metricas';
import { entidadeDe } from '../feature_versoes';
import { DadosCamada } from './dados-camada';
import { COR_PADRAO, InternadorEstilos, corSegura, estiloVetorDe, raioPontoPx, type EstiloVetor } from './estilo';
import { escalaDoZoom, projetarCentro, projetarEm, projetarSimplificado, projetarVertices, raioCirculoPx } from './geometria-px';
import type {
  CamadaDesenho, DefCamadaMotor, DeltaMotor, EstatisticasCamada, ItemDesenho, ListaDesenho, PontoMundo, RegraVisivel, Vista
} from './tipos';

/*
 * Motor das formas: guarda as feições por camada (loja + índice espacial) e, dada uma `Vista`, devolve a lista do
 * que desenhar, com LOD aplicado. Sem `window`, `document` nem Leaflet: importável em Node/SSR e rodável em Worker.
 *
 * - Projeção própria (Web Mercator em Float64Array plano). No pan puro só muda a origem da vista: a geometria
 *   projetada e simplificada fica em cache por (feição, revisão, zoom) e não é reprojetada.
 * - LOD (ver `feature_lod.ts`): feição com diagonal < 3 px vira marca de 1–2 px; acima disso, Douglas-Peucker com
 *   tolerância em px (`MIN_VERTICES_SIMPLIFICAR` vértices ou mais, abaixo de `ZOOM_SEM_SIMPLIFICACAO`).
 * - Hit-test, snap, caixa e laço usam a geometria ORIGINAL (`consultarCaixa` + índice), nunca a lista de desenho.
 * - Entrada hostil (NaN, geometria degenerada, ids duplicados, camada inexistente) nunca lança.
 */

const TOLERANCIA_PX = 1.2;
const LIMITE_RECORTE_CAIXA = 1e-9;
/** Folga (px) na consulta por envelope para o traço de feições logo fora da vista. */
const FOLGA_TRACO_PX = 6;
/**
 * Quantos zooms guardam geometria projetada, LOD e itens prontos: o atual e os vizinhos (visitados há pouco ou aquecidos
 * em segundo plano, ver `criarAquecimento`: ±1 nível e ±o passo fino da roda, 0,5 no kit). Ir e voltar de zoom (roda do mouse, zoom em passos) não reprojeta nem
 * resimplifica. Cheio, sai o zoom mais distante do atual. O cache de cada zoom só tem o que já apareceu (ou foi aquecido)
 * na vista, então o consumo de memória acompanha o que o usuário viu, não a camada inteira.
 */
const ZOOMS_EM_CACHE = 5;
/**
 * A passada só de marcadores DOM (pan) percorre as candidatas a DOM da camada em vez de consultar o índice, se elas forem
 * menos que esta fração da camada: com poucas (ou nenhuma) candidatas, o pan não varre dezenas de milhares de formas.
 */
const FRACAO_CANDIDATAS_DOM = 0.25;

/**
 * Lista de uma camada guardada para o zoom: vale enquanto nada que entra nela mudou (`chave`) e a vista cobre a camada
 * inteira (então o conjunto de itens não depende de onde a vista está: zoom 12 com a camada toda na tela).
 */
interface ListaGuardada {
  chave: string;
  camada: CamadaDesenho;
}
/** Listas guardadas por camada, uma por (zoom, parte) dos zooms em cache (saem junto com o zoom). */
const LISTAS_GUARDADAS = 3 * ZOOMS_EM_CACHE;
/** Feições aquecidas entre duas consultas ao relógio (consultar a cada uma custaria mais que aquecer). */
const LOTE_AQUECIMENTO = 64;

const agoraPadrao = (): number => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

/**
 * Aquecimento retomável dos caches de um zoom (ver `MotorFormas.criarAquecimento`): `passo(prazo)` trabalha até o
 * instante `prazo` (no relógio dado na criação) e devolve se terminou.
 */
export interface AquecimentoMotor {
  passo(prazo: number): boolean;
  /** Quantas feições já foram percorridas (diagnóstico e testes). */
  readonly feitas: number;
}

interface EntradaGeom {
  rev: number;
  /**
   * Polígono/linha: um array por anel/parte. Círculo e marca: `[x, y]` do centro. Caixa (polígono ou círculo miúdo):
   * `[minX, minY, maxX, maxY]` do envelope.
   */
  partes: Float64Array[];
  raioPx: number;
  marca: boolean;
  /** Geometria do nível miúdo (caixa do envelope ou linha simplificada sem mínimo de vértices). */
  miuda?: boolean;
  /**
   * O item pronto (marca, forma ou ponto), reaproveitado em toda vista do mesmo zoom enquanto feição, estilo da camada,
   * seleção e destaque não mudam: a troca de vista não aloca um item por forma.
   */
  item?: ItemDesenho;
  revEstilo?: number;
}

interface EstiloGuardado {
  rev: number;
  revEstilo: number;
  estilo: EstiloVetor;
}

interface CacheZoom {
  geom: Map<string, EntradaGeom>;
  lod: Map<string, NivelDetalhe>;
  /** Agrupador de pontos deste zoom (`agRev` = `revisaoBase` dos dados quando foi montado). */
  ag: AgrupadorCluster | null;
  agRev: number;
}

interface EstadoCamada {
  def: DefCamadaMotor;
  dados: DadosCamada;
  zoomCache: number;
  /** Caches por zoom, do menos para o mais recente (`geom` e `lod` apontam para o do zoom atual). */
  zooms: Map<number, CacheZoom>;
  /** Feições que geram marcador DOM (ícone, texto, curva, rótulo), recontadas quando os dados mudam. */
  candidatasDom: string[];
  candidatasRev: number;
  geom: Map<string, EntradaGeom>;
  estilos: Map<string, EstiloGuardado>;
  /** Feição -> nível de detalhe neste zoom (reavaliado ao mudar de zoom ou de geometria, não a cada pan). */
  lod: Map<string, NivelDetalhe>;
  avaliacoesLOD: number;
  agrupador: AgrupadorCluster | null;
  agrupadorRev: number;
  nPontos: number;
  nPontosRev: number;
  /** Geometria provisória durante uma edição: o canvas base não desenha estas feições, a sobreposição sim. */
  previas: Map<string, Feicao>;
  destaques: Set<string>;
  revEstilo: number;
  /** Muda com seleção, destaque, prévia de edição e definição da camada (o que a lista guardada não enxerga sozinha). */
  revLista: number;
  /** Chave `zoom|parte` -> lista guardada (ver `ListaGuardada`), da mais antiga para a mais recente. */
  listasGuardadas: Map<string, ListaGuardada>;
  internador: InternadorEstilos;
  ultima: EstatisticasCamada;
}

/** Que parte da lista o chamador quer: o que se pinta no canvas, os marcadores DOM, ou tudo. */
export type ParteLista = 'tudo' | 'canvas' | 'dom';

const ESTILO_VAZIO: EstiloVetor = {
  cor: COR_PADRAO, traco: false, peso: 0, dash: undefined, preencher: false, corPreenchimento: COR_PADRAO, opacidadePreenchimento: 0
};

const vistaValida = (v: Vista | null | undefined): v is Vista =>
  !!v && Number.isFinite(v.zoom) && v.zoom >= 0 && !!v.caixa &&
  Number.isFinite(v.caixa.minLat) && Number.isFinite(v.caixa.maxLat) && Number.isFinite(v.caixa.minLon) && Number.isFinite(v.caixa.maxLon);

export class MotorFormas {
  private camadas = new Map<string, EstadoCamada>();
  private regra: RegraVisivel | null = null;
  private limiteMarcaPx = LIMITE_MARCA_PX;
  private limiteMiudaPx = LIMITE_MIUDA_PX;
  private toleranciaPx = TOLERANCIA_PX;
  private rotulosVisiveis = true;

  /** Liga/desliga o desenho de todos os rótulos das feições (a flag `mostrarRotulo` de cada feição não muda). */
  public definirRotulosVisiveis(visiveis: boolean): void {
    const v = visiveis !== false;
    if (v === this.rotulosVisiveis) return;
    this.rotulosVisiveis = v;
    for (const est of this.camadas.values()) {
      est.listasGuardadas.clear();
      est.revLista++;
      est.dados.revisao++;
    }
  }

  /** Cor do que está selecionado (o renderizador a lê do CSS antes de pintar a sobreposição). */
  public corSelecao: string | undefined;

  /**
   * Ajusta o LOD (diagonal em px abaixo da qual a feição vira marca, e abaixo da qual é miúda) e a tolerância da
   * simplificação em px (perfis de `qualidade.ts`). Valor inválido (NaN, <= 0) mantém o atual. Ao mudar de verdade, os
   * caches por zoom são descartados.
   */
  public definirQualidade(opcoes: { limiteMarcaPx?: number; limiteMiudaPx?: number; toleranciaPx?: number }): void {
    const valido = (v: number | undefined, atual: number): number => (Number.isFinite(v) && (v as number) > 0 ? (v as number) : atual);
    const limite = valido(opcoes?.limiteMarcaPx, this.limiteMarcaPx);
    const miuda = valido(opcoes?.limiteMiudaPx, this.limiteMiudaPx);
    const tol = valido(opcoes?.toleranciaPx, this.toleranciaPx);
    if (limite === this.limiteMarcaPx && miuda === this.limiteMiudaPx && tol === this.toleranciaPx) return;
    this.limiteMarcaPx = limite;
    this.limiteMiudaPx = miuda;
    this.toleranciaPx = tol;
    for (const est of this.camadas.values()) {
      est.zooms.clear();
      est.geom = new Map();
      est.lod = new Map();
      est.zoomCache = -1;
      est.dados.revisao++; // a lista de desenho em cache (se houver) deixa de valer
    }
  }

  // ---------------------------------------------------------------- camadas

  /** Cria a camada ou atualiza a definição (estilo, zIndex, opacidade, visibilidade). */
  public definirCamada(def: DefCamadaMotor): void {
    if (!def || typeof def.id !== 'string') return;
    let est = this.camadas.get(def.id);
    if (!est) {
      est = {
        def, dados: new DadosCamada(), zoomCache: -1, zooms: new Map(), candidatasDom: [], candidatasRev: -1, geom: new Map(), estilos: new Map(), lod: new Map(), avaliacoesLOD: 0,
        agrupador: null, agrupadorRev: -1, nPontos: 0, nPontosRev: -1, previas: new Map(), destaques: new Set(),
        revEstilo: 0, revLista: 0, listasGuardadas: new Map(), internador: new InternadorEstilos(),
        ultima: { total: 0, desenhadas: 0, marcasLOD: 0, miudas: 0, clusters: 0, marcadoresDom: 0, avaliacoesLOD: 0 }
      };
      est.dados.regra = this.regra;
      this.camadas.set(def.id, est);
      return;
    }
    const estiloMudou = JSON.stringify(est.def.estilo) !== JSON.stringify(def.estilo);
    est.def = def;
    est.revLista++; // zIndex, opacidade e visibilidade vão na lista
    if (estiloMudou) {
      est.revEstilo++;
      est.estilos.clear();
      est.internador.limpar();
      // o raio do ponto (e o item pronto) dependem do estilo da camada: a geometria em px é refeita
      est.zooms.clear();
      est.geom = new Map();
      est.lod = new Map();
      est.zoomCache = -1;
    }
  }

  public removerCamada(camadaId: string): void {
    this.camadas.delete(camadaId);
  }

  public temCamada(camadaId: string): boolean {
    return this.camadas.has(camadaId);
  }

  public definirRegra(regra: RegraVisivel | null): void {
    this.regra = regra;
    for (const est of this.camadas.values()) {
      est.dados.regra = regra;
      est.revLista++;
    }
  }

  /** A regra de versões mudou (prévias ligadas/desligadas): o conjunto desenhado e o agrupamento precisam ser refeitos. */
  public reavaliarVersoes(camadaId: string): void {
    const est = this.camadas.get(camadaId);
    if (!est) return;
    est.dados.revisao++;
    est.dados.revisaoBase++;
  }

  // ---------------------------------------------------------------- dados

  /** Troca total dos dados da camada (diferencia contra o que já existe). */
  public definirFeicoes(camadaId: string, lista: Feicao[]): void {
    const est = this.camadas.get(camadaId);
    if (!est) return;
    const l = Array.isArray(lista) ? lista : [];
    const r = est.dados.sincronizar(l);
    if (r.incremental && r.antigas) {
      // poucas mudanças: como no delta, contagem de pontos e agrupamento em O(mudanças)
      let nPontos = est.nPontos;
      for (const [id, antiga] of r.antigas) {
        nPontos += (this.pontoVisivel(est, est.dados.loja.get(id)) ? 1 : 0) - (this.pontoVisivel(est, antiga) ? 1 : 0);
      }
      est.nPontos = Math.max(0, nPontos);
      this.aposMudanca(est, r.mudadas, r.removidas, r.oficiaisMudou);
      if (!r.oficiaisMudou) this.manterAgrupador(est, r.mudadas, r.removidas);
      return;
    }
    this.aposMudanca(est, r.mudadas, r.removidas, true);
  }

  /**
   * Mudança incremental: só vale se `delta.base` for a lista sincronizada por último; senão a camada é refeita
   * por inteiro a partir de `lista`.
   */
  public aplicarDelta(camadaId: string, lista: Feicao[], delta: DeltaMotor): void {
    const est = this.camadas.get(camadaId);
    if (!est) return;
    const l = Array.isArray(lista) ? lista : [];
    const antes = new Map<string, boolean>();
    if (delta) {
      for (const id of delta.removidas ?? []) antes.set(id, this.pontoVisivel(est, est.dados.loja.get(id)));
      for (const f of delta.mudadas ?? []) if (f && typeof f.id === 'string') antes.set(f.id, this.pontoVisivel(est, est.dados.loja.get(f.id)));
    }
    const r = est.dados.aplicarDelta(l, delta);
    if (!r) {
      this.definirFeicoes(camadaId, l);
      return;
    }
    // contagem de pontos visíveis em O(mudanças)
    let nPontos = est.nPontos;
    for (const [id, eraVisivel] of antes) {
      const agora = this.pontoVisivel(est, est.dados.loja.get(id));
      nPontos += (agora ? 1 : 0) - (eraVisivel ? 1 : 0);
    }
    est.nPontos = Math.max(0, nPontos);
    this.aposMudanca(est, r.mudadas, r.removidas, r.oficiaisMudou);
    if (!r.oficiaisMudou) this.manterAgrupador(est, r.mudadas, r.removidas);
  }

  private pontoVisivel(est: EstadoCamada, f: Feicao | undefined): boolean {
    return !!f && f.geometria?.tipo === 'Point' && est.dados.desenhavel(f);
  }

  private aposMudanca(est: EstadoCamada, mudadas: string[], removidas: string[], conjuntoMudou: boolean): void {
    // o cache de TODOS os zooms guardados (o atual está entre eles): voltar a um zoom não pode trazer geometria velha
    const caches = [...est.zooms.values()];
    for (const id of mudadas) {
      for (const c of caches) {
        c.lod.delete(id);
        c.geom.delete(id);
      }
      est.estilos.delete(id);
      est.previas.delete(id); // a feição real chegou: a geometria provisória da edição acabou
    }
    for (const id of removidas) {
      for (const c of caches) {
        c.lod.delete(id);
        c.geom.delete(id);
      }
      est.estilos.delete(id);
      est.previas.delete(id);
      est.destaques.delete(id);
    }
    if (conjuntoMudou) est.agrupador = null;
  }

  /** O agrupador do zoom atual acompanha os pontos que mudaram (células afetadas, sem reagrupar a camada). */
  private manterAgrupador(est: EstadoCamada, mudadas: string[], removidas: string[]): void {
    const ag = est.agrupador;
    // os agrupadores guardados de outros zooms não acompanham o delta: saem (o do zoom atual é mantido abaixo)
    for (const c of est.zooms.values()) if (c.ag !== ag) c.ag = null;
    if (!ag) return;
    for (const id of removidas) ag.remover(id);
    for (const id of mudadas) {
      const f = est.dados.loja.get(id);
      if (f && f.geometria.tipo === 'Point' && est.dados.desenhavel(f)) ag.inserir({ id, coordenada: f.geometria.coordenada });
      else ag.remover(id);
    }
  }

  // ---------------------------------------------------------------- seleção e edição

  /** Define a seleção da camada. Devolve quem entrou e quem saiu (só o que mudou). */
  public selecionar(camadaId: string, ids: Iterable<string>): { entrou: string[]; saiu: string[] } {
    const est = this.camadas.get(camadaId);
    if (!est) return { entrou: [], saiu: [] };
    const novo = new Set<string>();
    for (const id of ids) if (est.dados.loja.has(id)) novo.add(id);
    const entrou: string[] = [];
    const saiu: string[] = [];
    for (const id of novo) if (!est.dados.selecionadas.has(id)) entrou.push(id);
    for (const id of est.dados.selecionadas) if (!novo.has(id)) saiu.push(id);
    est.dados.selecionadas.clear();
    for (const id of novo) est.dados.selecionadas.add(id);
    if (entrou.length > 0 || saiu.length > 0) est.revLista++;
    return { entrou, saiu };
  }

  public selecionadas(camadaId: string): ReadonlySet<string> {
    return this.camadas.get(camadaId)?.dados.selecionadas ?? new Set<string>();
  }

  /** Geometria provisória (arrasto de vértice): o canvas base deixa de desenhar a feição e a sobreposição a mostra. */
  public previsualizar(camadaId: string, f: Feicao): void {
    const est = this.camadas.get(camadaId);
    if (!est || !f || typeof f.id !== 'string' || !est.dados.loja.has(f.id)) return;
    est.previas.set(f.id, f);
    est.revLista++;
  }

  public temPrevia(camadaId: string, id: string): boolean {
    return this.camadas.get(camadaId)?.previas.has(id) ?? false;
  }

  /** Realce temporário (hover): as feições entram na sobreposição com `destaque: true`. */
  public destacar(camadaId: string, ids: Iterable<string>): void {
    const est = this.camadas.get(camadaId);
    if (!est) return;
    est.destaques = new Set(ids);
    est.revLista++;
  }

  // ---------------------------------------------------------------- consultas (geometria original)

  public feicao(camadaId: string, id: string): Feicao | undefined {
    return this.camadas.get(camadaId)?.dados.loja.get(id);
  }

  public caixaDe(camadaId: string, id: string): CaixaGeo | undefined {
    return this.camadas.get(camadaId)?.dados.indice.caixaDe(id);
  }

  /** Feições cujo envelope toca `caixa`, sem as ocultas (snap, hit-test, seleção por caixa). Não passa pelo LOD. */
  public consultarCaixa(camadaId: string, caixa: CaixaGeo): Feicao[] {
    const est = this.camadas.get(camadaId);
    if (!est) return [];
    const achadas: Feicao[] = [];
    for (const id of est.dados.indice.consultar(caixa)) {
      const f = est.dados.loja.get(id);
      if (f && !f.oculta) achadas.push(f);
    }
    return achadas;
  }

  public feicaoVisivel(camadaId: string, f: Feicao): boolean {
    const est = this.camadas.get(camadaId);
    return !est || est.dados.visivelPorVersao(f);
  }

  public estatisticas(camadaId: string): EstatisticasCamada | null {
    const est = this.camadas.get(camadaId);
    if (!est) return null;
    return { ...est.ultima, total: est.dados.loja.size, avaliacoesLOD: est.avaliacoesLOD };
  }

  /** Entidades da camada com prévia e com oficial (pares em detalhe completo): para testes e diagnóstico. */
  public ehPar(camadaId: string, f: Feicao): boolean {
    const est = this.camadas.get(camadaId);
    return !!est && this.emPar(est, f);
  }

  // ---------------------------------------------------------------- lista de desenho

  /**
   * O que desenhar nesta vista, camada a camada, na ordem de empilhamento (a última fica por cima).
   * `parte`: `'canvas'` só o que se pinta no canvas (marcas, formas, pontos sem ícone), `'dom'` só marcadores DOM e
   * curvas (clusters, ícones, textos, rótulos), `'tudo'` (padrão) os dois. O pan incremental pede o canvas só das faixas
   * expostas e o DOM da vista inteira (poucos itens, sem projetar nem simplificar formas).
   */
  public listaDesenho(vista: Vista, opcoes?: { camadas?: string[]; parte?: ParteLista }): ListaDesenho {
    const origem = this.origemDe(vista);
    const lista: ListaDesenho = { vista, origem, camadas: [] };
    if (!vistaValida(vista)) return lista;
    const filtro = opcoes?.camadas ? new Set(opcoes.camadas) : null;
    const ordenadas = [...this.camadas.values()].filter((e) => e.def.visivel && (!filtro || filtro.has(e.def.id)));
    ordenadas.sort((a, b) => a.def.zIndex - b.def.zIndex);
    for (const est of ordenadas) {
      try {
        lista.camadas.push(this.listarCamada(est, vista, opcoes?.parte ?? 'tudo'));
      } catch {
        lista.camadas.push(this.camadaVazia(est)); // Regra #0: uma camada com defeito não derruba as outras
      }
    }
    return lista;
  }

  private origemDe(vista: Vista): PontoMundo {
    if (vista?.origemPx && Number.isFinite(vista.origemPx.x) && Number.isFinite(vista.origemPx.y)) return vista.origemPx;
    if (!vistaValida(vista)) return { x: 0, y: 0 };
    const p = projetarCentro(vista.caixa.maxLat, vista.caixa.minLon, vista.zoom);
    return { x: p[0], y: p[1] };
  }

  private camadaVazia(est: EstadoCamada): CamadaDesenho {
    return {
      camadaId: est.def.id, zIndex: est.def.zIndex, opacidade: est.def.opacidade, itens: [],
      estatisticas: { total: est.dados.loja.size, desenhadas: 0, marcasLOD: 0, miudas: 0, clusters: 0, marcadoresDom: 0, avaliacoesLOD: est.avaliacoesLOD }
    };
  }

  /**
   * Torna atual o cache do zoom (reaproveitando o de um zoom visitado ou aquecido há pouco). Acima de `ZOOMS_EM_CACHE`,
   * descarta o zoom mais distante de `referencia` (o zoom que fica atual; no aquecimento, o atual de verdade), nunca o
   * próprio `zoom` nem `referencia`; empate, o mais antigo.
   */
  private prepararZoom(est: EstadoCamada, zoom: number, referencia: number = zoom): void {
    if (zoom === est.zoomCache) return;
    let c = est.zooms.get(zoom);
    if (c) est.zooms.delete(zoom); // reentra no fim: o mais recente
    else c = { geom: new Map(), lod: new Map(), ag: null, agRev: -1 };
    est.zooms.set(zoom, c);
    while (est.zooms.size > ZOOMS_EM_CACHE) {
      let sai: number | undefined;
      let distancia = -1;
      for (const z of est.zooms.keys()) {
        if (z === zoom || z === referencia) continue;
        const d = Math.abs(z - referencia);
        if (d > distancia) {
          distancia = d;
          sai = z;
        }
      }
      if (sai === undefined) break;
      est.zooms.delete(sai);
      for (const parte of ['tudo', 'canvas', 'dom'] as const) est.listasGuardadas.delete(`${sai}|${parte}`);
    }
    est.geom = c.geom;
    est.lod = c.lod;
    est.zoomCache = zoom;
  }

  /**
   * Roda `fn` com os caches de `zoom` no lugar dos atuais e devolve tudo como estava (o zoom atual, os caches dele e o
   * agrupador que o hit-test usa). O motor é síncrono: não há reentrada no meio.
   */
  private comZoom<T>(est: EstadoCamada, zoom: number, fn: () => T): T {
    if (zoom === est.zoomCache) return fn();
    const antes = { zoom: est.zoomCache, geom: est.geom, lod: est.lod, ag: est.agrupador, agRev: est.agrupadorRev };
    this.prepararZoom(est, zoom, antes.zoom >= 0 ? antes.zoom : zoom);
    try {
      return fn();
    } finally {
      est.zoomCache = antes.zoom;
      est.geom = antes.geom;
      est.lod = antes.lod;
      est.agrupador = antes.ag;
      est.agrupadorRev = antes.agRev;
    }
  }

  /**
   * Aquecimento dos caches de um zoom para a vista dada, em fatias: LOD, geometria projetada e simplificada e item pronto
   * de cada feição pintada no canvas (o que a lista de desenho calcularia), e o agrupador de pontos. Não troca o zoom
   * atual da camada (hit-test e lista seguem no zoom de agora). Serve para:
   * - o redesenho fatiado de uma vista nova (a lista, depois do aquecimento, sai em poucos ms);
   * - aquecer em segundo plano os zooms vizinhos (±1), antes de o usuário chegar neles.
   * Dados que mudam no meio recomeçam a passada (o cache por feição se confere pela revisão). Camada inexistente,
   * oculta ou vista inválida: termina de imediato. `agora` é o relógio de `passo(prazo)`.
   */
  public criarAquecimento(
    camadaId: string, vista: Vista, agora: () => number = agoraPadrao, opcoes: { lista?: boolean } = {}
  ): AquecimentoMotor {
    let ids: string[] | null = null;
    let i = 0;
    let rev = -1;
    let revEstilo = -1;
    const motor = this;
    return {
      get feitas() {
        return i;
      },
      passo(prazo: number): boolean {
        const est = motor.camadas.get(camadaId);
        if (!est || !est.def.visivel || !vistaValida(vista)) return true;
        const zoom = vista.zoom;
        return motor.comZoom(est, zoom, () => {
          // cada etapa cara (agrupar os pontos, consultar o índice) fecha a fatia se o prazo já passou
          const ag = motor.agrupadorAtivo(est, zoom);
          const caixa = motor.caixaComFolga(vista);
          if (!ids) {
            // a lista deste zoom já está guardada e vale para esta vista: tudo o que ela usa já está em cache
            const g = est.listasGuardadas.get(`${zoom}|tudo`);
            if (g && g.chave === motor.versaoLista(est) && motor.cobreCamada(est, caixa)) return true;
          }
          if (!ids || rev !== est.dados.revisao || revEstilo !== est.revEstilo) {
            if (ids && agora() >= prazo) return false;
            ids = est.dados.indice.consultar(caixa);
            i = 0;
            rev = est.dados.revisao;
            revEstilo = est.revEstilo;
            if (agora() >= prazo) return false;
          }
          const lista = ids;
          while (i < lista.length) {
            const fim = Math.min(lista.length, i + LOTE_AQUECIMENTO);
            for (; i < fim; i++) motor.aquecerFeicao(est, lista[i], zoom, ag);
            if (i < lista.length && agora() >= prazo) return false;
          }
          // a lista do zoom vizinho já montada (e guardada, se a vista cobre a camada): chegar nele custa ~0
          if (opcoes.lista && motor.cobreCamada(est, caixa)) {
            const ultima = est.ultima;
            try {
              motor.listarCamada(est, vista, 'tudo');
            } finally {
              est.ultima = ultima; // a estatística é a do zoom atual
            }
          }
          return true;
        });
      }
    };
  }

  /** O que `listarCamada` faria com a feição no canvas (LOD, geometria e item em cache), sem montar a lista. */
  private aquecerFeicao(est: EstadoCamada, id: string, zoom: number, ag: AgrupadorCluster | null): void {
    const { dados } = est;
    const f = dados.loja.get(id);
    if (!f) return;
    // já pronta neste zoom (o caso comum depois do aquecimento ocioso): nada a fazer
    const pronta = est.geom.get(id);
    if (pronta?.item && pronta.item.feicao === f && pronta.revEstilo === est.revEstilo) return;
    if (!dados.desenhavel(f) || est.previas.has(id)) return;
    const g = f.geometria;
    if (g.tipo === 'Point') {
      if (f.estilo?.icone || (ag && ag.emCluster(id))) return;
      const geo = this.geometriaProjetada(est, f, zoom);
      if (geo) this.itemPronto(est, f, geo, 'ponto');
      return;
    }
    if (g.tipo === 'Text') return;
    const nivel = this.nivel(est, f, zoom);
    if (nivel === 'marca') {
      this.itemMarca(est, f, zoom);
      return;
    }
    const miuda = nivel === 'miuda';
    const geo = miuda ? this.geometriaMiuda(est, f, zoom) : this.geometriaProjetada(est, f, zoom);
    if (!geo) return;
    const forma = miuda && g.tipo !== 'LineString'
      ? 'caixa'
      : nosDaGeometria(g) ? 'curva'
      : g.tipo === 'LineString' ? 'linha' : g.tipo === 'Circle' ? 'circulo' : 'poligono';
    this.itemPronto(est, f, geo, forma);
  }

  private estiloDe(est: EstadoCamada, f: Feicao): EstiloVetor {
    const rev = est.dados.revisaoDaFeicao(f.id);
    const g = est.estilos.get(f.id);
    if (g && g.rev === rev && g.revEstilo === est.revEstilo) return g.estilo;
    const estilo = est.internador.interno(estiloVetorDe(f, est.def.estilo, false));
    est.estilos.set(f.id, { rev, revEstilo: est.revEstilo, estilo });
    return estilo;
  }

  private emPar(est: EstadoCamada, f: Feicao): boolean {
    if (est.dados.contPrevias.size === 0) return false;
    const e = entidadeDe(f);
    return est.dados.contPrevias.has(e) && est.dados.oficiais.has(e);
  }

  /**
   * Nível de detalhe (marca, miúda ou forma inteira). Sempre forma inteira: com rótulo e em par oficial × prévia; ponto
   * e texto nunca entram no LOD. A seleção NÃO entra aqui: o canvas base não depende dela (a sobreposição desenha a
   * selecionada em detalhe completo por cima).
   */
  private nivel(est: EstadoCamada, f: Feicao, zoom: number): NivelDetalhe {
    const tipo = f.geometria.tipo;
    if (tipo === 'Point' || tipo === 'Text') return 'forma';
    if (f.estilo?.mostrarRotulo) return 'forma';
    if (this.emPar(est, f)) return 'forma';
    const guardado = est.lod.get(f.id);
    if (guardado !== undefined) return guardado;
    est.avaliacoesLOD++;
    const r = nivelDetalhe(est.dados.indice.caixaDe(f.id), zoom, this.limiteMarcaPx, this.limiteMiudaPx);
    est.lod.set(f.id, r);
    return r;
  }

  /** Geometria projetada e simplificada em px, em cache por (feição, revisão, zoom). `null` se não há o que desenhar. */
  private geometriaProjetada(est: EstadoCamada, f: Feicao, zoom: number): EntradaGeom | null {
    const rev = est.dados.revisaoDaFeicao(f.id);
    const c = est.geom.get(f.id);
    if (c && c.rev === rev && !c.marca && !c.miuda) return c;
    const g = this.construirGeometria(est, f, zoom, rev);
    if (g) est.geom.set(f.id, g);
    return g;
  }

  /**
   * Geometria do nível miúdo, em cache como a projetada: polígono e círculo viram o envelope em px (`[minX, minY, maxX,
   * maxY]`, pintado como um retângulo); linha é simplificada mesmo com menos de `MIN_VERTICES_SIMPLIFICAR` vértices.
   */
  private geometriaMiuda(est: EstadoCamada, f: Feicao, zoom: number): EntradaGeom | null {
    const rev = est.dados.revisaoDaFeicao(f.id);
    const c = est.geom.get(f.id);
    if (c && c.rev === rev && c.miuda) return c;
    let entrada: EntradaGeom | null;
    if (f.geometria.tipo === 'LineString') {
      entrada = this.construirGeometria(est, f, zoom, rev, true);
    } else {
      const caixa = est.dados.indice.caixaDe(f.id);
      if (!caixa) return null;
      const a = projetarCentro(caixa.maxLat, caixa.minLon, zoom); // canto superior esquerdo (y cresce para o sul)
      const b = projetarCentro(caixa.minLat, caixa.maxLon, zoom);
      if (!(Number.isFinite(a[0]) && Number.isFinite(a[1]) && Number.isFinite(b[0]) && Number.isFinite(b[1]))) return null;
      entrada = { rev, partes: [Float64Array.of(a[0], a[1], b[0], b[1])], raioPx: 0, marca: false };
    }
    if (!entrada) return null;
    entrada.miuda = true;
    est.geom.set(f.id, entrada);
    return entrada;
  }

  /** `simplificarSempre`: linha miúda, simplificada mesmo abaixo de `MIN_VERTICES_SIMPLIFICAR`. */
  private construirGeometria(est: EstadoCamada, f: Feicao, zoom: number, rev: number, simplificarSempre = false): EntradaGeom | null {
    const g = f.geometria;
    const nos = nosDaGeometria(g);
    if (nos) {
      const partes = this.projetarCurva(nos, g.tipo === 'Polygon', zoom);
      return partes ? { rev, partes, raioPx: 0, marca: false } : null;
    }
    const tol = zoom < ZOOM_SEM_SIMPLIFICACAO ? this.toleranciaPx : 0;
    const minimo = simplificarSempre ? 3 : MIN_VERTICES_SIMPLIFICAR;
    if (g.tipo === 'Polygon') {
      const partes: Float64Array[] = [];
      for (const anel of g.aneis ?? []) {
        if (!Array.isArray(anel) || anel.length < 3) continue;
        partes.push(tol > 0 && anel.length >= minimo ? projetarSimplificado(anel, zoom, tol, true) : projetarVertices(anel, zoom));
      }
      return partes.length > 0 ? { rev, partes, raioPx: 0, marca: false } : null;
    }
    if (g.tipo === 'LineString') {
      const partes: Float64Array[] = [];
      for (const parte of partesDaLinha(g)) {
        if (!Array.isArray(parte) || parte.length < 2) continue;
        partes.push(tol > 0 && parte.length >= minimo ? projetarSimplificado(parte, zoom, tol, false) : projetarVertices(parte, zoom));
      }
      return partes.length > 0 ? { rev, partes, raioPx: 0, marca: false } : null;
    }
    if (g.tipo === 'Circle') {
      const c = g.centro;
      if (!Array.isArray(c)) return null;
      const centro = projetarCentro(c[0], c[1], zoom);
      return { rev, partes: [centro], raioPx: raioCirculoPx(c[0], g.raioMetros, zoom), marca: false };
    }
    if (g.tipo === 'Point' || g.tipo === 'Text') {
      return { rev, partes: [projetarCentro(g.coordenada[0], g.coordenada[1], zoom)], raioPx: g.tipo === 'Point' ? raioPontoPx(f, est.def.estilo, g.coordenada[0], zoom) : 0, marca: false };
    }
    return null;
  }

  /** Projeta os segmentos cúbicos de uma curva em `[x0, y0, cx1, cy1, cx2, cy2, x1, y1, ...]` no zoom da vista. */
  private projetarCurva(nos: readonly NoCurva[], fechada: boolean, zoom: number): Float64Array[] | null {
    const n = nos.length;
    if (n < (fechada ? 3 : 2)) return null;
    const nSeg = fechada ? n : n - 1;
    const escala = escalaDoZoom(zoom);
    const arr = new Float64Array(nSeg * 8);
    for (let s = 0; s < nSeg; s++) {
      const a = nos[s];
      const b = nos[(s + 1) % n];
      const [c1, c2] = controlesDoSegmento(a, b);
      const off = s * 8;
      projetarEm(arr, off, a.ponto[0], a.ponto[1], escala);
      projetarEm(arr, off + 2, c1[0], c1[1], escala);
      projetarEm(arr, off + 4, c2[0], c2[1], escala);
      projetarEm(arr, off + 6, b.ponto[0], b.ponto[1], escala);
    }
    return [arr];
  }

  /** Marca de LOD: centro do envelope, lado de 1–2 px, cor do preenchimento/contorno. */
  private marcaDe(est: EstadoCamada, f: Feicao, zoom: number): EntradaGeom | null {
    const rev = est.dados.revisaoDaFeicao(f.id);
    const c = est.geom.get(f.id);
    if (c && c.rev === rev && c.marca) return c;
    const caixa = est.dados.indice.caixaDe(f.id);
    if (!caixa) return null;
    const centro = projetarCentro((caixa.minLat + caixa.maxLat) / 2, (caixa.minLon + caixa.maxLon) / 2, zoom);
    if (!(Number.isFinite(centro[0]) && Number.isFinite(centro[1]))) return null;
    const entrada: EntradaGeom = { rev, partes: [centro], raioPx: ladoMarca(diagonalPx(caixa, zoom)), marca: true };
    est.geom.set(f.id, entrada);
    return entrada;
  }

  /**
   * Item da marca, em cache junto com a geometria por (feição, zoom). Com 100 mil marcas na tela, montar o item e internar
   * o estilo a cada vista custava a maior parte da lista; no pan agora só se confere se algo mudou, sem alocar.
   */
  private itemMarca(est: EstadoCamada, f: Feicao, zoom: number): ItemDesenho | null {
    const m = this.marcaDe(est, f, zoom);
    if (!m) return null;
    const it = m.item;
    if (it && it.feicao === f && m.revEstilo === est.revEstilo && it.selecionada === est.dados.selecionadas.has(f.id) &&
      (it.destaque === true) === est.destaques.has(f.id)) return it;
    const novo = this.itemBase(est, f, 'marca', m.partes, m.raioPx, this.estiloMarca(est, f));
    m.item = novo;
    m.revEstilo = est.revEstilo;
    return novo;
  }

  private estiloMarca(est: EstadoCamada, f: Feicao): EstiloVetor {
    const e = f.estilo ?? {};
    const cor = corSegura(e.corPreenchimento ?? e.corTraco ?? est.def.estilo.corPrimaria, COR_PADRAO);
    return est.internador.interno({ cor, traco: false, peso: 0, dash: undefined, preencher: true, corPreenchimento: cor, opacidadePreenchimento: OPACIDADE_MARCA });
  }

  private agrupadorAtivo(est: EstadoCamada, zoom: number): AgrupadorCluster | null {
    const { dados } = est;
    if (est.nPontosRev !== dados.revisaoBase) {
      let n = 0;
      for (const f of dados.loja.values()) if (f.geometria.tipo === 'Point' && dados.desenhavel(f)) n++;
      est.nPontos = n;
      est.nPontosRev = dados.revisaoBase;
    }
    if (!deveAgrupar(est.nPontos, zoom)) {
      est.agrupador = null;
      return null;
    }
    const ag = est.agrupador;
    if (ag && ag.zoom === zoom && est.agrupadorRev === dados.revisaoBase) return ag;
    // o agrupador de um zoom visitado há pouco (ir e voltar de zoom não reagrupa a camada)
    const cz = est.zooms.get(zoom);
    if (cz?.ag && cz.ag.zoom === zoom && cz.agRev === dados.revisaoBase) {
      est.agrupador = cz.ag;
      est.agrupadorRev = cz.agRev;
      return cz.ag;
    }
    const novo = new AgrupadorCluster(zoom, (p: LatLonPar) => {
      const c = projetarCentro(p[0], p[1], zoom);
      return { x: c[0], y: c[1] };
    });
    for (const f of dados.loja.values()) {
      if (f.geometria.tipo === 'Point' && dados.desenhavel(f)) novo.inserir({ id: f.id, coordenada: f.geometria.coordenada });
    }
    est.agrupador = novo;
    est.agrupadorRev = dados.revisaoBase;
    if (cz) {
      cz.ag = novo;
      cz.agRev = dados.revisaoBase;
    }
    return novo;
  }

  /**
   * Item de forma ou ponto montado sobre a geometria em cache, reaproveitado enquanto feição, estilo da camada, seleção
   * e destaque não mudam. Em par oficial × prévia o item não é guardado (o caminho quente não o confere).
   */
  private itemPronto(est: EstadoCamada, f: Feicao, geo: EntradaGeom, forma: 'poligono' | 'circulo' | 'linha' | 'ponto' | 'caixa' | 'curva'): ItemDesenho {
    const it = geo.item;
    if (it && it.feicao === f && it.forma === forma && geo.revEstilo === est.revEstilo && it.selecionada === est.dados.selecionadas.has(f.id) &&
      (it.destaque === true) === est.destaques.has(f.id)) return it;
    const raio = forma === 'circulo' || forma === 'ponto' ? geo.raioPx : 0;
    const novo = this.itemBase(est, f, forma, geo.partes, raio, this.estiloDe(est, f));
    if (forma === 'curva') novo.curvaFechada = f.geometria.tipo === 'Polygon';
    if (!this.emPar(est, f)) {
      geo.item = novo;
      geo.revEstilo = est.revEstilo;
    }
    return novo;
  }

  /**
   * Geometria em px de mundo para posicionar o rótulo da feição. Ponto: `[[x, y]]` e o raio do símbolo. Linha/área: as
   * partes projetadas (curva Bézier: só as âncoras, sem os controles). Vazio se a geometria não projeta (Regra #0).
   */
  private partesDoRotulo(est: EstadoCamada, f: Feicao, zoom: number): { partes: Float64Array[]; raioPx: number } {
    const g = f.geometria;
    try {
      if (g.tipo === 'Point') {
        const p = new Float64Array(2);
        projetarEm(p, 0, g.coordenada[0], g.coordenada[1], escalaDoZoom(zoom));
        return { partes: [p], raioPx: raioPontoPx(f, est.def.estilo, g.coordenada[0], zoom) };
      }
      const geo = this.geometriaProjetada(est, f, zoom);
      if (!geo) return { partes: [], raioPx: 0 };
      if (nosDaGeometria(g)) {
        // Bézier: 8 valores por segmento [x0, y0, c1, c2, x1, y1]; o rótulo segue a poligonal das âncoras
        const partes = geo.partes.map((p) => {
          const n = Math.floor(p.length / 8);
          if (n === 0) return p;
          const a = new Float64Array((n + 1) * 2);
          a[0] = p[0];
          a[1] = p[1];
          for (let i = 0; i < n; i++) {
            a[(i + 1) * 2] = p[i * 8 + 6];
            a[(i + 1) * 2 + 1] = p[i * 8 + 7];
          }
          return a;
        });
        return { partes, raioPx: 0 };
      }
      return { partes: geo.partes, raioPx: g.tipo === 'Circle' ? geo.raioPx : 0 };
    } catch {
      return { partes: [], raioPx: 0 };
    }
  }

  /** Gera marcador DOM (ícone, texto) ou rótulo? Pontos sem ícone, curvas e formas comuns são só do canvas. */
  private candidataDom(f: Feicao): boolean {
    const g = f.geometria;
    if (f.estilo?.mostrarRotulo || g.tipo === 'Text') return true;
    return g.tipo === 'Point' && !!f.estilo?.icone;
  }

  /**
   * Ids para a passada só de DOM: as candidatas cujo envelope toca a vista, quando são poucas; senão o índice. Clusters
   * não dependem disto (vêm do agrupador). Recontadas quando os dados mudam (uma varredura por mudança, não por pan).
   */
  private idsDom(est: EstadoCamada, caixa: CaixaGeo): string[] {
    const { dados } = est;
    if (est.candidatasRev !== dados.revisao) {
      const lista: string[] = [];
      for (const f of dados.loja.values()) if (this.candidataDom(f)) lista.push(f.id);
      est.candidatasDom = lista;
      est.candidatasRev = dados.revisao;
    }
    if (est.candidatasDom.length > dados.loja.size * FRACAO_CANDIDATAS_DOM) return dados.indice.consultar(caixa);
    const ids: string[] = [];
    for (const id of est.candidatasDom) {
      const c = dados.indice.caixaDe(id);
      if (c && caixasSeTocam(c, caixa)) ids.push(id);
    }
    return ids;
  }

  private itemBase(est: EstadoCamada, f: Feicao, forma: ItemDesenho['forma'], geometriaEmPx: Float64Array[], raioPx: number, estilo: EstiloVetor): ItemDesenho {
    return {
      camadaId: est.def.id, id: f.id, forma, geometriaEmPx, raioPx, estilo,
      selecionada: est.dados.selecionadas.has(f.id), feicao: f,
      ...(est.destaques.has(f.id) ? { destaque: true } : {})
    };
  }

  /**
   * A caixa da vista com uma folga de poucos px: o traço de uma feição com o envelope logo fora da vista ainda entra nela
   * (o índice é por envelope). Sem isto, o pan incremental e o quadro completo divergem na borda do canvas.
   */
  private caixaComFolga(vista: Vista): CaixaGeo {
    const c = vista.caixa;
    const lonPorPx = 360 / (256 * 2 ** vista.zoom);
    const mLon = lonPorPx * FOLGA_TRACO_PX;
    const mLat = mLon * Math.cos((((c.minLat + c.maxLat) / 2) * Math.PI) / 180);
    return { minLat: c.minLat - mLat, maxLat: c.maxLat + mLat, minLon: c.minLon - mLon, maxLon: c.maxLon + mLon };
  }

  /** A caixa cobre o envelope da camada inteira (então a lista não depende de onde a vista está)? */
  private cobreCamada(est: EstadoCamada, caixa: CaixaGeo): boolean {
    const envelope = est.dados.indice.envelope();
    return !!envelope && caixa.minLat <= envelope.minLat && caixa.maxLat >= envelope.maxLat &&
      caixa.minLon <= envelope.minLon && caixa.maxLon >= envelope.maxLon;
  }

  /** O que invalida uma lista guardada: dados, conjunto, estilo, seleção, destaque, prévia e definição da camada. */
  private versaoLista(est: EstadoCamada): string {
    return `${est.dados.revisao}|${est.dados.revisaoBase}|${est.revEstilo}|${est.revLista}`;
  }

  private listarCamada(est: EstadoCamada, vista: Vista, parte: ParteLista): CamadaDesenho {
    const { dados, def } = est;
    const querCanvas = parte !== 'dom';
    const querDom = parte !== 'canvas';
    const zoom = vista.zoom;
    this.prepararZoom(est, zoom);
    const caixaVista = this.caixaComFolga(vista);
    const ag = this.agrupadorAtivo(est, zoom); // antes do atalho: o agrupador atual serve ao hit-test e aos clusters
    // camada inteira na vista e nada mudou desde a última lista deste zoom: a mesma lista (zero iteração)
    const cobre = this.cobreCamada(est, caixaVista);
    const chaveGuardada = `${zoom}|${parte}`;
    const versao = this.versaoLista(est);
    const guardada = est.listasGuardadas.get(chaveGuardada);
    if (cobre && guardada && guardada.chave === versao) {
      if (parte === 'tudo') est.ultima = guardada.camada.estatisticas;
      return guardada.camada;
    }
    const ids = parte === 'dom' ? this.idsDom(est, caixaVista) : dados.indice.consultar(caixaVista);

    const marcas: ItemDesenho[] = [];
    const caixas: ItemDesenho[] = [];
    let nMiudas = 0;
    const areas: ItemDesenho[] = [];
    const linhas: ItemDesenho[] = [];
    const pontos: ItemDesenho[] = [];
    const dom: ItemDesenho[] = [];
    const st: EstatisticasCamada = { total: dados.loja.size, desenhadas: 0, marcasLOD: 0, miudas: 0, clusters: 0, marcadoresDom: 0, avaliacoesLOD: 0 };

    const adicionarRotulo = (f: Feicao): void => {
      if (!querDom || !this.rotulosVisiveis || !f.estilo?.mostrarRotulo || f.geometria.tipo === 'Text') return;
      const texto = textoRotulo(f, f.estilo.campoRotulo);
      const caixa = dados.indice.caixaDe(f.id);
      if (!texto || !caixa) return;
      // geometria em px de mundo: o desenhista de rótulos põe o texto no traço (linha), no miolo (área) ou ao lado (ponto)
      const { partes, raioPx } = this.partesDoRotulo(est, f, zoom);
      dom.push({
        camadaId: def.id, id: `rotulo:${f.id}`, forma: 'rotulo', geometriaEmPx: partes, raioPx, estilo: ESTILO_VAZIO,
        selecionada: false, feicao: f, texto, coordenada: [(caixa.minLat + caixa.maxLat) / 2, (caixa.minLon + caixa.maxLon) / 2]
      });
      st.marcadoresDom++;
    };

    const pontoIndividual = (f: Feicao): void => {
      const g = f.geometria;
      if (g.tipo !== 'Point') return;
      if (f.estilo?.icone) {
        if (!querDom) return;
        dom.push({ ...this.itemBase(est, f, 'icone', [], 0, ESTILO_VAZIO), coordenada: g.coordenada });
        st.marcadoresDom++;
        return;
      }
      if (!querCanvas) return;
      const geo = this.geometriaProjetada(est, f, zoom);
      if (!geo) return;
      pontos.push(this.itemPronto(est, f, geo, 'ponto'));
      st.desenhadas++;
    };

    for (const id of ids) { // o índice devolve cada id uma vez (o item atualizado fica obsoleto na árvore e só vale no delta)
      const oficial = dados.loja.get(id);
      if (!oficial || !dados.desenhavel(oficial)) continue;
      const previa = est.previas.get(id);
      // em edição: a sobreposição desenha
      if (previa) continue;
      const f = oficial;
      const g = f.geometria;
      if (g.tipo === 'Point') {
        if (ag && ag.emCluster(id)) {
          // em cluster: o canvas base não depende da seleção (a sobreposição desenha o ponto solto). Só o marcador DOM de ícone
          // (selecionado ou único restante da célula) precisa existir aqui, porque a sobreposição não desenha ícones.
          if (!f.estilo?.icone || !querDom || !this.soltoDoCluster(est, ag, id)) continue;
        }
        pontoIndividual(f);
        adicionarRotulo(f);
        continue;
      }
      if (g.tipo === 'Text') {
        if (!querDom) continue;
        dom.push({ ...this.itemBase(est, f, 'texto', [], 0, ESTILO_VAZIO), coordenada: g.coordenada });
        st.marcadoresDom++;
        continue;
      }
      if (!querCanvas) {
        adicionarRotulo(f); // só o rótulo: não projeta nem simplifica a forma
        continue;
      }
      // caminho quente da troca de vista: o item (marca ou forma) já montado neste zoom. A entrada sai do cache quando a
      // feição muda (`aposMudanca`), então o mesmo objeto `f` dispensa conferir LOD e revisão de novo. Item em par
      // oficial × prévia nunca é guardado (o par pode desfazer-se e a forma virar marca).
      const pronta = est.geom.get(id);
      const item = pronta?.item;
      if (item && item.feicao === f && pronta.revEstilo === est.revEstilo && !this.emPar(est, f) &&
        item.selecionada === dados.selecionadas.has(id) && (item.destaque === true) === est.destaques.has(id)) {
        if (item.forma === 'marca') {
          marcas.push(item);
          st.marcasLOD++;
          continue;
        }
        if (item.forma === 'caixa') caixas.push(item);
        else if (item.forma === 'linha' || (item.forma === 'curva' && !item.curvaFechada)) linhas.push(item);
        else areas.push(item);
        st.desenhadas++;
        if (pronta.miuda) nMiudas++;
        adicionarRotulo(f);
        continue;
      }
      const nivel = this.nivel(est, f, zoom);
      if (nivel === 'marca') {
        const item = this.itemMarca(est, f, zoom);
        if (item) {
          marcas.push(item);
          st.marcasLOD++;
        }
        continue;
      }
      const miuda = nivel === 'miuda';
      const geo = miuda ? this.geometriaMiuda(est, f, zoom) : this.geometriaProjetada(est, f, zoom);
      if (!geo) continue;
      const ehCurva = !!nosDaGeometria(g);
      if (miuda && g.tipo !== 'LineString') caixas.push(this.itemPronto(est, f, geo, 'caixa'));
      else if (ehCurva) (g.tipo === 'Polygon' ? areas : linhas).push(this.itemPronto(est, f, geo, 'curva'));
      else if (g.tipo === 'LineString') linhas.push(this.itemPronto(est, f, geo, 'linha'));
      else areas.push(this.itemPronto(est, f, geo, g.tipo === 'Circle' ? 'circulo' : 'poligono'));
      st.desenhadas++;
      if (miuda) nMiudas++;
      adicionarRotulo(f);
    }

    if (ag && querDom) this.listarClusters(est, vista, ag, dom, st, querDom);

    st.avaliacoesLOD = est.avaliacoesLOD;
    st.miudas = nMiudas;
    if (parte === 'tudo') est.ultima = st;
    // as marcas (até 100 mil) ficam no próprio array; só os grupos menores são copiados atrás delas
    const itens = marcas;
    for (const grupo of [caixas, areas, linhas, pontos, dom]) for (const it of grupo) itens.push(it);
    const camada: CamadaDesenho = { camadaId: def.id, zIndex: def.zIndex, opacidade: def.opacidade, itens, estatisticas: st };
    est.listasGuardadas.delete(chaveGuardada);
    if (cobre) {
      est.listasGuardadas.set(chaveGuardada, { chave: versao, camada });
      while (est.listasGuardadas.size > LISTAS_GUARDADAS) est.listasGuardadas.delete(est.listasGuardadas.keys().next().value as string);
    }
    return camada;
  }

  /**
   * Clusters da vista (marcadores DOM). Selecionado nunca entra em cluster; o cluster só aparece com o centro dentro da
   * vista e com 2 ou mais restantes. Os pontos individuais que a seleção solta (o selecionado e o único restante de uma
   * célula) são da sobreposição: o canvas base não depende da seleção.
   */
  private listarClusters(
    est: EstadoCamada, vista: Vista, ag: AgrupadorCluster, dom: ItemDesenho[], st: EstatisticasCamada, querDom: boolean
  ): void {
    const { dados, def } = est;
    for (const [chave, cel] of ag.celulasAgrupadas()) {
      const total = cel.membros.size;
      let nSel = 0;
      let lat = cel.somaLat;
      let lon = cel.somaLon;
      for (const m of cel.membros.values()) {
        if (dados.selecionadas.has(m.id)) {
          nSel++;
          lat -= m.coordenada[0];
          lon -= m.coordenada[1];
        }
      }
      const nRest = total - nSel;
      const centroTotal: LatLonPar = [cel.somaLat / total, cel.somaLon / total];
      if (!(centroTotal[0] >= vista.caixa.minLat - LIMITE_RECORTE_CAIXA && centroTotal[0] <= vista.caixa.maxLat + LIMITE_RECORTE_CAIXA &&
        centroTotal[1] >= vista.caixa.minLon - LIMITE_RECORTE_CAIXA && centroTotal[1] <= vista.caixa.maxLon + LIMITE_RECORTE_CAIXA)) continue;
      if (nRest < 2 || !querDom) continue;
      dom.push({
        camadaId: def.id, id: chave, forma: 'cluster', geometriaEmPx: [], raioPx: 0, estilo: ESTILO_VAZIO, selecionada: false,
        coordenada: [lat / nRest, lon / nRest], total, restantes: nRest
      });
      st.clusters++;
      st.marcadoresDom++;
    }
  }

  /** O ponto está dentro de um cluster neste zoom (não é desenhado nem clicável individualmente)? */
  public pontoAgrupado(camadaId: string, id: string): boolean {
    const est = this.camadas.get(camadaId);
    return !!est?.agrupador && est.agrupador.emCluster(id) && !est.dados.selecionadas.has(id);
  }

  /** O ponto de uma célula de cluster aparece solto: está selecionado ou é o único restante não selecionado? */
  private soltoDoCluster(est: EstadoCamada, ag: AgrupadorCluster, id: string): boolean {
    if (est.dados.selecionadas.has(id)) return true;
    const chave = ag.chaveDoPonto(id);
    const cel = chave === undefined ? undefined : ag.celula(chave);
    if (!cel) return false;
    let restantes = 0;
    for (const m of cel.membros.keys()) if (!est.dados.selecionadas.has(m)) restantes++;
    return restantes === 1;
  }

  /** Membros (id e coordenada) da célula de cluster: o clique no cluster enquadra o grupo. */
  public membrosDoCluster(camadaId: string, chave: string): Array<{ id: string; coordenada: LatLonPar }> {
    const est = this.camadas.get(camadaId);
    const cel = est?.agrupador?.celula(chave);
    return cel ? [...cel.membros.values()].map((m) => ({ id: m.id, coordenada: m.coordenada })) : [];
  }

  // ---------------------------------------------------------------- sobreposição (seleção, destaque, edição)

  /**
   * Itens da sobreposição: feições selecionadas, em edição ou destacadas, sempre em detalhe completo e com o estilo
   * de seleção. Custo O(selecionadas): selecionar não repinta o canvas base.
   */
  public listaSobreposicao(camadaId: string, vista: Vista): CamadaDesenho | null {
    const est = this.camadas.get(camadaId);
    if (!est || !vistaValida(vista)) return null;
    this.prepararZoom(est, vista.zoom);
    const itens: ItemDesenho[] = [];
    const ids = new Set<string>([...est.dados.selecionadas, ...est.previas.keys(), ...est.destaques]);
    // o único restante (não selecionado) de uma célula de cluster vira ponto individual: pertence à sobreposição
    const ag = est.agrupador;
    if (ag && est.dados.selecionadas.size > 0) {
      const celulas = new Set<string>();
      for (const id of est.dados.selecionadas) {
        const chave = ag.chaveDoPonto(id);
        if (chave !== undefined) celulas.add(chave);
      }
      for (const chave of celulas) {
        const cel = ag.celula(chave);
        if (!cel || cel.membros.size < 2) continue;
        const restantes = [...cel.membros.keys()].filter((m) => !est.dados.selecionadas.has(m));
        if (restantes.length === 1) ids.add(restantes[0]);
      }
    }
    for (const id of ids) {
      const original = est.dados.loja.get(id);
      if (!original || !est.dados.desenhavel(original)) continue;
      const previa = est.previas.get(id);
      const f = previa ?? original;
      const g = f.geometria;
      if (g.tipo === 'Text') continue; // marcadores DOM se atualizam pela própria camada
      if (g.tipo === 'Point' && f.estilo?.icone) continue;
      const caixa = previa ? null : est.dados.indice.caixaDe(id);
      if (caixa && !caixasSeTocam(caixa, vista.caixa)) continue;
      const sel = est.dados.selecionadas.has(id) || !!previa;
      if (!sel && !est.destaques.has(id) && !(g.tipo === 'Point' && ag?.emCluster(id))) continue; // só o restante único entra sem estar selecionado
      const geo = previa ? this.construirGeometria(est, f, vista.zoom, -1) : this.geometriaProjetada(est, f, vista.zoom);
      if (!geo) continue;
      const estilo = est.internador.interno(estiloVetorDe(f, est.def.estilo, sel, this.corSelecao));
      const ehCurva = !!nosDaGeometria(g);
      const forma = ehCurva ? 'curva' : g.tipo === 'LineString' ? 'linha' : g.tipo === 'Circle' ? 'circulo' : g.tipo === 'Point' ? 'ponto' : 'poligono';
      itens.push({
        camadaId, id, forma, geometriaEmPx: geo.partes, raioPx: geo.raioPx, estilo, selecionada: sel, feicao: f,
        ...(ehCurva ? { curvaFechada: g.tipo === 'Polygon' } : {}),
        ...(est.destaques.has(id) ? { destaque: true } : {})
      });
    }
    return {
      camadaId, zIndex: est.def.zIndex, opacidade: est.def.opacidade, itens,
      estatisticas: { total: est.dados.loja.size, desenhadas: itens.length, marcasLOD: 0, miudas: 0, clusters: 0, marcadoresDom: 0, avaliacoesLOD: est.avaliacoesLOD }
    };
  }

  /** A seleção da camada toca pontos sob agrupamento ativo? (então o conjunto de clusters muda e o base precisa refazer) */
  public selecaoAfetaAgrupamento(camadaId: string, ids: Iterable<string>): boolean {
    const est = this.camadas.get(camadaId);
    if (!est || !est.agrupador) return false;
    for (const id of ids) if (est.dados.loja.get(id)?.geometria.tipo === 'Point') return true;
    return false;
  }
}
