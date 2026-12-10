import L from 'leaflet';
import type { CaixaGeo } from '../feature_indice';
import type { PontoMundo } from '../motor/tipos';
import type { RegiaoPx } from './renderizador_formas';
import { agendaFormas, type AgendaFatias, type TarefaFatiada } from './agenda_fatias';

/*
 * Canvas do Leaflet que só abre o quadro e deixa a pintura para o renderizador das formas.
 *
 * Estende `L.Canvas` para herdar tudo o que o Leaflet já resolve bem em volta de um canvas de pane: tamanho da vista
 * com folga, retina, escala durante a animação de zoom e remoção limpa. No pan o canvas se move por CSS junto com o
 * mapa (zero repintura durante o arraste). Ao fim do movimento o Leaflet recentra o canvas; aqui o bitmap já pintado é
 * DESLOCADO para o novo quadro e só as faixas expostas são repintadas (pan incremental): o custo do pan passa a ser
 * proporcional à faixa nova, não à vista inteira. Pan que ainda cabe na folga (`padding`) já pintada nem recentra o
 * canvas: não há o que deslocar nem pintar. Mudança de zoom, de tamanho ou dos dados repinta tudo.
 * Nenhuma forma é registrada no canvas do Leaflet (`_layers` fica vazio): é só a superfície.
 *
 * Redesenho adiado (com `aoPintarFatiado`): a repintura completa não roda dentro do evento do Leaflet. Vira uma tarefa na
 * agenda de fatias (`agenda_fatias.ts`, uma por canvas: a nova cancela a anterior), em duas etapas:
 * 1. preparo em fatias de tempo (o renderizador aquece os caches do motor), sem tocar no canvas;
 * 2. pintura: lista pequena (até `limiteFatiar` itens) direto no canvas, num passo; lista grande em fatias num buffer
 *    fora da tela, que no fim substitui o bitmap num `drawImage` (o canvas nunca mostra um quadro pela metade).
 * Na troca de zoom o bitmap atual é ESCALADO para o quadro novo na hora (como o Leaflet faz com os tiles) e fica na tela
 * até o redesenho nítido terminar; zoom seguido (rodinha) reescala e recomeça: só o último redesenho é concluído.
 *
 * Usa internos do Leaflet (`_bounds`, `_ctx`, `_container`, `_update`, `_updatePaths`), como o resto do kit já faz
 * com `_paneRenderers`.
 */

/** Tudo que o renderizador precisa para pintar um quadro. */
export interface QuadroCanvas {
  ctx: CanvasRenderingContext2D;
  /** Multiplicador de retina do Leaflet (1 ou 2). */
  dpr: number;
  /** Tamanho do canvas em px CSS. */
  larguraPx: number;
  alturaPx: number;
  /** Pixels de mundo, no zoom, do canto superior esquerdo do canvas. */
  origemPx: PontoMundo;
  /** O que cabe no canvas, em coordenadas geográficas. */
  caixa: CaixaGeo;
  zoom: number;
  /**
   * `null`: pintar o canvas inteiro. Lista: o bitmap já foi deslocado e só estas regiões (px CSS) estão vazias e
   * precisam ser pintadas (vazia = nada novo ficou à mostra).
   */
  regioes: RegiaoPx[] | null;
  /**
   * O bitmap está em branco antes desta pintura? Quem pinta pode então não tocar no canvas quando não há o que desenhar:
   * qualquer chamada de desenho (até um `clearRect`) faz o navegador reenviar o canvas inteiro ao compositor.
   */
  branco: boolean;
  /**
   * Só com `regioes`: as regiões têm conteúdo antigo (dados mudaram), não são faixas vazias do pan. Quem pinta apaga cada
   * região antes e repinta só o que a toca (`repintarRegioes`).
   */
  suja?: boolean;
}

/**
 * Devolve quantos itens de canvas a pintura deixou no bitmap (numa faixa do pan, quantos ACRESCENTOU), ou só se deixou
 * algo (`true`/`void`: algo, quantidade desconhecida; `false`: nada).
 */
export type PintarQuadro = (quadro: QuadroCanvas) => number | boolean | void;

/** Pintura em fatias de um quadro (lista grande): `passo(prazo)` pinta até o prazo e diz se terminou. */
export interface PinturaQuadro {
  passo(prazo: number): boolean;
  /** Como o retorno de `PintarQuadro`, depois do último passo. */
  resultado(): number | boolean | void;
}

/** Redesenho completo adiado de um quadro (ver o comentário do módulo). */
export interface TarefaQuadro {
  /** Trabalho prévio em fatias, sem tocar no canvas (aquecer caches). Devolve se terminou. */
  preparar(prazo: number): boolean;
  /** Quantos itens a pintura vai desenhar (depois de `preparar`): decide entre pintar direto e fatiar num buffer. */
  itens(): number;
  /** Começa a pintura fatiada no quadro dado (o `ctx` é o de um buffer já limpo, `branco: true`). */
  pintarFatiado(quadro: QuadroCanvas): PinturaQuadro;
  /** Chamado quando o quadro nítido está na tela (aquecimento dos zooms vizinhos, marcadores). */
  concluido?(): void;
  /** O redesenho foi cancelado (vista nova, canvas removido). */
  cancelado?(): void;
}

/** Cria o redesenho adiado de um quadro; `null` pinta na hora com `aoPintar`. */
export type PintarQuadroFatiado = (quadro: QuadroCanvas) => TarefaQuadro | null;

/** Buffer fora da tela compartilhado pela pintura fatiada (a agenda roda um redesenho por vez). */
let bufferCompartilhado: HTMLCanvasElement | null = null;
let bufferCtx: CanvasRenderingContext2D | null = null;

function bufferDoTamanho(largura: number, altura: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  try {
    if (!bufferCompartilhado) {
      bufferCompartilhado = document.createElement('canvas');
      bufferCtx = bufferCompartilhado.getContext('2d');
    }
    if (!bufferCtx) return null;
    if (bufferCompartilhado.width !== largura || bufferCompartilhado.height !== altura) {
      bufferCompartilhado.width = largura; // redimensionar já limpa
      bufferCompartilhado.height = altura;
    } else {
      bufferCtx.setTransform(1, 0, 0, 1, 0, 0);
      bufferCtx.clearRect(0, 0, largura, altura);
    }
    return bufferCtx;
  } catch {
    return null;
  }
}

interface InternosCanvas {
  _postponeUpdatePaths?: boolean;
  _bounds?: L.Bounds;
  _ctx?: CanvasRenderingContext2D;
  _container?: HTMLCanvasElement;
  _map?: L.Map & { _animatingZoom?: boolean };
  _zoom?: number;
  _center?: L.LatLng;
}

export interface OpcoesCanvasFormas extends L.RendererOptions {
  /** Pan incremental: desloca o bitmap e pinta só as faixas expostas (padrão: não; a sobreposição repinta inteira). */
  incremental?: boolean;
  /** Pan incremental com até tantos itens no bitmap: repinta inteiro em vez de deslocar (padrão: `CanvasFormas.limiteRepintar`). */
  limiteRepintar?: number;
  /** Teto do multiplicador de retina (padrão 2 = o do Leaflet; 1 = nunca acima de 1×). */
  dprMaximo?: 1 | 2;
  /** Agenda do redesenho adiado (padrão: a compartilhada `agendaFormas`; testes injetam uma com relógio próprio). */
  agenda?: AgendaFatias;
}

/** Regiões que ficam vazias quando o conteúdo se desloca de (`dx`, `dy`) px: a faixa vertical inteira e a horizontal sem a quina. */
export function regioesExpostas(largura: number, altura: number, dx: number, dy: number): RegiaoPx[] {
  const regioes: RegiaoPx[] = [];
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax > 0) regioes.push({ x: dx > 0 ? largura - ax : 0, y: 0, largura: ax, altura });
  if (ay > 0) regioes.push({ x: dx > 0 ? 0 : ax, y: dy > 0 ? altura - ay : 0, largura: largura - ax, altura: ay });
  return regioes;
}

export class CanvasFormas extends L.Canvas {
  /**
   * Com poucos itens no bitmap, repintar a vista inteira custa menos que deslocá-lo: o deslocamento copia o bitmap
   * todo (3072×1920 com dpr 2), seja qual for o conteúdo. Medido (sem GPU): ~180 itens por camada repintam 3× mais
   * rápido; ~650 empatam; ~1 500 já perdem. Ajustável (benchmark); ver docs/desempenho-feicoes.md.
   */
  public static limiteRepintar = 500;
  /**
   * Redesenho adiado com até tantos itens pinta direto no canvas, num passo; acima, pinta em fatias num buffer (que custa
   * uma cópia do bitmap na troca). Medido (Chrome, sem GPU): ~7 500 itens de uma camada no zoom 13 pintam em ~8 ms;
   * com 12 mil, o passo direto (lista + pintura + marcadores) fica perto de 25 ms, metade do teto de 50 ms.
   */
  public static limiteFatiar = 12000;
  private static pendentes = new Set<CanvasFormas>();
  /** Redesenhos adiados concluídos desde o carregamento, em todo o documento (diagnóstico: zoom seguido conclui só o último). */
  public static redesenhosConcluidos = 0;
  /**
   * Canvases com redesenho adiado ainda não concluído, em todo o documento (benchmark, testes, diagnóstico): zero = todos
   * os quadros nítidos na tela. O trabalho que vem depois (marcadores DOM em fatias) conta em `agendaFormas.pendentes`.
   */
  public static redesenhosPendentes(): number {
    return CanvasFormas.pendentes.size;
  }
  private readonly aoPintar: PintarQuadro;
  private readonly aoPintarFatiado: PintarQuadroFatiado | null;
  private readonly agenda: AgendaFatias;
  /**
   * O bitmap é provisório (o quadro anterior escalado ou deslocado) e um redesenho completo está a caminho. Pan e zoom
   * sobre ele reescalam/deslocam e recomeçam o redesenho; nunca é a base de um pan incremental.
   */
  private provisorio = false;
  /** Há redesenho adiado na agenda? E já começou (o quadro dele já foi capturado)? */
  private redesenhoPendente = false;
  private redesenhoIniciado = false;
  /** Dados mudaram durante um redesenho já iniciado: outro redesenho logo depois dele. */
  private repetir = false;
  private readonly incremental: boolean;
  private readonly limiteProprio: number | undefined;
  /** Itens de canvas no bitmap (estimativa por cima entre repinturas completas: as faixas só somam). */
  private itens = 0;
  /** O bitmap tem um quadro completo válido (deslocável)? Cai para falso ao redimensionar ou se a pintura falhar. */
  private conteudoValido = false;
  /**
   * O bitmap está em branco? Canvas em branco não é deslocado no pan nem apagado de novo no `_update`: com várias
   * camadas sem nada na vista (zoom alto, camada esparsa), o pan deixa de reenviar canvases vazios ao compositor.
   */
  private branco = true;
  /** Canto superior esquerdo do bitmap em pixels de MUNDO no último `_update`: o deslocamento do conteúdo se mede aqui. */
  private mundoMin: PontoMundo | null = null;
  /** Regiões a pintar no próximo quadro (calculadas no `_update`); `null` = canvas inteiro. */
  private regioesDaVez: RegiaoPx[] | null = null;
  /** O último `_update` pede o redesenho adiado (zoom, salto, tamanho novo), não a pintura na hora. */
  private adiarDaVez = false;
  /** Quantas pinturas falharam (e a última causa): diagnóstico, já que a falha é engolida. */
  public falhas = 0;
  public ultimoErro: unknown = null;
  /** Teto do multiplicador de retina (perfil `qualidade`): 1 pinta 4× menos pixels num monitor retina. */
  private dprTeto: 1 | 2 = 2;
  /** Tamanho do mapa (px) no último reposicionamento: a folga só vale enquanto ele não muda. */
  private tamanhoMapa: { x: number; y: number } | null = null;

  constructor(opcoes: OpcoesCanvasFormas, aoPintar: PintarQuadro, aoPintarFatiado?: PintarQuadroFatiado) {
    super(opcoes);
    this.aoPintar = aoPintar;
    this.aoPintarFatiado = aoPintarFatiado ?? null;
    this.agenda = opcoes.agenda ?? agendaFormas;
    this.incremental = !!opcoes.incremental;
    this.limiteProprio = opcoes.limiteRepintar;
    this.dprTeto = opcoes.dprMaximo === 1 ? 1 : 2;
  }

  /** Multiplicador de retina efetivo: o do Leaflet limitado pelo teto do perfil. */
  private get multiplicador(): number {
    return L.Browser.retina ? this.dprTeto : 1;
  }

  /**
   * Troca o teto do multiplicador em execução. Se o canvas já está no mapa e o efetivo mudou, reposiciona (o bitmap é
   * redimensionado) e repinta tudo.
   */
  public definirDprMaximo(teto: number): void {
    const novo: 1 | 2 = teto === 1 ? 1 : 2;
    if (novo === this.dprTeto) return;
    const antes = this.multiplicador;
    this.dprTeto = novo;
    if (this.multiplicador === antes) return;
    this.conteudoValido = false;
    const i = this as unknown as InternosCanvas;
    if (!i._map || !i._bounds) return;
    try {
      this._update();
      this._updatePaths();
    } catch {
      // Regra #0: sem vista ainda; o próximo moveend refaz
    }
  }

  private get limiteRepintar(): number {
    const l = this.limiteProprio ?? CanvasFormas.limiteRepintar;
    return l > 0 ? l : 0; // NaN e negativo: sempre desloca; Infinity: sempre repinta
  }

  /**
   * O primeiro `update` do canvas acontece antes de o Leaflet ouvi-lo (e o `onAdd` do L.Canvas ainda limpa o canvas):
   * por isso o primeiro quadro é pintado aqui.
   */
  public onAdd(map: L.Map): this {
    super.onAdd(map);
    this.regioesDaVez = null;
    // com redesenho adiado, o primeiro quadro também sai da agenda: a carga de dados não pinta dentro do `addLayer`
    if (this.aoPintarFatiado) this.redesenhar();
    else this.pintar();
    return this;
  }

  public onRemove(map: L.Map): this {
    this.cancelarRedesenho();
    this.provisorio = false;
    super.onRemove(map);
    return this;
  }

  /**
   * Reposiciona o canvas para a vista (moveend, zoomend, resize). Igual ao `L.Canvas._update`, exceto que o bitmap é
   * preservado e deslocado quando só houve pan, em vez de ser sempre apagado pelo redimensionamento.
   */
  protected _update(): void {
    const i = this as unknown as InternosCanvas;
    const map = i._map;
    if (!map || (map._animatingZoom && i._bounds)) return;
    const antes = i._bounds ? { mundo: this.mundoMin, x: i._bounds.getSize().x, y: i._bounds.getSize().y, zoom: i._zoom } : null;
    if (this.manterPosicao(map, antes)) return;
    (L.Renderer.prototype as unknown as { _update(): void })._update.call(this);

    const b = i._bounds!;
    // O conteúdo está em coordenadas de mundo. Os pontos de camada do Leaflet mudam de referência a cada `viewreset`
    // (mesmo sem trocar o zoom), então o deslocamento tem que ser medido em pixels de mundo, não de camada.
    const origemMapa = map.getPixelOrigin();
    const mundo = { x: origemMapa.x + b.min!.x, y: origemMapa.y + b.min!.y };
    const container = i._container!;
    const ctx = i._ctx!;
    const tamanho = b.getSize();
    const m = this.multiplicador;
    L.DomUtil.setPosition(container, b.min!);

    const mesmoTamanho = !!antes && antes.x === tamanho.x && antes.y === tamanho.y && container.width === m * tamanho.x && container.height === m * tamanho.y;
    const mesmoQuadro = this.incremental && this.conteudoValido && !!antes && antes.zoom === i._zoom && mesmoTamanho;
    let regioes: RegiaoPx[] | null = null;
    /** Pan com poucos itens: repintura completa sobre o mesmo bitmap (sem deslocar nem redimensionar). */
    let repintar = false;
    /** Bitmap mantido como prévia (escalado ou deslocado) até o redesenho adiado. */
    let previa = false;
    if (this.aoPintarFatiado && antes && antes.mundo && mesmoTamanho && (antes.zoom !== i._zoom || this.provisorio) &&
      (this.conteudoValido || this.provisorio || this.branco)) {
      // troca de zoom (ou pan sobre um quadro provisório): o bitmap vira a prévia do quadro novo e o redesenho nítido
      // vem depois, pela agenda. Em branco: nada a escalar, só adia.
      previa = this.escalarBitmap(ctx, container, antes.mundo, antes.zoom, i._zoom, mundo, m);
    }
    if (previa) {
      this.provisorio = true;
      this.conteudoValido = false;
    } else if (mesmoQuadro && antes && antes.mundo) {
      const dx = mundo.x - antes.mundo.x;
      const dy = mundo.y - antes.mundo.y;
      if (!this.branco && this.itens <= this.limiteRepintar) repintar = true;
      else if (Math.abs(dx) < tamanho.x && Math.abs(dy) < tamanho.y) {
        if ((dx !== 0 || dy !== 0) && !this.branco) {
          // o conteúdo acompanha o novo canto do canvas; `copy` apaga o que não é coberto (as faixas expostas)
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalCompositeOperation = 'copy';
          ctx.drawImage(container, -dx * m, -dy * m);
          ctx.restore();
        }
        regioes = regioesExpostas(tamanho.x, tamanho.y, dx, dy);
      }
    }
    if (!regioes && !repintar && !previa) {
      this.provisorio = false;
      // Tamanho novo: redimensionar (apaga o canvas, como no L.Canvas). Mesmo tamanho (troca de zoom, salto): só apagar;
      // reatribuir `width` realoca o bitmap inteiro (~10 ms por camada medidos no viewreset). Em branco: já está apagado.
      if (container.width !== m * tamanho.x || container.height !== m * tamanho.y) {
        container.width = m * tamanho.x;
        container.height = m * tamanho.y;
      } else if (!this.branco) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, container.width, container.height);
      }
      this.branco = true;
      container.style.width = `${tamanho.x}px`;
      container.style.height = `${tamanho.y}px`;
      this.conteudoValido = false;
    }
    this.regioesDaVez = regioes;
    // Adia: vista nova (zoom, salto, tamanho) ou pan com um redesenho a caminho (o quadro dele ficou para trás; o bitmap
    // já foi deslocado e o redesenho recomeça com o quadro novo). Pan com poucos itens (`repintar`) pinta na hora: o
    // bitmap não foi deslocado e mostraria o quadro velho fora do lugar.
    this.adiarDaVez = !!this.aoPintarFatiado && ((!regioes && !repintar) || (!!regioes && this.redesenhoPendente));
    this.mundoMin = mundo;
    const tamanhoMapa = map.getSize();
    this.tamanhoMapa = { x: tamanhoMapa.x, y: tamanhoMapa.y };
    ctx.setTransform(1, 0, 0, 1, 0, 0); // a pintura define a própria transformação (retina)
    this.fire('update');
  }

  /**
   * Leva o conteúdo do bitmap para o quadro novo: escala `2^(zoomNovo − zoomAntes)` e desloca para a origem nova, num
   * `drawImage` do canvas sobre si mesmo (`copy` apaga o que fica descoberto). É a prévia da troca de zoom, igual ao
   * que o Leaflet mostra durante a animação; o redesenho nítido a substitui. Devolve `false` se não deu (escala ou
   * origem inválidas), e então o chamador apaga o canvas como antes.
   */
  private escalarBitmap(
    ctx: CanvasRenderingContext2D, container: HTMLCanvasElement, mundoAntes: PontoMundo, zoomAntes: number | undefined, zoomNovo: number | undefined,
    mundoNovo: PontoMundo, m: number
  ): boolean {
    if (this.branco) return true;
    const z0 = Number(zoomAntes);
    const z1 = Number(zoomNovo);
    const s = 2 ** (z1 - z0);
    if (!Number.isFinite(s) || s <= 0) return false;
    // o canto do bitmap antigo, em px de mundo no zoom novo, menos a origem nova = onde ele cai no canvas novo
    const dx = (mundoAntes.x * s - mundoNovo.x) * m;
    const dy = (mundoAntes.y * s - mundoNovo.y) * m;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;
    if (s === 1 && dx === 0 && dy === 0) return true; // nada a mover (pan nulo sobre a prévia)
    try {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(container, dx, dy, container.width * s, container.height * s);
      ctx.restore();
    } catch {
      return false;
    }
    return true;
  }

  /**
   * Pan dentro da folga: se a vista nova cabe inteira no canvas atual (pintado com `padding` de sobra em volta), o
   * canvas fica onde está no MUNDO e só é reposicionado na referência de camada do Leaflet: nada a deslocar nem a pintar
   * (as faixas da vez ficam vazias; os marcadores DOM ainda acompanham a vista). `_center` passa a ser o centro do
   * canvas, para a transformação da animação de zoom do Leaflet continuar certa. Só no modo incremental, com um quadro
   * completo válido, no mesmo zoom e com o mapa do mesmo tamanho.
   */
  private manterPosicao(map: L.Map, antes: { mundo: PontoMundo | null; x: number; y: number; zoom: number | undefined } | null): boolean {
    if (!this.incremental || !this.conteudoValido || !antes?.mundo || antes.zoom !== map.getZoom()) return false;
    const tam = map.getSize();
    if (!this.tamanhoMapa || tam.x !== this.tamanhoMapa.x || tam.y !== this.tamanhoMapa.y) return false;
    const vista = map.getPixelBounds();
    const m0 = antes.mundo;
    if (!vista.min || !vista.max) return false;
    if (!(vista.min.x >= m0.x && vista.min.y >= m0.y && vista.max.x <= m0.x + antes.x && vista.max.y <= m0.y + antes.y)) return false;
    const i = this as unknown as InternosCanvas;
    const origem = map.getPixelOrigin();
    const min = L.point(m0.x - origem.x, m0.y - origem.y);
    i._bounds = L.bounds(min, min.add(L.point(antes.x, antes.y)));
    i._center = map.unproject(L.point(m0.x + antes.x / 2, m0.y + antes.y / 2), antes.zoom);
    L.DomUtil.setPosition(i._container!, min);
    this.regioesDaVez = [];
    this.adiarDaVez = false;
    this.fire('update');
    return true;
  }

  /** O Leaflet chama isto depois de cada `update` do canvas (moveend, zoomend, resize); aqui vai a pintura. */
  protected _updatePaths(): void {
    if ((this as unknown as InternosCanvas)._postponeUpdatePaths) return; // viewprereset: o `_reset` repinta uma vez só
    const regioes = this.regioesDaVez;
    if (this.adiarDaVez) {
      // vista nova (zoom, salto, tamanho): o redesenho que estava a caminho é de um quadro que já não existe
      this.adiarDaVez = false;
      this.regioesDaVez = null;
      this.cancelarRedesenho();
      this.agendarRedesenho();
      return;
    }
    if (regioes === null) {
      // repintura completa na hora com os dados de agora: um redesenho adiado ficaria redundante
      this.cancelarRedesenho();
      this.provisorio = false;
    }
    this.pintarQuadro(regioes);
  }

  /** Repinta o canvas INTEIRO agora, síncrono (testes, benchmark; cancela o redesenho adiado, se houver). */
  public pintar(): void {
    this.cancelarRedesenho();
    this.provisorio = false;
    this.pintarQuadro(null);
  }

  /**
   * Repinta o canvas inteiro pela agenda (dados, estilo ou definição da camada mudaram). Sem `aoPintarFatiado`, pinta
   * na hora. Com um redesenho na fila que ainda não começou, não faz nada (ele vai ler os dados novos); se já começou,
   * outro vem logo depois dele (a vista não mudou, então não há por que jogar fora o trabalho feito).
   */
  public redesenhar(): void {
    if (!this.aoPintarFatiado) {
      this.pintar();
      return;
    }
    if (this.redesenhoPendente) {
      if (this.redesenhoIniciado) this.repetir = true;
      return;
    }
    this.agendarRedesenho();
  }

  /**
   * Repintura PARCIAL na hora: só as `regioes` (px CSS do canvas) são apagadas e repintadas, o resto do bitmap fica como
   * está. Para mudanças pequenas nos dados (editar 1 feição): custa o tamanho da região, não o da vista. Devolve `false`
   * quando não dá (redesenho a caminho, bitmap provisório, inválido ou em branco, falha de pintura): então use `redesenhar()`.
   */
  public repintarRegioes(regioes: RegiaoPx[]): boolean {
    if (this.redesenhoPendente || this.provisorio || !this.conteudoValido || this.branco) return false;
    const quadro = this.quadroAtual(regioes);
    if (!quadro) return false;
    try {
      this.aoPintar({ ...quadro, suja: true });
      return true;
    } catch (erro) {
      // Regra #0: estado do bitmap desconhecido; o chamador cai no redesenho completo
      this.conteudoValido = false;
      this.branco = false;
      this.itens = Number.POSITIVE_INFINITY;
      this.falhas++;
      this.ultimoErro = erro;
      return false;
    }
  }

  /** Há redesenho adiado a caminho? (o bitmap pode estar desatualizado ou ser uma prévia escalada) */
  public get redesenhando(): boolean {
    return this.redesenhoPendente;
  }

  private cancelarRedesenho(): void {
    if (!this.redesenhoPendente) return;
    this.agenda.cancelar(this);
    CanvasFormas.pendentes.delete(this);
    this.redesenhoPendente = false;
    this.redesenhoIniciado = false;
    this.repetir = false;
  }

  private agendarRedesenho(): void {
    if (!this.aoPintarFatiado) return;
    this.redesenhoPendente = true;
    this.redesenhoIniciado = false;
    this.repetir = false;
    CanvasFormas.pendentes.add(this);
    this.agenda.agendar(this, this.criarRedesenho());
  }

  /** A tarefa da agenda: preparo em fatias, depois pintura direta (lista pequena) ou fatiada no buffer (lista grande). */
  private criarRedesenho(): TarefaFatiada {
    let tarefa: TarefaQuadro | null = null;
    let pintura: PinturaQuadro | null = null;
    let fim = false;
    const terminar = (): boolean => {
      fim = true;
      this.redesenhoPendente = false;
      this.redesenhoIniciado = false;
      CanvasFormas.pendentes.delete(this);
      CanvasFormas.redesenhosConcluidos++;
      const t = tarefa;
      tarefa = null;
      pintura = null;
      try {
        t?.concluido?.();
      } catch {
        // Regra #0
      }
      if (this.repetir) {
        this.repetir = false;
        this.agendarRedesenho();
      }
      return true;
    };
    return {
      passo: (prazo: number): boolean => {
        if (fim) return true;
        if (!tarefa) {
          const q = this.quadroAtual(null);
          if (!q) return terminar(); // canvas fora do mapa: o próximo update refaz
          this.redesenhoIniciado = true;
          tarefa = this.aoPintarFatiado!(q);
          if (!tarefa) {
            this.provisorio = false;
            this.pintarQuadro(null);
            return terminar();
          }
        }
        if (!pintura) {
          if (!tarefa.preparar(prazo)) return false;
          const n = tarefa.itens();
          const i = this as unknown as InternosCanvas;
          const c = i._container;
          const q = c && n > CanvasFormas.limiteFatiar ? this.quadroAtual(null) : null;
          const buf = q && c ? bufferDoTamanho(c.width, c.height) : null;
          if (!q || !buf) {
            this.provisorio = false;
            this.pintarQuadro(null);
            return terminar();
          }
          pintura = tarefa.pintarFatiado({ ...q, ctx: buf, branco: true, regioes: null });
          return false; // a pintura começa na próxima fatia (o preparo pode ter gastado esta)
        }
        if (!pintura.passo(prazo)) return false;
        this.trocarPeloBuffer(pintura.resultado());
        return terminar();
      },
      cancelar: () => {
        fim = true;
        const t = tarefa;
        tarefa = null;
        pintura = null;
        try {
          t?.cancelado?.();
        } catch {
          // Regra #0
        }
      }
    };
  }

  /** Fim da pintura fatiada: o buffer substitui o bitmap visível num só `drawImage`. */
  private trocarPeloBuffer(r: number | boolean | void): void {
    const i = this as unknown as InternosCanvas;
    const ctx = i._ctx;
    const c = i._container;
    const n = typeof r === 'number' ? (r > 0 ? r : 0) : r === false ? 0 : Number.POSITIVE_INFINITY;
    if (!ctx || !c || !bufferCompartilhado) return;
    try {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (n === 0) {
        if (!this.branco) ctx.clearRect(0, 0, c.width, c.height);
      } else {
        ctx.globalCompositeOperation = 'copy';
        ctx.drawImage(bufferCompartilhado, 0, 0);
      }
      ctx.restore();
      this.itens = n;
      this.branco = n === 0;
      this.conteudoValido = true;
      this.provisorio = false;
    } catch (erro) {
      this.conteudoValido = false;
      this.branco = false;
      this.itens = Number.POSITIVE_INFINITY;
      this.falhas++;
      this.ultimoErro = erro;
    }
  }

  private pintarQuadro(regioes: RegiaoPx[] | null): void {
    const quadro = this.quadroAtual(regioes);
    this.regioesDaVez = null;
    if (!quadro) return;
    try {
      const r = this.aoPintar(quadro);
      const n = typeof r === 'number' ? (r > 0 ? r : 0) : r === false ? 0 : Number.POSITIVE_INFINITY;
      // faixa do pan: soma ao que já estava no bitmap; quadro completo: é o total
      this.itens = regioes ? (this.branco ? 0 : this.itens) + n : n;
      this.branco = this.itens === 0;
      this.conteudoValido = true;
      if (!regioes) this.provisorio = false;
    } catch (erro) {
      // Regra #0: uma falha de pintura não pode quebrar o ciclo de eventos do mapa; fica registrada para diagnóstico
      this.conteudoValido = false;
      this.branco = false; // estado do bitmap desconhecido
      this.itens = Number.POSITIVE_INFINITY;
      this.falhas++;
      this.ultimoErro = erro;
    }
  }

  /** O quadro com a vista atual do canvas, ou `null` se o canvas ainda não foi posicionado. */
  public quadroAtual(regioes: RegiaoPx[] | null = null): QuadroCanvas | null {
    const i = this as unknown as InternosCanvas;
    const map = i._map;
    const b = i._bounds;
    const ctx = i._ctx;
    if (!map || !b || !ctx) return null;
    try {
      const tamanho = b.getSize();
      const origem = map.getPixelOrigin();
      const sup = map.layerPointToLatLng(b.min!);
      const inf = map.layerPointToLatLng(b.max!);
      return {
        ctx,
        dpr: this.multiplicador,
        larguraPx: tamanho.x,
        alturaPx: tamanho.y,
        origemPx: { x: origem.x + b.min!.x, y: origem.y + b.min!.y },
        caixa: { minLat: inf.lat, maxLat: sup.lat, minLon: sup.lng, maxLon: inf.lng },
        zoom: map.getZoom(),
        regioes,
        branco: this.branco
      };
    } catch {
      return null; // mapa sem vista ainda
    }
  }
}
