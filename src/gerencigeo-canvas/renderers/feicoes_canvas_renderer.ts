import L from 'leaflet';
import { garantirSubPane, nomePane } from '../layer_pane_ops';
import type { CanvasLayerDef, CanvasRenderContext } from '../types';
import type { Feicao, LatLonPar } from '../feature_types';
import type { CaixaGeo } from '../feature_indice';
import { feicaoNoPonto } from '../feature_amostra';
import { registrarFonteHit, removerFonteHit, type FonteHit } from '../layer_hit_test';
import { MotorFormas } from '../motor/motor-formas';
import { latLonDoMundo, projetarEm, escalaDoZoom } from '../motor/geometria-px';
import type { AquecimentoMotor } from '../motor/motor-formas';
import type { CamadaDesenho, DefCamadaMotor, ItemDesenho, ListaDesenho, Vista } from '../motor/tipos';
import { PintorCanvas2D, contarItensCanvas, type RegiaoPx } from './renderizador_formas';
import { CanvasFormas, type QuadroCanvas, type TarefaQuadro } from './canvas_formas_leaflet';
import { agendaFormas, type TarefaFatiada } from './agenda_fatias';
import { iconeCluster, iconeSvg, iconeTexto } from './marcadores_feicoes';
import { selecaoVisual } from './selecao_visual';
import type { DeltaFeicoes } from './feicoes_renderer';
import type { EstatisticasFeicoes, IRenderizadorFeicoes } from './renderizador_feicoes_tipos';
import { perfilDe, type PerfilQualidade } from '../qualidade';
import { criarMedidor, estiloRotuloDe, pintarRotulos, posicionarRotulos, textoParaRotulo, type EntradaRotulo } from '../rotulos';
import { corCad } from '../cores_cad';

/*
 * Renderizador de feições em Canvas 2D (`renderizador="canvas"`). Três camadas, de baixo para cima:
 *
 *   motor (headless)  →  renderizador (pinta)  →  ponte Leaflet (esta classe)
 *
 * O Leaflet continua dono do mapa (tiles, pan, zoom, eventos) e deixa de ter um objeto por forma: cada camada tem um
 * canvas no próprio pane (z-order, opacidade de grupo, visibilidade e bloqueio seguem o pane, como no caminho
 * `leaflet`), e UM canvas de sobreposição por mapa (seleção, destaque e edição), de modo que selecionar não repinta a
 * base. Pan: o canvas se move por CSS com o mapa e é repintado no fim do movimento.
 *
 * Seguem como marcadores DOM do Leaflet (dependem de CSS e de arraste), limitados à vista pelo motor: ponto com ícone
 * SVG, `Text` (selo/halo), cluster e rótulo permanente. Curvas Bézier são pintadas no Canvas 2D com `bezierCurveTo`.
 * O clique nas formas vem do hit-test central do mapa (`layer_hit_test`, via `FonteHit`).
 */

const PANE_SOBREPOSICAO = 'cad-formas-sobreposicao';
const Z_SOBREPOSICAO = '7000';
/** Rótulos (texto com halo e anticolisão de todas as camadas): acima das formas e dos marcadores, abaixo da seleção. */
const PANE_ROTULOS = 'cad-formas-rotulos';
const Z_ROTULOS = '6500';
/** Tolerância (px) de clique em formas pintadas no canvas. */
const TOLERANCIA_CLIQUE_PX = 8;
/** Folga (px) ao redor de uma faixa exposta no pan incremental: o traço de uma feição vizinha pode entrar na faixa. */
const MARGEM_FAIXA_PX = 8;
/** Edição de até tantas feições repinta só as regiões delas; acima, o quadro inteiro. */
const MAX_FEICOES_REGIAO_SUJA = 16;
/** Se as regiões sujas somam mais que esta fração do canvas, repintar tudo custa quase o mesmo e é mais simples. */
const FRACAO_MAX_REGIAO_SUJA = 0.25;
/** Quantas formas empilhadas no mesmo ponto o clique alterna. */
const LIMITE_EMPILHADAS = 20;

const agendarQuadro: (cb: () => void) => void =
  typeof requestAnimationFrame === 'function' ? (cb) => { requestAnimationFrame(cb); } : (cb) => { setTimeout(cb, 16); };

/** O rótulo não é marcador DOM: é pintado no canvas de rótulos do mapa (halo, rotação e anticolisão). */
const FORMAS_DOM = new Set<ItemDesenho['forma']>(['icone', 'texto', 'cluster']);
/** Marcadores DOM postos entre duas consultas ao relógio na sincronização fatiada. */
const LOTE_DOM = 32;
/** O relógio dos prazos da agenda (motor, pintor e marcadores medem o tempo pelo mesmo relógio). */
const agoraAgenda = (): number => agendaFormas.agora();

interface MarcadorDom {
  layer: L.Layer;
  fonte: Feicao | null;
  selecionada: boolean;
  assinatura: string;
}

interface Estado {
  layerDef: CanvasLayerDef;
  map: L.Map;
  context: CanvasRenderContext;
  grupo: L.LayerGroup;
  motor: MotorFormas;
  base: CanvasFormas;
  pintor: PintorCanvas2D;
  quadro: QuadroCanvas | null;
  interativo: boolean;
  dom: Map<string, MarcadorDom>;
  fonteHit: FonteHit | null;
  agendadoDom: boolean;
  vivo: boolean;
  /** Última lista de desenho da camada (estatísticas e comparação com o caminho `leaflet`). */
  ultima: CamadaDesenho | null;
  /** Chaves na agenda de fatias: sincronização dos marcadores DOM e aquecimento dos zooms vizinhos. */
  chaveDom: object;
  chaveAquecer: object;
  /** A próxima pintura completa vem do redesenho adiado: os marcadores DOM vão para a agenda, em fatias. */
  domNaAgenda: boolean;
  /** Rótulos da vista atual (geometria em px de mundo no `zoom`), lidos pelo canvas de rótulos do mapa. */
  rotulos: { zoom: number; itens: ItemDesenho[] } | null;
}

/** Sobreposição compartilhada por mapa: seleção, destaque e edição de todas as camadas. */
interface Sobreposicao {
  canvas: CanvasFormas;
  estados: Set<Estado>;
  pintor: PintorCanvas2D;
  quadro: QuadroCanvas | null;
  agendado: boolean;
  noMapa: boolean;
}

const sobreposicoes = new WeakMap<L.Map, Sobreposicao>();
/** Marcador de cluster -> chave da célula que ele mostra agora (o marcador é reaproveitado entre clusters). */
const chavesCluster = new WeakMap<L.Marker, string>();

function vistaDe(q: QuadroCanvas): Vista {
  return { caixa: q.caixa, zoom: q.zoom, larguraPx: q.larguraPx, alturaPx: q.alturaPx, dpr: q.dpr, origemPx: q.origemPx };
}

/** Ponto que mudou só de nome/estilo/propriedades: mesma posição e visibilidade (o agrupamento não se altera). */
function mesmoPonto(a: Feicao | undefined, b: Feicao | undefined): boolean {
  if (!a || !b || a.geometria?.tipo !== 'Point' || b.geometria?.tipo !== 'Point') return false;
  const ca = a.geometria.coordenada;
  const cb = b.geometria.coordenada;
  return ca[0] === cb[0] && ca[1] === cb[1] && !!a.oculta === !!b.oculta && !!a.excluida === !!b.excluida &&
    a.propriedades?.status === b.propriedades?.status;
}

/** Junta regiões que se tocam ou se sobrepõem (a feição antes e depois da edição ocupa quase o mesmo lugar). */
function fundirRegioes(regioes: RegiaoPx[]): RegiaoPx[] {
  const lista = regioes.slice();
  for (let mudou = true; mudou;) {
    mudou = false;
    for (let i = 0; i < lista.length && !mudou; i++) {
      for (let j = i + 1; j < lista.length; j++) {
        const a = lista[i];
        const b = lista[j];
        if (a.x > b.x + b.largura || b.x > a.x + a.largura || a.y > b.y + b.altura || b.y > a.y + a.altura) continue;
        const x = Math.min(a.x, b.x);
        const y = Math.min(a.y, b.y);
        lista[i] = { x, y, largura: Math.max(a.x + a.largura, b.x + b.largura) - x, altura: Math.max(a.y + a.altura, b.y + b.altura) - y };
        lista.splice(j, 1);
        mudou = true;
        break;
      }
    }
  }
  return lista;
}

const mapaCarregado = (map: L.Map): boolean => !!(map as unknown as { _loaded?: boolean })._loaded;

function sobreposicaoDe(map: L.Map): Sobreposicao {
  const existente = sobreposicoes.get(map);
  if (existente) return existente;
  const sob = { estados: new Set<Estado>(), quadro: null, agendado: false, noMapa: false } as unknown as Sobreposicao;
  sob.pintor = new PintorCanvas2D({
    camada: () => null,
    sobreposicao: () => (sob.quadro ? { ctx: sob.quadro.ctx, largura: sob.quadro.larguraPx, altura: sob.quadro.alturaPx, dpr: sob.quadro.dpr } : null)
  });
  sob.canvas = new CanvasFormas({ pane: PANE_SOBREPOSICAO, padding: 0.1 }, (q) => {
    sob.quadro = q;
    const vista = vistaDe(q);
    const camadas: CamadaDesenho[] = [];
    for (const e of [...sob.estados].sort((a, b) => a.layerDef.zIndex - b.layerDef.zIndex)) {
      if (!e.vivo || !e.layerDef.visivel) continue;
      e.motor.corSelecao = corCad(e.map, 'selecao');
      const c = e.motor.listaSobreposicao(e.layerDef.id, vista);
      if (c && c.itens.length > 0) camadas.push(c);
    }
    if (q.branco && camadas.length === 0) return false; // sem seleção nem destaque: não toca no canvas
    sob.pintor.desenhar({ vista, origem: q.origemPx, camadas }, vista, { alvo: 'sobreposicao' });
    return camadas.length > 0;
  });
  sobreposicoes.set(map, sob);
  return sob;
}

function anexarSobreposicao(map: L.Map, sob: Sobreposicao): void {
  if (sob.noMapa) return;
  sob.noMapa = true;
  map.whenReady(() => {
    if (!map.getPane(PANE_SOBREPOSICAO)) {
      const p = map.createPane(PANE_SOBREPOSICAO);
      p.style.zIndex = Z_SOBREPOSICAO;
      p.style.pointerEvents = 'none';
    }
    if (sobreposicoes.get(map) === sob) map.addLayer(sob.canvas);
  });
}

function pedirSobreposicao(sob: Sobreposicao): void {
  if (sob.agendado) return;
  sob.agendado = true;
  agendarQuadro(() => {
    sob.agendado = false;
    if (sob.noMapa) sob.canvas.pintar();
  });
}


/** Canvas de rótulos compartilhado por mapa: todas as camadas disputam o mesmo espaço (anticolisão entre camadas). */
interface CamadaRotulos {
  canvas: CanvasFormas;
  estados: Set<Estado>;
  agendado: boolean;
  noMapa: boolean;
}

const camadasRotulos = new WeakMap<L.Map, CamadaRotulos>();

/** Entrada de rótulo por item: o item é imutável por vista, então estilo e texto não são refeitos a cada pintura. */
const entradasDeRotulo = new WeakMap<ItemDesenho, EntradaRotulo | null>();

function entradaDoRotulo(it: ItemDesenho): EntradaRotulo | null {
  const guardada = entradasDeRotulo.get(it);
  if (guardada !== undefined) return guardada;
  const nova = montarEntradaDoRotulo(it);
  entradasDeRotulo.set(it, nova);
  return nova;
}

function montarEntradaDoRotulo(it: ItemDesenho): EntradaRotulo | null {
  const g = it.feicao?.geometria;
  const texto = textoParaRotulo(it.texto);
  if (!g || !texto || it.geometriaEmPx.length === 0) return null;
  const tipo = g.tipo === 'Point' ? 'ponto' : g.tipo === 'LineString' ? 'linha' : 'area';
  return { id: it.id, texto, tipo, partes: it.geometriaEmPx, raioPx: it.raioPx, estilo: estiloRotuloDe(it.feicao?.estilo) };
}

function rotulosDe(map: L.Map): CamadaRotulos {
  const existente = camadasRotulos.get(map);
  if (existente) return existente;
  const cr = { estados: new Set<Estado>(), agendado: false, noMapa: false } as unknown as CamadaRotulos;
  cr.canvas = new CanvasFormas({ pane: PANE_ROTULOS, padding: 0.1 }, (q) => {
    const dpr = q.dpr > 0 ? q.dpr : 1;
    if (!q.branco) {
      q.ctx.setTransform(1, 0, 0, 1, 0, 0);
      q.ctx.clearRect(0, 0, Math.ceil(q.larguraPx * dpr), Math.ceil(q.alturaPx * dpr));
    }
    const entradas: EntradaRotulo[] = [];
    for (const e of [...cr.estados].sort((a, b) => b.layerDef.zIndex - a.layerDef.zIndex)) { // camada de cima escolhe primeiro
      // rótulos de outro zoom (a troca de zoom ainda não chegou à camada) ficam fora: a sincronização pede nova pintura
      if (!e.vivo || !e.layerDef.visivel || !e.rotulos || e.rotulos.zoom !== q.zoom) continue;
      for (const it of e.rotulos.itens) {
        const en = entradaDoRotulo(it);
        if (en) entradas.push(en);
      }
    }
    if (entradas.length === 0) return false;
    q.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const lista = posicionarRotulos(entradas, {
      origemX: q.origemPx.x, origemY: q.origemPx.y, larguraPx: q.larguraPx, alturaPx: q.alturaPx, zoom: q.zoom, medir: criarMedidor(q.ctx)
    });
    pintarRotulos(q.ctx, lista);
    return lista.length > 0;
  });
  camadasRotulos.set(map, cr);
  return cr;
}

function anexarRotulos(map: L.Map, cr: CamadaRotulos): void {
  if (cr.noMapa) return;
  cr.noMapa = true;
  map.whenReady(() => {
    if (!map.getPane(PANE_ROTULOS)) {
      const p = map.createPane(PANE_ROTULOS);
      p.style.zIndex = Z_ROTULOS;
      p.style.pointerEvents = 'none';
    }
    if (camadasRotulos.get(map) === cr) map.addLayer(cr.canvas);
  });
}

function pedirRotulos(cr: CamadaRotulos): void {
  if (cr.agendado) return;
  cr.agendado = true;
  agendarQuadro(() => {
    cr.agendado = false;
    if (cr.noMapa) cr.canvas.pintar();
  });
}

/** Perfil de qualidade do contexto (`alta` se ausente ou se a leitura falhar: Regra #0). */
function perfilDoContexto(context: CanvasRenderContext): PerfilQualidade {
  try {
    return context.qualidade?.() ?? perfilDe('alta');
  } catch {
    return perfilDe('alta');
  }
}

export class FeicoesCanvasRenderer implements IRenderizadorFeicoes {
  private estados = new WeakMap<L.LayerGroup, Estado>();
  /** Por definição de camada, para a seleção sobreviver à recriação do grupo (ocultar e exibir a camada). */
  private selecionadas = selecaoVisual;

  // ---------------------------------------------------------------- ILayerRenderer

  public render(layerDef: CanvasLayerDef, map: L.Map, context: CanvasRenderContext): L.LayerGroup {
    const grupo = L.layerGroup();
    const motor = new MotorFormas();
    const perfil = perfilDoContexto(context);
    motor.definirQualidade({ limiteMarcaPx: perfil.limiteMarcaPx, limiteMiudaPx: perfil.limiteMiudaPx, toleranciaPx: perfil.toleranciaPx });
    try { motor.definirRotulosVisiveis(context.rotulosVisiveis?.() !== false); } catch { /* Regra #0: mantém visíveis */ }
    const regra = context.regraVersoes;
    if (regra) motor.definirRegra(Object.assign((f: Feicao, comOficial: Set<string>) => regra.visivel(f, comOficial), { soPrevias: true }));
    motor.definirCamada(this.defMotor(layerDef));
    motor.definirFeicoes(layerDef.id, this.feicoesDe(layerDef));
    const sel = this.selecionadas.get(layerDef);
    if (sel) motor.selecionar(layerDef.id, sel);

    const estado = {
      layerDef, map, context, grupo, motor, interativo: layerDef.interativo && !layerDef.bloqueada, quadro: null, dom: new Map(), fonteHit: null,
      agendadoDom: false, vivo: true, ultima: null, chaveDom: {}, chaveAquecer: {}, domNaAgenda: false, rotulos: null
    } as unknown as Estado;
    estado.pintor = new PintorCanvas2D({
      camada: () => (estado.quadro ? { ctx: estado.quadro.ctx, largura: estado.quadro.larguraPx, altura: estado.quadro.alturaPx, dpr: estado.quadro.dpr } : null),
      sobreposicao: () => null
    });
    estado.pintor.definirTracejado(perfil.tracejado);
    if (!map.getPane(nomePane(layerDef.id))) map.createPane(nomePane(layerDef.id));
    estado.base = new CanvasFormas(
      { pane: nomePane(layerDef.id), padding: 0.1, incremental: true, dprMaximo: perfil.dprMaximo },
      (q) => this.pintarBase(estado, q),
      (q) => this.redesenhoBase(estado, q)
    );
    this.estados.set(grupo, estado);

    // o canvas só entra com o mapa já com vista (o Leaflet exige centro e zoom para dimensionar o canvas)
    map.whenReady(() => {
      if (estado.vivo) grupo.addLayer(estado.base);
    });
    const sob = sobreposicaoDe(map);
    sob.pintor.definirTracejado(perfil.tracejado);
    sob.canvas.definirDprMaximo(perfil.dprMaximo);
    sob.estados.add(estado);
    anexarSobreposicao(map, sob);
    const cr = rotulosDe(map);
    cr.estados.add(estado);
    anexarRotulos(map, cr);
    this.registrarHit(estado);
    return grupo;
  }

  public update(
    layerDef: CanvasLayerDef,
    grupo: L.Layer | L.LayerGroup,
    changes: Partial<CanvasLayerDef>,
    context: CanvasRenderContext,
    _map: L.Map
  ): void {
    const estado = this.estados.get(grupo as L.LayerGroup);
    if (!estado) return;
    estado.layerDef = layerDef;
    estado.context = context;
    estado.interativo = layerDef.interativo && !layerDef.bloqueada;
    const crRotulos = camadasRotulos.get(estado.map);
    if (crRotulos) pedirRotulos(crRotulos); // visibilidade e ordem da camada decidem quais rótulos aparecem
    // opacidade, zIndex, visibilidade e bloqueio são do pane da camada (o LayerManager os aplica)
    if (changes.dados === undefined && changes.estilo === undefined && changes.interativo === undefined && changes.bloqueada === undefined) return;
    estado.motor.definirCamada(this.defMotor(layerDef));
    // Edição pequena (delta, sem mudar estilo da camada): só a região das feições mudadas é repintada, não a vista inteira
    let sujas: RegiaoPx[] | null = null;
    if (changes.dados !== undefined) {
      const lista = this.feicoesDe(layerDef);
      const delta = (layerDef.dados as { delta?: DeltaFeicoes } | undefined)?.delta;
      if (delta) {
        const antes = changes.estilo === undefined && changes.interativo === undefined && changes.bloqueada === undefined
          ? this.fotoAntesDoDelta(estado, delta) : null;
        estado.motor.aplicarDelta(layerDef.id, lista, delta);
        sujas = antes ? this.regioesSujas(estado, delta, antes) : null;
      } else estado.motor.definirFeicoes(layerDef.id, lista);
      const sel = this.selecionadas.get(layerDef);
      if (sel) for (const id of [...sel]) if (!estado.motor.feicao(layerDef.id, id)) sel.delete(id);
    }
    if (changes.estilo !== undefined || changes.interativo !== undefined || changes.bloqueada !== undefined) {
      for (const m of estado.dom.values()) estado.grupo.removeLayer(m.layer); // reconstrói com o estilo e a interatividade novos
      estado.dom.clear();
    }
    if (sujas && estado.base.repintarRegioes(sujas)) return;
    this.pedirBase(estado);
  }

  /** As feições do delta como eram antes dele e as caixas delas (o delta troca a loja); `null` se o parcial não vale. */
  private fotoAntesDoDelta(estado: Estado, delta: DeltaFeicoes): Array<{ f: Feicao; caixa: CaixaGeo | undefined }> | null {
    const total = (delta.mudadas?.length ?? 0) + (delta.removidas?.length ?? 0);
    if (total === 0 || total > MAX_FEICOES_REGIAO_SUJA) return null;
    const id = estado.layerDef.id;
    const foto: Array<{ f: Feicao; caixa: CaixaGeo | undefined }> = [];
    for (const i of [...(delta.removidas ?? []), ...(delta.mudadas ?? []).map((f) => f?.id)]) {
      if (typeof i !== 'string') continue;
      const f = estado.motor.feicao(id, i);
      if (f) foto.push({ f, caixa: estado.motor.caixaDe(id, i) });
    }
    return foto;
  }

  /**
   * Regiões do canvas (px CSS) a apagar e repintar depois do delta, ou `null` para repintar tudo (mais que o pouco que o
   * delta pode mexer, pontos que entram ou saem do agrupamento, região grande demais, quadro indisponível).
   */
  private regioesSujas(estado: Estado, delta: DeltaFeicoes, antes: Array<{ f: Feicao; caixa: CaixaGeo | undefined }>): RegiaoPx[] | null {
    const q = estado.base.quadroAtual();
    if (!q || !(q.larguraPx > 0) || !(q.alturaPx > 0)) return null;
    const id = estado.layerDef.id;
    const antigas = new Map(antes.map((a) => [a.f.id, a]));
    const caixas: Array<{ caixa: CaixaGeo; espessura: number }> = [];
    const espessuraDe = (f: Feicao): number => {
      const e = Number((f.estilo as { espessuraTraco?: unknown } | undefined)?.espessuraTraco);
      return Number.isFinite(e) && e > 0 ? Math.min(e, 64) : 2;
    };
    const ids = new Set<string>();
    for (const r of delta.removidas ?? []) if (typeof r === 'string') ids.add(r);
    for (const m of delta.mudadas ?? []) if (m && typeof m.id === 'string') ids.add(m.id);
    for (const fid of ids) {
      const antiga = antigas.get(fid);
      const nova = estado.motor.feicao(id, fid);
      // Ponto: entra no agrupamento (clusters) pela posição e visibilidade. Só vale o parcial se isso não mudou.
      const ehPonto = antiga?.f.geometria?.tipo === 'Point' || nova?.geometria?.tipo === 'Point';
      if (ehPonto && !mesmoPonto(antiga?.f, nova)) return null;
      if (antiga?.caixa) caixas.push({ caixa: antiga.caixa, espessura: espessuraDe(antiga.f) });
      const caixaNova = nova ? estado.motor.caixaDe(id, fid) : undefined;
      if (nova && caixaNova) caixas.push({ caixa: caixaNova, espessura: espessuraDe(nova) });
    }
    const escala = escalaDoZoom(q.zoom);
    const p = new Float64Array(2);
    const regioes: RegiaoPx[] = [];
    let area = 0;
    for (const { caixa, espessura } of caixas) {
      const folga = MARGEM_FAIXA_PX + espessura;
      projetarEm(p, 0, caixa.maxLat, caixa.minLon, escala); // canto superior esquerdo (norte, oeste)
      const x0 = p[0]; const y0 = p[1];
      projetarEm(p, 0, caixa.minLat, caixa.maxLon, escala); // canto inferior direito
      const x1 = p[0]; const y1 = p[1];
      if (![x0, y0, x1, y1].every(Number.isFinite)) return null;
      const x = Math.max(0, Math.floor(Math.min(x0, x1) - q.origemPx.x - folga));
      const y = Math.max(0, Math.floor(Math.min(y0, y1) - q.origemPx.y - folga));
      const fimX = Math.min(q.larguraPx, Math.ceil(Math.max(x0, x1) - q.origemPx.x + folga));
      const fimY = Math.min(q.alturaPx, Math.ceil(Math.max(y0, y1) - q.origemPx.y + folga));
      if (fimX <= x || fimY <= y) continue; // fora do canvas: nada a repintar
      area += (fimX - x) * (fimY - y);
      if (area > q.larguraPx * q.alturaPx * FRACAO_MAX_REGIAO_SUJA) return null;
      regioes.push({ x, y, largura: fimX - x, altura: fimY - y });
    }
    return fundirRegioes(regioes);
  }

  /** Apaga uma região do canvas (px CSS), com a transformação neutra: o pintor refaz a dele em cada passo. */
  private apagarRegiao(q: QuadroCanvas, r: RegiaoPx): void {
    q.ctx.save();
    q.ctx.setTransform(1, 0, 0, 1, 0, 0);
    q.ctx.clearRect(r.x * q.dpr, r.y * q.dpr, r.largura * q.dpr, r.altura * q.dpr);
    q.ctx.restore();
  }

  public destroy(grupo: L.Layer | L.LayerGroup, map: L.Map): void {
    const g = grupo as L.LayerGroup;
    const estado = this.estados.get(g);
    if (estado) {
      estado.vivo = false;
      agendaFormas.cancelar(estado.chaveDom);
      agendaFormas.cancelar(estado.chaveAquecer);
      if (estado.fonteHit) removerFonteHit(estado.map, estado.layerDef.id, estado.fonteHit);
      estado.fonteHit = null;
      const sob = sobreposicoes.get(estado.map);
      if (sob) {
        sob.estados.delete(estado);
        pedirSobreposicao(sob);
      }
      const cr = camadasRotulos.get(estado.map);
      if (cr) {
        cr.estados.delete(estado);
        estado.rotulos = null;
        pedirRotulos(cr);
      }
      estado.pintor.destruir();
      estado.dom.clear();
    }
    g.clearLayers();
    this.estados.delete(g);
    if (map.hasLayer(g)) map.removeLayer(g);
  }

  // ---------------------------------------------------------------- API usada pelo gerenciador de feições

  public reavaliarVersoes(grupo: L.LayerGroup): void {
    const estado = this.estados.get(grupo);
    if (!estado) return;
    estado.motor.reavaliarVersoes(estado.layerDef.id);
    this.pedirBase(estado);
  }

  public feicaoVisivel(grupo: L.LayerGroup, f: Feicao): boolean {
    const estado = this.estados.get(grupo);
    return !estado || estado.motor.feicaoVisivel(estado.layerDef.id, f);
  }

  public consultarProximas(grupo: L.LayerGroup, caixa: CaixaGeo): Feicao[] {
    const estado = this.estados.get(grupo);
    return estado ? estado.motor.consultarCaixa(estado.layerDef.id, caixa) : [];
  }

  /** Geometria provisória (arrasto de vértice): a feição sai do base e a sobreposição a mostra com a geometria nova. */
  public previsualizar(grupo: L.LayerGroup, f: Feicao): void {
    this.previsualizarLote(grupo, [f]);
  }

  /** Várias geometrias provisórias: uma só repintura da base e da sobreposição para o lote inteiro. */
  public previsualizarLote(grupo: L.LayerGroup, feicoes: readonly Feicao[]): void {
    const estado = this.estados.get(grupo);
    if (!estado || feicoes.length === 0) return;
    const id = estado.layerDef.id;
    let precisaBase = false;
    for (const f of feicoes) {
      if (!estado.motor.temPrevia(id, f.id)) precisaBase = true;
      estado.motor.previsualizar(id, f);
    }
    if (precisaBase) this.pedirBase(estado);
    const sob = sobreposicoes.get(estado.map);
    if (sob) pedirSobreposicao(sob);
  }

  /**
   * Marca como selecionadas as feições `ids` da camada. O custo é O(mudanças): a seleção só repinta a sobreposição e
   * atualiza os marcadores DOM afetados; a base só é refeita se um ponto sob cluster entrou ou saiu da seleção.
   */
  public aplicarSelecao(grupo: L.LayerGroup, ids: Set<string>): void {
    const estado = this.estados.get(grupo);
    if (!estado) return;
    const camadaId = estado.layerDef.id;
    this.selecionadas.set(estado.layerDef, new Set(ids));
    const { entrou, saiu } = estado.motor.selecionar(camadaId, ids);
    if (entrou.length === 0 && saiu.length === 0) return;
    const mudadas = [...entrou, ...saiu];
    for (const id of mudadas) this.atualizarSelecaoDom(estado, id);
    // ponto sob cluster: a contagem do cluster muda (DOM). O canvas base não depende da seleção: nunca é repintado por ela
    if (estado.motor.selecaoAfetaAgrupamento(camadaId, mudadas)) this.pedirDom(estado);
    const sob = sobreposicoes.get(estado.map);
    if (sob) pedirSobreposicao(sob);
  }

  public estatisticas(grupo: L.LayerGroup): EstatisticasFeicoes | null {
    const estado = this.estados.get(grupo);
    if (!estado) return null;
    const c = this.listaAtual(estado);
    const st = c?.estatisticas ?? estado.motor.estatisticas(estado.layerDef.id);
    if (!st) return null;
    return {
      total: st.total, materializadas: st.desenhadas + st.marcadoresDom, marcasLOD: st.marcasLOD, clusters: st.clusters,
      avaliacoesLOD: st.avaliacoesLOD, desenhadas: st.desenhadas, marcadoresDom: st.marcadoresDom, canvases: 2, renderizador: 'canvas'
    };
  }

  /** Detalhe completo = formas, marcadores DOM e as selecionadas (a sobreposição as desenha inteiras); marca = LOD. */
  public idsDesenhados(grupo: L.LayerGroup): { materializadas: string[]; marcas: string[] } | null {
    const estado = this.estados.get(grupo);
    if (!estado) return null;
    const c = this.listaAtual(estado);
    if (!c) return { materializadas: [], marcas: [] };
    const sel = estado.motor.selecionadas(estado.layerDef.id);
    const materializadas = new Set<string>();
    const marcas = new Set<string>();
    for (const it of c.itens) {
      if (it.forma === 'cluster' || it.forma === 'rotulo') continue;
      if (it.forma === 'marca') {
        if (sel.has(it.id)) materializadas.add(it.id);
        else marcas.add(it.id);
      } else materializadas.add(it.id);
    }
    // a sobreposição desenha em detalhe completo o que a seleção solta (inclui pontos de cluster)
    const q = estado.base.quadroAtual();
    const sobre = q ? estado.motor.listaSobreposicao(estado.layerDef.id, vistaDe(q)) : null;
    for (const it of sobre?.itens ?? []) materializadas.add(it.id);
    return { materializadas: [...materializadas].sort(), marcas: [...marcas].sort() };
  }

  /** Repinta já (testes e benchmark; no uso normal o repaint é agendado por quadro). */
  public redesenharAgora(grupo: L.LayerGroup): void {
    const estado = this.estados.get(grupo);
    if (!estado) return;
    estado.base.pintar();
    sobreposicoes.get(estado.map)?.canvas.pintar();
  }

  // ---------------------------------------------------------------- pintura

  private defMotor(layerDef: CanvasLayerDef): DefCamadaMotor {
    return {
      id: layerDef.id, zIndex: layerDef.zIndex, opacidade: layerDef.opacidade, visivel: layerDef.visivel,
      interativo: layerDef.interativo, bloqueada: layerDef.bloqueada, estilo: layerDef.estilo ?? {}
    };
  }

  private feicoesDe(layerDef: CanvasLayerDef): Feicao[] {
    const d = layerDef.dados;
    const lista = Array.isArray(d) ? d : d?.feicoes;
    return Array.isArray(lista) ? (lista as Feicao[]) : [];
  }

  /** Repinta a base pela agenda (redesenho adiado e fatiado; vários pedidos seguidos viram um). */
  private pedirBase(estado: Estado): void {
    if (!estado.vivo) return;
    estado.base.redesenhar();
  }

  /** Sincroniza só os marcadores DOM com a vista atual (clusters, ícones, textos, rótulos), sem repintar o canvas. */
  private pedirDom(estado: Estado): void {
    if (estado.agendadoDom || !estado.vivo) return;
    estado.agendadoDom = true;
    agendarQuadro(() => {
      estado.agendadoDom = false;
      if (!estado.vivo) return;
      const q = estado.base.quadroAtual();
      if (!q) return;
      const dom = estado.motor.listaDesenho(vistaDe(q), { camadas: [estado.layerDef.id], parte: 'dom' }).camadas[0];
      if (dom) this.sincronizarDom(estado, dom);
    });
  }

  /** Lista do quadro atual da camada (sem pintar). */
  private listaAtual(estado: Estado): CamadaDesenho | null {
    const q = estado.base.quadroAtual();
    if (!q) return estado.ultima;
    return estado.motor.listaDesenho(vistaDe(q), { camadas: [estado.layerDef.id] }).camadas[0] ?? null;
  }

  /** A vista de uma faixa exposta no pan incremental (a origem continua sendo a do canvas inteiro). */
  private vistaDaFaixa(q: QuadroCanvas, r: RegiaoPx): Vista {
    const m = MARGEM_FAIXA_PX;
    const [latSup, lonEsq] = latLonDoMundo(q.origemPx.x + r.x - m, q.origemPx.y + r.y - m, q.zoom);
    const [latInf, lonDir] = latLonDoMundo(q.origemPx.x + r.x + r.largura + m, q.origemPx.y + r.y + r.altura + m, q.zoom);
    return {
      ...vistaDe(q), larguraPx: r.largura, alturaPx: r.altura,
      caixa: { minLat: latInf, maxLat: latSup, minLon: lonEsq, maxLon: lonDir }
    };
  }

  /**
   * Pinta um quadro. Quadro completo: lista e pintura da vista inteira. Pan incremental (o bitmap já foi deslocado pelo
   * host): só as faixas expostas são listadas e pintadas, recortadas na faixa; os marcadores DOM acompanham a vista
   * inteira (são poucos e não custam projeção nem simplificação).
   */
  private pintarBase(estado: Estado, q: QuadroCanvas): number | boolean {
    if (!estado.vivo) return !q.branco;
    estado.quadro = q;
    const id = estado.layerDef.id;
    // Devolve quantos itens ficaram no bitmap (numa faixa, quantos entraram): o host usa a contagem para decidir, no
    // próximo pan, entre deslocar o bitmap e repintar tudo. Canvas em branco e nada a desenhar: o pintor nem é chamado
    // (até o `clearRect` faria o navegador reenviar o canvas ao compositor).
    let pintados: number | boolean;
    if (!q.regioes) {
      const vista = vistaDe(q);
      const lista: ListaDesenho = estado.motor.listaDesenho(vista, { camadas: [id] });
      const camada = lista.camadas[0] ?? null;
      const n = contarItensCanvas(camada);
      if (!camada) pintados = !q.branco; // camada fora da lista: o pintor não limparia nada
      else if (n === 0 && q.branco) pintados = 0;
      else {
        estado.pintor.desenhar(lista, vista);
        pintados = n;
      }
      estado.ultima = camada;
      if (camada && estado.domNaAgenda) agendaFormas.agendar(estado.chaveDom, this.sincronizacaoDom(estado, camada));
      else if (camada) this.sincronizarDom(estado, camada);
    } else {
      // o host já deslocou o bitmap (ou não, se estava em branco): as faixas expostas estão vazias
      pintados = 0;
      for (const r of q.regioes) {
        // região suja (dados mudaram): apaga o conteúdo antigo dela; a lista abaixo repinta o que a toca
        if (q.suja) this.apagarRegiao(q, r);
        const vista = this.vistaDaFaixa(q, r);
        const lista = estado.motor.listaDesenho(vista, { camadas: [id], parte: 'canvas' });
        const n = contarItensCanvas(lista.camadas[0]);
        if (n === 0) continue;
        estado.pintor.desenhar(lista, vista, { limpar: false, recorte: r });
        // região suja: o bitmap já tinha estes itens; o total de itens do bitmap não muda
        if (!q.suja) pintados += n;
      }
      const dom = estado.motor.listaDesenho(vistaDe(q), { camadas: [id], parte: 'dom' }).camadas[0];
      if (dom) this.sincronizarDom(estado, dom);
    }
    estado.domNaAgenda = false;
    const sob = sobreposicoes.get(estado.map);
    if (sob) pedirSobreposicao(sob); // a geometria selecionada pode ter mudado junto com os dados
    return pintados;
  }

  /**
   * Redesenho adiado de um quadro inteiro (troca de zoom, salto de vista, dados novos): aquece em fatias os caches do
   * motor para a vista, depois a lista sai pronta em poucos ms. Lista pequena: o `CanvasFormas` pinta direto com
   * `pintarBase`. Lista grande: a pintura é fatiada num buffer e os marcadores DOM vêm depois, também em fatias.
   * Concluído o quadro nítido, os zooms vizinhos são aquecidos no tempo ocioso.
   */
  private redesenhoBase(estado: Estado, q: QuadroCanvas): TarefaQuadro | null {
    if (!estado.vivo) return null;
    const id = estado.layerDef.id;
    const vista = vistaDe(q);
    agendaFormas.cancelar(estado.chaveAquecer); // a vista atual tem a vez; os vizinhos voltam depois dela
    const aquecimento = estado.motor.criarAquecimento(id, vista, agoraAgenda);
    let lista: ListaDesenho | null = null;
    let camada: CamadaDesenho | null = null;
    let n = 0;
    let fatiou = false;
    return {
      preparar: (prazo) => !estado.vivo || aquecimento.passo(prazo),
      cancelado: () => { estado.domNaAgenda = false; },
      itens: () => {
        if (!estado.vivo) return 0;
        lista = estado.motor.listaDesenho(vista, { camadas: [id] });
        camada = lista.camadas[0] ?? null;
        n = contarItensCanvas(camada);
        estado.domNaAgenda = true; // pintura direta logo a seguir (`pintarBase`): marcadores em fatias depois dela
        return camada ? n : 0;
      },
      pintarFatiado: (qb) => {
        fatiou = true;
        estado.quadro = qb;
        const pintura = lista && estado.vivo ? estado.pintor.desenharFatiado(lista, vista, {}, agoraAgenda) : null;
        return { passo: (prazo) => !pintura || pintura.passo(prazo), resultado: () => n };
      },
      concluido: () => {
        estado.domNaAgenda = false;
        if (!estado.vivo) return;
        if (fatiou) {
          estado.ultima = camada;
          if (camada) agendaFormas.agendar(estado.chaveDom, this.sincronizacaoDom(estado, camada));
          const sob = sobreposicoes.get(estado.map);
          if (sob) pedirSobreposicao(sob);
        }
        this.aquecerVizinhos(estado, q);
      }
    };
  }

  /**
   * Aquece no tempo ocioso os caches dos zooms vizinhos: um nível acima e abaixo e, se o mapa anda em passos finos
   * (`zoomDelta` < 1, a roda do kit anda 0,5), também um passo acima e abaixo; os mais próximos primeiro. A roda aproxima
   * em volta do cursor, que pode estar em qualquer ponto da vista: os zooms acima cobrem o quadro inteiro e os de baixo
   * uma área 1,5× maior em volta do centro. Cancelado por qualquer redesenho novo da camada.
   */
  private aquecerVizinhos(estado: Estado, q: QuadroCanvas): void {
    const map = estado.map;
    let delta = 1;
    let min = 0;
    let max = 30;
    try {
      const d = Number(map.options.zoomDelta);
      delta = Number.isFinite(d) && d > 0 && d < 1 ? d : 1;
      const a = map.getMinZoom();
      const b = map.getMaxZoom();
      if (Number.isFinite(a)) min = a;
      if (Number.isFinite(b)) max = b;
    } catch {
      // Regra #0: sem limites, aquece os vizinhos de 0 a 30
    }
    const id = estado.layerDef.id;
    const passos = delta < 1 ? [delta, -delta, 1, -1] : [1, -1];
    const vistas: Vista[] = [];
    for (const p of passos) {
      const z = q.zoom + p;
      if (z < min || z > max) continue;
      if (p > 0) {
        vistas.push({ ...vistaDe(q), zoom: z });
        continue;
      }
      const s = 2 ** p;
      const cx = (q.origemPx.x + q.larguraPx / 2) * s;
      const cy = (q.origemPx.y + q.alturaPx / 2) * s;
      const mx = q.larguraPx * 0.75;
      const my = q.alturaPx * 0.75;
      const [maxLat, minLon] = latLonDoMundo(cx - mx, cy - my, z);
      const [minLat, maxLon] = latLonDoMundo(cx + mx, cy + my, z);
      vistas.push({ ...vistaDe(q), zoom: z, caixa: { minLat, maxLat, minLon, maxLon }, origemPx: { x: cx - mx, y: cy - my } });
    }
    if (vistas.length === 0) return;
    let k = 0;
    let atual: AquecimentoMotor | null = null;
    const tarefa: TarefaFatiada = {
      passo: (prazo) => {
        while (k < vistas.length) {
          if (!estado.vivo || !estado.layerDef.visivel) return true;
          atual ??= estado.motor.criarAquecimento(id, vistas[k], agoraAgenda, { lista: true });
          if (!atual.passo(prazo)) return false;
          atual = null;
          k++;
        }
        return true;
      }
    };
    agendaFormas.agendarOcioso(estado.chaveAquecer, tarefa);
  }

  // ---------------------------------------------------------------- marcadores DOM

  private acao(estado: Estado, feicao: Feicao | undefined, ev?: L.LeafletMouseEvent): void {
    if (!feicao) return;
    const o = ev?.originalEvent;
    estado.context.onLayerAction?.('feicao-clique', {
      camadaId: estado.layerDef.id,
      feicao: estado.motor.feicao(estado.layerDef.id, feicao.id) ?? feicao,
      aditivo: !!(o && o.shiftKey),
      subtrativo: !!(o && (o.ctrlKey || o.metaKey))
    });
  }

  /**
   * Põe os marcadores DOM em dia com a lista. Os clusters que saem da vista (troca de zoom, pan) não são destruídos:
   * vão para uma reserva e são reaproveitados pelos que entram (posição, número e tooltip trocados no lugar). Com
   * centenas de clusters, tirar e pôr camadas no Leaflet era o maior custo da troca de zoom (~45 ms para ~300).
   */
  private sincronizarDom(estado: Estado, camada: CamadaDesenho): void {
    agendaFormas.cancelar(estado.chaveDom); // uma sincronização fatiada a caminho seria de uma lista velha
    this.sincronizacaoDom(estado, camada).passo(Number.POSITIVE_INFINITY);
  }

  /**
   * Sincronização dos marcadores DOM em fatias (troca de zoom com centenas de clusters novos): cada `passo` põe
   * marcadores até o prazo; no fim, tira os que saíram da vista.
   */
  private sincronizacaoDom(estado: Estado, camada: CamadaDesenho): TarefaFatiada {
    const vivos = new Set<string>();
    const itens: ItemDesenho[] = [];
    const rotulos: ItemDesenho[] = [];
    for (const it of camada.itens) {
      if (it.forma === 'rotulo') rotulos.push(it);
      if (!FORMAS_DOM.has(it.forma)) continue;
      vivos.add(`${it.forma}:${it.id}`);
      itens.push(it);
    }
    this.atualizarRotulos(estado, rotulos);
    const reserva: MarcadorDom[] = [];
    let i = 0;
    let comecou = false;
    return {
      passo: (prazo) => {
        if (!estado.vivo) return true;
        if (!comecou) {
          comecou = true;
          for (const [chave, m] of estado.dom) {
            if (vivos.has(chave) || !chave.startsWith('cluster:')) continue;
            reserva.push(m);
            estado.dom.delete(chave);
          }
        }
        while (i < itens.length) {
          const fim = Math.min(itens.length, i + LOTE_DOM);
          for (; i < fim; i++) {
            const it = itens[i];
            const chave = `${it.forma}:${it.id}`;
            try {
              this.colocarDom(estado, chave, it, reserva);
            } catch {
              // Regra #0: um marcador que o Leaflet recusa não derruba os demais
              const m = estado.dom.get(chave);
              if (m) estado.grupo.removeLayer(m.layer);
              estado.dom.delete(chave);
            }
          }
          if (i < itens.length && agoraAgenda() >= prazo) return false;
        }
        for (const [chave, m] of estado.dom) {
          if (vivos.has(chave)) continue;
          estado.grupo.removeLayer(m.layer);
          estado.dom.delete(chave);
        }
        for (const m of reserva) estado.grupo.removeLayer(m.layer);
        reserva.length = 0;
        return true;
      },
      cancelar: () => {
        // os clusters tirados para a reserva e não reaproveitados saem do mapa (senão ficariam órfãos)
        for (const m of reserva) estado.grupo.removeLayer(m.layer);
        reserva.length = 0;
      }
    };
  }

  /** Entrega os rótulos da vista ao canvas de rótulos do mapa e pede a repintura dele (só se algo mudou). */
  private atualizarRotulos(estado: Estado, itens: ItemDesenho[]): void {
    const zoom = (estado.quadro ?? estado.base.quadroAtual())?.zoom;
    const antes = estado.rotulos;
    if (zoom === undefined || (!antes && itens.length === 0)) return;
    estado.rotulos = { zoom, itens };
    const cr = camadasRotulos.get(estado.map);
    if (cr) pedirRotulos(cr);
  }

  private colocarDom(estado: Estado, chave: string, it: ItemDesenho, reserva: MarcadorDom[] = []): void {
    const { map, layerDef, grupo } = estado;
    const f = it.feicao ?? null;
    const atual = estado.dom.get(chave);
    const estiloCamada = layerDef.estilo ?? {};

    if (it.forma === 'icone' && f && it.coordenada) {
      if (atual) {
        if (atual.fonte !== f) {
          (atual.layer as L.Marker).setLatLng(it.coordenada);
          (atual.layer as L.Marker).setIcon(iconeSvg(f, estiloCamada, it.selecionada));
          atual.fonte = f;
          atual.selecionada = it.selecionada;
        } else if (atual.selecionada !== it.selecionada) this.trocarIcone(atual, f, estiloCamada, it.selecionada);
        return;
      }
      const marker = L.marker(it.coordenada, { icon: iconeSvg(f, estiloCamada, it.selecionada), pane: garantirSubPane(map, layerDef.id, 'ponto'), interactive: estado.interativo, keyboard: false });
      marker.on('click', (ev: L.LeafletMouseEvent) => this.acao(estado, f, ev));
      grupo.addLayer(marker);
      estado.dom.set(chave, { layer: marker, fonte: f, selecionada: it.selecionada, assinatura: '' });
      return;
    }

    if (it.forma === 'texto' && f && it.coordenada) {
      if (atual) {
        if (atual.fonte !== f) {
          const m = atual.layer as L.Marker;
          m.setLatLng(it.coordenada);
          m.setIcon(iconeTexto(f, estiloCamada, it.selecionada));
          if (estado.interativo && !f.bloqueada) m.dragging?.enable();
          else m.dragging?.disable();
          atual.fonte = f;
          atual.selecionada = it.selecionada;
        } else if (atual.selecionada !== it.selecionada) this.trocarIcone(atual, f, estiloCamada, it.selecionada);
        return;
      }
      const marker = L.marker(it.coordenada, {
        icon: iconeTexto(f, estiloCamada, it.selecionada), pane: garantirSubPane(map, layerDef.id, 'texto'),
        interactive: estado.interativo, draggable: estado.interativo && !f.bloqueada, keyboard: false
      });
      marker.on('click', (ev: L.LeafletMouseEvent) => this.acao(estado, f, ev));
      marker.on('dragend', () => {
        const atualF = estado.motor.feicao(layerDef.id, f.id) ?? f;
        if (atualF.geometria.tipo !== 'Text') return;
        const { lat, lng } = marker.getLatLng();
        const movida: Feicao = { ...atualF, geometria: { ...atualF.geometria, coordenada: [lat, lng] } };
        estado.context.onLayerAction?.('feicao-movida', { camadaId: layerDef.id, feicao: movida });
      });
      grupo.addLayer(marker);
      estado.dom.set(chave, { layer: marker, fonte: f, selecionada: it.selecionada, assinatura: '' });
      return;
    }

    if (it.forma === 'cluster' && it.coordenada) {
      const total = it.total ?? 0;
      const assinatura = `${it.id}:${total}:${it.restantes ?? 0}:${it.coordenada[0].toFixed(7)}:${it.coordenada[1].toFixed(7)}`;
      if (atual?.assinatura === assinatura) return;
      // o marcador deste cluster (mudou) ou um que saiu da vista: troca posição, número e tooltip no lugar
      const reaproveitado = atual ?? reserva.pop();
      if (reaproveitado && this.reaproveitarCluster(reaproveitado, it, total, estiloCamada)) {
        reaproveitado.assinatura = assinatura;
        estado.dom.set(chave, reaproveitado);
        return;
      }
      if (reaproveitado) grupo.removeLayer(reaproveitado.layer);
      const marker = L.marker(it.coordenada, { icon: iconeCluster(total, estiloCamada), pane: garantirSubPane(map, layerDef.id, 'ponto'), keyboard: false });
      marker.bindTooltip(`${total} feições agrupadas`, { direction: 'top' });
      chavesCluster.set(marker, it.id);
      marker.on('click', () => {
        const membros = estado.motor.membrosDoCluster(layerDef.id, chavesCluster.get(marker) ?? it.id);
        if (membros.length > 0) map.fitBounds(L.latLngBounds(membros.map((m) => m.coordenada)), { padding: [60, 60], maxZoom: 18 });
      });
      grupo.addLayer(marker);
      estado.dom.set(chave, { layer: marker, fonte: null, selecionada: false, assinatura });
      return;
    }
  }

  /**
   * Leva um marcador de cluster existente para outro cluster: posição, número (o texto do ícone, ou o ícone inteiro se o
   * tamanho mudar de faixa) e tooltip. Falso se o marcador não for de cluster (o chamador cria um novo).
   */
  private reaproveitarCluster(m: MarcadorDom, it: ItemDesenho, total: number, estiloCamada: CanvasLayerDef['estilo']): boolean {
    const marker = m.layer as L.Marker;
    if (!chavesCluster.has(marker) || !it.coordenada) return false;
    chavesCluster.set(marker, it.id);
    marker.setLatLng(it.coordenada);
    const icone = iconeCluster(total, estiloCamada ?? {});
    const antes = marker.options.icon?.options.iconSize;
    const depois = icone.options.iconSize;
    const elemento = marker.getElement()?.firstElementChild;
    const mesmoTamanho = Array.isArray(antes) && Array.isArray(depois) && antes[0] === depois[0];
    if (mesmoTamanho && elemento) {
      marker.options.icon = icone; // vale se o marcador for recriado (sair e voltar ao mapa)
      elemento.textContent = String(total);
    } else marker.setIcon(icone);
    marker.setTooltipContent(`${total} feições agrupadas`);
    return true;
  }

  private trocarIcone(m: MarcadorDom, f: Feicao, estiloCamada: CanvasLayerDef['estilo'], selecionada: boolean): void {
    const marker = m.layer as L.Marker;
    marker.setIcon(f.geometria.tipo === 'Text' ? iconeTexto(f, estiloCamada, selecionada) : iconeSvg(f, estiloCamada, selecionada));
    m.selecionada = selecionada;
  }

  /** A seleção de UMA feição mudou: só o marcador DOM (ícone, texto) precisa de aparência nova. */
  private atualizarSelecaoDom(estado: Estado, id: string): void {
    const f = estado.motor.feicao(estado.layerDef.id, id);
    if (!f) return;
    const sel = estado.motor.selecionadas(estado.layerDef.id).has(id);
    const estiloCamada = estado.layerDef.estilo ?? {};
    for (const chave of [`icone:${id}`, `texto:${id}`]) {
      const m = estado.dom.get(chave);
      if (m && m.selecionada !== sel) this.trocarIcone(m, f, estiloCamada, sel);
    }
  }

  // ---------------------------------------------------------------- hit-test central

  /**
   * Formas pintadas no canvas respondem ao clique pelo hit-test central do mapa, na geometria ORIGINAL (índice +
   * `feicaoNoPonto`). Ícones e textos têm objetos Leaflet próprios e não entram aqui; pontos dentro de um
   * cluster também não (o cluster é que responde).
   */
  private registrarHit(estado: Estado): void {
    const fonte: FonteHit = {
      alvo: estado.base,
      consultar: (ponto) => {
        const { map, layerDef, motor } = estado;
        if (!estado.vivo || !estado.interativo || !layerDef.visivel || !mapaCarregado(map)) return [];
        const cp = map.layerPointToContainerPoint(ponto);
        const a = map.containerPointToLatLng([cp.x - TOLERANCIA_CLIQUE_PX, cp.y + TOLERANCIA_CLIQUE_PX]);
        const b = map.containerPointToLatLng([cp.x + TOLERANCIA_CLIQUE_PX, cp.y - TOLERANCIA_CLIQUE_PX]);
        const caixa: CaixaGeo = {
          minLat: Math.min(a.lat, b.lat), maxLat: Math.max(a.lat, b.lat), minLon: Math.min(a.lng, b.lng), maxLon: Math.max(a.lng, b.lng)
        };
        const restantes = motor.consultarCaixa(layerDef.id, caixa).filter((f) => {
          if (!motor.feicaoVisivel(layerDef.id, f)) return false;
          const g = f.geometria;
          if (g.tipo === 'Text') return false;
          if (g.tipo === 'Point') return !f.estilo?.icone && !motor.pontoAgrupado(layerDef.id, f.id);
          return true;
        });
        const projetar = (p: LatLonPar): { x: number; y: number } => {
          const c = map.latLngToContainerPoint(p);
          return { x: c.x, y: c.y };
        };
        const achadas: ReturnType<FonteHit['consultar']> = [];
        for (let n = 0; n < LIMITE_EMPILHADAS && restantes.length > 0; n++) {
          const f = feicaoNoPonto({ x: cp.x, y: cp.y }, restantes, projetar, TOLERANCIA_CLIQUE_PX);
          if (!f) break;
          restantes.splice(restantes.indexOf(f), 1);
          const c = motor.caixaDe(layerDef.id, f.id);
          const area = c ? (() => {
            const p0 = map.latLngToContainerPoint([c.minLat, c.minLon]);
            const p1 = map.latLngToContainerPoint([c.maxLat, c.maxLon]);
            return Math.abs(p1.x - p0.x) * Math.abs(p1.y - p0.y);
          })() : 0;
          achadas.push({
            feicao: f, chave: f.id, distancia: 0, area: Number.isFinite(area) ? area : 0,
            tipo: f.geometria.tipo === 'Point' ? 'ponto' : f.geometria.tipo === 'LineString' ? 'linha' : 'poligono'
          });
        }
        return achadas;
      }
    };
    estado.fonteHit = fonte;
    registrarFonteHit(estado.map, estado.layerDef.id, fonte);
    estado.base.on('click', (ev: L.LeafletEvent) => {
      const { feicaoHit, originalEvent } = ev as unknown as { feicaoHit?: Feicao; originalEvent?: MouseEvent };
      if (!feicaoHit || !estado.vivo) return;
      const o = originalEvent;
      estado.context.onLayerAction?.('feicao-clique', {
        camadaId: estado.layerDef.id,
        feicao: feicaoHit,
        aditivo: !!(o && o.shiftKey),
      subtrativo: !!(o && (o.ctrlKey || o.metaKey))
      });
    });
  }
}
