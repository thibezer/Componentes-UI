import type { CamadaDesenho, ItemDesenho, ListaDesenho, PontoMundo, Vista } from '../motor/tipos';
import { preenchimentoDe } from './padrao_hachura';
import type { EstiloVetor } from '../motor/estilo';
import { metrosPorPixel } from '../motor/geometria-px';

/*
 * Renderizador das formas: só pinta o que o motor decidiu desenhar (`ListaDesenho`), em Canvas 2D e sem Leaflet.
 *
 * - Itens iguais (o motor compartilha o objeto de estilo) são pintados juntos, com a cor, a espessura e o tracejado
 *   definidos UMA vez por grupo; cada forma é um caminho próprio. Caminhos gigantes com milhares de subcaminhos
 *   (um `stroke` por estilo) são patológicos no Canvas 2D: medido, 10 mil polígonos levam ~100 ms forma a forma e
 *   segundos num caminho só. As marcas de LOD saem num `fillRect` por marca, com a cor definida uma vez por grupo.
 * - Forma miúda (`caixa`, polígono ou círculo de poucos px abaixo do zoom 16): um `fillRect` do envelope alargado por
 *   meio traço, alinhado ao pixel, na cor do traço (ou do preenchimento, sem traço). Rasterizar um retângulo inteiro
 *   custa ~1/20 de um caminho com fill + stroke antisserrilhado; nesse tamanho o resultado na tela é o mesmo borrão.
 * - Preenchimento translúcido é forma a forma, então sobreposições dentro da camada escurecem (como no Leaflet).
 * - Coordenadas de mundo menos a origem da lista, em dupla precisão, antes de chegar ao canvas (float32 do canvas não
 *   aguenta pixels de mundo em zoom alto).
 * - `devicePixelRatio` por `setTransform`; opacidade de grupo é do pane da camada (CSS), não daqui.
 * - `recorte` pinta só numa região (pan incremental: só as faixas expostas são pintadas, o resto é o bitmap deslocado).
 * - A seleção, o destaque e a edição vão num canvas à parte (`alvo: 'sobreposicao'`): selecionar não repinta a base.
 * - `desenharFatiado` pinta a mesma lista em fatias de tempo (redesenho de uma vista nova sem bloco longo); `desenhar`
 *   é ela rodada até o fim, então as duas deixam exatamente o mesmo bitmap (mesmos lotes, mesma ordem).
 */

/** O que a pintura usa do Canvas 2D (permite testar com um contexto falso que grava as chamadas). */
export interface ContextoFormas2D {
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  lineJoin: CanvasLineJoin;
  lineCap: CanvasLineCap;
  globalAlpha: number;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  save(): void;
  restore(): void;
  rect(x: number, y: number, w: number, h: number): void;
  clip(): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  /** Opcional para mocks antigos de teste; sem ele, curvas caem para `lineTo`. */
  bezierCurveTo?(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number): void;
  closePath(): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  fill(): void;
  stroke(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  setLineDash(segmentos: number[]): void;
  /** Opcional para contextos falsos de teste; o Canvas 2D real sempre tem. */
  lineDashOffset?: number;
}

/** Superfície de pintura de uma camada (ou da sobreposição): o contexto e o tamanho do canvas em px CSS. */
export interface SuperficiePintura {
  ctx: ContextoFormas2D;
  largura: number;
  altura: number;
  dpr: number;
}

export interface AlvosPintura {
  camada(camadaId: string): SuperficiePintura | null;
  sobreposicao(): SuperficiePintura | null;
}

/** Região do canvas, em px CSS a partir do canto superior esquerdo. */
export interface RegiaoPx {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export interface OpcoesDesenho {
  /** `'base'` (padrão): um canvas por camada. `'sobreposicao'`: seleção, destaque e edição, todas as camadas no mesmo canvas. */
  alvo?: 'base' | 'sobreposicao';
  /** Limpa antes de pintar (padrão: sim). A sobreposição é limpa uma vez, antes de todas as camadas. */
  limpar?: boolean;
  /** Pinta só nesta região (nada fora dela é tocado). Use com `limpar: false` sobre um bitmap já deslocado. */
  recorte?: RegiaoPx;
}

export interface EstatisticasPintura {
  itens: number;
  marcas: number;
  /** Formas miúdas pintadas como retângulo do envelope. */
  caixas?: number;
  preenchimentos: number;
  tracos: number;
  chamadas: number;
}

/** Pintura em andamento (`PintorCanvas2D.desenharFatiado`): `passo(prazo)` pinta até o instante `prazo` e diz se terminou. */
export interface PinturaFatiada {
  passo(prazo: number): boolean;
  /** Estatística do que já foi pintado (completa depois do último passo). */
  readonly estatisticas: EstatisticasPintura;
}

/** Itens pintados entre duas consultas ao relógio na pintura fatiada. */
const LOTE_PINTURA = 128;

const agoraPadrao = (): number => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

/** Um grupo de itens de mesmo estilo e tipo de pintura, na ordem em que é pintado. */
interface Lote {
  tipo: 'halo' | 'marca' | 'caixa' | 'area' | 'linha';
  estilo: EstiloVetor | null;
  itens: ItemDesenho[];
}

/** Uma camada da lista, já separada em lotes, com a superfície onde vai. */
interface CamadaLotes {
  sup: SuperficiePintura;
  lotes: Lote[];
}

/** Contrato pequeno do renderizador das formas. */
export interface RenderizadorFormas {
  desenhar(lista: ListaDesenho, vista: Vista, opcoes?: OpcoesDesenho): EstatisticasPintura;
  destacar(ids: Iterable<string>): void;
  limpar(): void;
  destruir(): void;
}

const CORES_HALO = 'rgba(255,255,255,0.9)';

/** `dashArray` do SVG/Leaflet ("6 4", "6,4") em segmentos; inválido ou vazio = linha contínua. */
export function parseDash(dash: string | undefined): number[] {
  if (!dash) return [];
  const n = dash.split(/[\s,]+/).map(Number).filter((v) => Number.isFinite(v) && v >= 0);
  return n.length > 0 && n.some((v) => v > 0) ? (n.length % 2 === 1 ? [...n, ...n] : n) : [];
}

/** Metros por px da vista (latitude do centro e zoom); 0 se a vista não permite calcular. */
function metrosPorPixelDaVista(vista: Vista): number {
  const c = vista?.caixa;
  if (!c || !finito(vista.zoom)) return 0;
  const m = metrosPorPixel((c.minLat + c.maxLat) / 2, vista.zoom);
  return finito(m) && m > 0 ? m : 0;
}

/** Tracejado em px: `dashMetros` convertido pelo zoom atual (some se a vista é inválida), senão o `dash` em px. */
function tracejadoPx(e: EstiloVetor, mpp: number): number[] {
  if (!e.dashMetros) return parseDash(e.dash);
  if (!(mpp > 0)) return [];
  const px = parseDash(e.dashMetros).map((m) => m / mpp);
  // longe demais o padrão vira poeira (e custa caro no canvas): abaixo de 2 px por ciclo, linha contínua
  return px.reduce((a, v) => a + v, 0) < 2 ? [] : px;
}

const finito = (v: number): boolean => Number.isFinite(v);

const FORMAS_CANVAS = new Set<ItemDesenho['forma']>(['marca', 'caixa', 'poligono', 'circulo', 'linha', 'ponto', 'curva']);

/** Quantos itens da camada o pintor desenha no canvas (os demais são marcadores DOM). */
export function contarItensCanvas(camada: CamadaDesenho | null | undefined): number {
  let n = 0;
  if (camada) for (const it of camada.itens) if (FORMAS_CANVAS.has(it.forma)) n++;
  return n;
}

export class PintorCanvas2D implements RenderizadorFormas {
  private destaques = new Set<string>();
  private destruido = false;
  /** Estatística da última pintura (diagnóstico e testes). */
  public ultima: EstatisticasPintura = { itens: 0, marcas: 0, preenchimentos: 0, tracos: 0, chamadas: 0 };

  /** Perfil de qualidade `baixa`: ignora `dash` (linha contínua, mais barata no Canvas 2D). */
  private semTracejado = false;

  constructor(private readonly alvos: AlvosPintura) {}

  public definirTracejado(ligado: boolean): void {
    this.semTracejado = !ligado;
  }

  public destacar(ids: Iterable<string>): void {
    this.destaques = new Set(ids);
  }

  public limpar(): void {
    const s = this.alvos.sobreposicao();
    if (s) this.limparSuperficie(s);
  }

  public destruir(): void {
    this.destruido = true;
    this.destaques.clear();
  }

  public desenhar(lista: ListaDesenho, vista: Vista, opcoes: OpcoesDesenho = {}): EstatisticasPintura {
    const p = this.desenharFatiado(lista, vista, opcoes);
    p.passo(Number.POSITIVE_INFINITY);
    return p.estatisticas;
  }

  /**
   * A mesma pintura de `desenhar`, retomável: cada `passo(prazo)` pinta até o instante `prazo` (no relógio `agora`) e
   * devolve se terminou. A superfície é limpa (se for o caso) no primeiro passo; o estilo do lote é redefinido a cada
   * retomada (outra pintura pode ter mexido no contexto entre dois passos). Com `recorte`, o recorte é refeito a cada
   * passo. `ultima` recebe a estatística quando termina.
   */
  public desenharFatiado(lista: ListaDesenho, vista: Vista, opcoes: OpcoesDesenho = {}, agora: () => number = agoraPadrao): PinturaFatiada {
    const est: EstatisticasPintura = { itens: 0, marcas: 0, caixas: 0, preenchimentos: 0, tracos: 0, chamadas: 0 };
    if (this.destruido || !lista) return { passo: () => true, estatisticas: est };
    const sobre = opcoes.alvo === 'sobreposicao';
    const dpr = vista && finito(vista.dpr) && vista.dpr > 0 ? vista.dpr : 1;
    const origem = lista.origem;
    const mpp = metrosPorPixelDaVista(vista);
    let camadas: CamadaLotes[] | null = null;
    let c = 0;
    let l = 0;
    let i = 0;
    let terminou = false;
    const preparar = (): CamadaLotes[] => {
      const saida: CamadaLotes[] = [];
      if (sobre) {
        const s = this.alvos.sobreposicao();
        if (s && opcoes.limpar !== false) this.limparSuperficie(s, dpr);
      }
      for (const camada of lista.camadas) {
        const sup = sobre ? this.alvos.sobreposicao() : this.alvos.camada(camada.camadaId);
        if (!sup) continue;
        if (!sobre && opcoes.limpar !== false) this.limparSuperficie(sup, dpr);
        saida.push({ sup, lotes: this.lotesDaCamada(camada, sobre, est) });
      }
      return saida;
    };
    const passo = (prazo: number): boolean => {
      if (terminou) return true;
      if (this.destruido) {
        terminou = true;
        return true;
      }
      camadas ??= preparar();
      const r = opcoes.recorte;
      while (c < camadas.length) {
        const { sup, lotes } = camadas[c];
        const ctx = sup.ctx;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (r) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(r.x, r.y, r.largura, r.altura);
          ctx.clip();
        }
        let parou = false;
        try {
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          while (l < lotes.length) {
            const lote = lotes[l];
            const pintor = this.pintorDoLote(ctx, lote, origem, est, i === 0, mpp);
            if (!pintor) {
              l++;
              i = 0;
              continue;
            }
            const n = lote.itens.length;
            while (i < n) {
              const fim = Math.min(n, i + LOTE_PINTURA);
              for (; i < fim; i++) pintor(lote.itens[i]);
              if (i < n && agora() >= prazo) {
                parou = true;
                break;
              }
            }
            if (parou) break;
            l++;
            i = 0;
            if (l < lotes.length && agora() >= prazo) {
              parou = true;
              break;
            }
          }
          if (!parou) {
            ctx.globalAlpha = 1;
            ctx.setLineDash([]);
            ctx.lineDashOffset = 0;
          }
        } finally {
          if (r) ctx.restore();
        }
        if (parou) return false;
        c++;
        l = 0;
        i = 0;
      }
      terminou = true;
      this.ultima = est;
      return true;
    };
    return { passo, estatisticas: est };
  }

  private limparSuperficie(sup: SuperficiePintura, dprPedido?: number): void {
    const dpr = dprPedido ?? sup.dpr;
    sup.ctx.setTransform(1, 0, 0, 1, 0, 0);
    sup.ctx.clearRect(0, 0, Math.ceil(sup.largura * dpr), Math.ceil(sup.altura * dpr));
    sup.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /**
   * Separa os itens da camada nos lotes de pintura, na ordem de sempre: halos (só na sobreposição), marcas, caixas,
   * polígonos/círculos, linhas e pontos; dentro de cada tipo, um lote por estilo (na ordem em que o estilo aparece).
   */
  private lotesDaCamada(camada: CamadaDesenho, sobreposicao: boolean, est: EstatisticasPintura): Lote[] {
    const marcas: ItemDesenho[] = [];
    const caixas: ItemDesenho[] = [];
    const formas: ItemDesenho[] = [];
    const linhas: ItemDesenho[] = [];
    const pontos: ItemDesenho[] = [];
    for (const it of camada.itens) {
      switch (it.forma) {
        case 'marca': marcas.push(it); break;
        case 'caixa': caixas.push(it); break;
        case 'poligono': case 'circulo': formas.push(it); break;
        case 'linha': linhas.push(it); break;
        case 'ponto': pontos.push(it); break;
        case 'curva':
          if (it.curvaFechada) formas.push(it);
          else linhas.push(it);
          break;
        default: break; // marcadores DOM não são do canvas
      }
    }
    est.itens += marcas.length + caixas.length + formas.length + linhas.length + pontos.length;
    const lotes: Lote[] = [];
    if (sobreposicao) {
      // destaque primeiro (halo por baixo), depois o desenho normal da seleção
      const halos: ItemDesenho[] = [];
      for (const grupo of [formas, linhas, pontos]) for (const it of grupo) if (it.destaque || this.destaques.has(it.id)) halos.push(it);
      if (halos.length > 0) lotes.push({ tipo: 'halo', estilo: null, itens: halos });
    }
    const porEstilo = (tipo: Lote['tipo'], itens: ItemDesenho[]): void => {
      for (const [estilo, lista] of this.agrupar(itens)) lotes.push({ tipo, estilo, itens: lista });
    };
    porEstilo('marca', marcas);
    porEstilo('caixa', caixas);
    porEstilo('area', formas);
    porEstilo('linha', linhas);
    porEstilo('area', pontos);
    return lotes;
  }

  private agrupar(itens: ItemDesenho[]): Map<EstiloVetor, ItemDesenho[]> {
    const g = new Map<EstiloVetor, ItemDesenho[]>();
    for (const it of itens) {
      const l = g.get(it.estilo);
      if (l) l.push(it);
      else g.set(it.estilo, [it]);
    }
    return g;
  }

  /**
   * Define no contexto o estilo do lote e devolve quem pinta cada item dele (`null`: o lote não pinta nada).
   * `inicio`: primeira vez que o lote é pintado (conta as chamadas de estilo na estatística; numa retomada, não).
   */
  private pintorDoLote(ctx: ContextoFormas2D, lote: Lote, o: PontoMundo, est: EstatisticasPintura, inicio: boolean, mpp: number): ((it: ItemDesenho) => void) | null {
    const e = lote.estilo;
    if (lote.tipo === 'halo') return (it) => this.halo(ctx, it, o, est);
    if (!e) return null;
    if (lote.tipo === 'marca') {
      // marcas de LOD: `fillRect` por marca, a cor definida uma vez por grupo
      ctx.fillStyle = e.corPreenchimento;
      ctx.globalAlpha = e.opacidadePreenchimento;
      if (inicio) est.chamadas += 2;
      return (m) => {
        const c = m.geometriaEmPx[0];
        if (!c) return;
        const x = c[0] - o.x;
        const y = c[1] - o.y;
        if (!(finito(x) && finito(y))) return;
        const lado = m.raioPx >= 2 ? 2 : 1;
        ctx.fillRect(Math.round(x - lado / 2), Math.round(y - lado / 2), lado, lado);
        est.marcas++;
        est.chamadas++;
      };
    }
    if (lote.tipo === 'caixa') {
      // formas miúdas: o envelope (`[minX, minY, maxX, maxY]` em px de mundo) alargado por meio traço e alinhado ao pixel,
      // num `fillRect` sem antisserrilhado; lado mínimo de 1 px. Cor e opacidade do traço (sem traço: do preenchimento).
      const tracar = e.traco && e.peso > 0;
      const preencher = e.preencher && e.opacidadePreenchimento > 0;
      if (!tracar && !preencher) return null;
      ctx.fillStyle = tracar ? e.cor : e.corPreenchimento;
      ctx.globalAlpha = tracar ? (e.opacidadeTraco ?? 1) : e.opacidadePreenchimento;
      const meio = tracar ? e.peso / 2 : 0;
      if (inicio) est.chamadas += 2;
      return (it) => {
        const c = it.geometriaEmPx[0];
        if (!c || c.length < 4) return;
        const x0 = Math.floor(c[0] - o.x - meio);
        const y0 = Math.floor(c[1] - o.y - meio);
        const x1 = Math.ceil(c[2] - o.x + meio);
        const y1 = Math.ceil(c[3] - o.y + meio);
        if (!(finito(x0) && finito(y0) && finito(x1) && finito(y1))) return;
        ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
        est.caixas = (est.caixas ?? 0) + 1;
        est.chamadas++;
      };
    }
    // polígonos, círculos, linhas e pontos: o estilo do grupo é definido uma vez; cada forma é um caminho próprio com
    // preenchimento (se o estilo preenche e o tipo é área) e traço
    const preencher = lote.tipo === 'area' && e.preencher && (e.opacidadePreenchimento > 0 || !!e.hachura);
    const tracar = e.traco && e.peso > 0;
    if (!preencher && !tracar) return null;
    const fundo = preencher ? preenchimentoDe(e, mpp, o) : null;
    if (fundo) ctx.fillStyle = fundo.estilo;
    if (tracar) {
      ctx.strokeStyle = e.cor;
      ctx.lineWidth = e.pesoMetros && mpp > 0 ? Math.max(0.5, e.pesoMetros / mpp) + (e.pesoExtraPx ?? 0) : e.peso;
      ctx.setLineDash(this.semTracejado ? [] : tracejadoPx(e, mpp));
      ctx.lineDashOffset = this.semTracejado ? 0 : (e.deslocamentoDash ?? 0);
      ctx.lineCap = e.terminacao ?? 'round';
      ctx.lineJoin = e.juncao ?? 'round';
    }
    if (inicio) est.chamadas += 3;
    const alfaPreenchimento = fundo?.opacidade ?? e.opacidadePreenchimento;
    const alfaTraco = e.opacidadeTraco ?? 1;
    return (it) => {
      ctx.beginPath();
      this.caminho(ctx, it, o);
      if (preencher) {
        ctx.globalAlpha = alfaPreenchimento;
        ctx.fill();
        est.preenchimentos++;
        est.chamadas++;
      }
      if (tracar) {
        ctx.globalAlpha = alfaTraco;
        ctx.stroke();
        est.tracos++;
        est.chamadas++;
        if (e.setas && it.forma === 'linha') {
          this.setasDeSentido(ctx, it, o, e.setas.intervaloPx, e.setas.tamanhoPx, tracejadoPx(e, mpp));
          est.chamadas++;
        }
      }
    };
  }

  /** Chevrons no sentido do traçado, a cada `intervalo` px (o primeiro a meio intervalo do início). */
  private setasDeSentido(ctx: ContextoFormas2D, it: ItemDesenho, o: PontoMundo, intervalo: number, tam: number, dash: number[]): void {
    ctx.setLineDash([]);
    ctx.beginPath();
    for (const p of it.geometriaEmPx) {
      let falta = intervalo / 2;
      for (let i = 2; i + 1 < p.length; i += 2) {
        const x0 = p[i - 2] - o.x;
        const y0 = p[i - 1] - o.y;
        const x1 = p[i] - o.x;
        const y1 = p[i + 1] - o.y;
        if (!(finito(x0) && finito(y0) && finito(x1) && finito(y1))) continue;
        const len = Math.hypot(x1 - x0, y1 - y0);
        if (len <= 0) continue;
        const ux = (x1 - x0) / len;
        const uy = (y1 - y0) / len;
        let d = falta;
        while (d <= len) {
          const cx = x0 + ux * d;
          const cy = y0 + uy * d;
          // ponta em (cx,cy); asas para trás, abertas a ±140° da direção
          ctx.moveTo(cx - ux * tam - uy * tam, cy - uy * tam + ux * tam);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx - ux * tam + uy * tam, cy - uy * tam - ux * tam);
          d += intervalo;
        }
        falta = d - len;
      }
    }
    ctx.stroke();
    ctx.setLineDash(dash);
  }

  /** Caminho de um item: anéis/partes (polígono e linha), círculo ou ponto. */
  private caminho(ctx: ContextoFormas2D, it: ItemDesenho, o: PontoMundo): void {
    if (it.forma === 'circulo' || it.forma === 'ponto') {
      const c = it.geometriaEmPx[0];
      if (!c) return;
      const x = c[0] - o.x;
      const y = c[1] - o.y;
      if (finito(x) && finito(y) && finito(it.raioPx)) {
        ctx.moveTo(x + it.raioPx, y);
        ctx.arc(x, y, it.raioPx, 0, Math.PI * 2);
      }
      return;
    }
    if (it.forma === 'curva') {
      const temBezier = typeof ctx.bezierCurveTo === 'function';
      const fechar = !!it.curvaFechada;
      for (const p of it.geometriaEmPx) {
        if (p.length < 8) continue;
        let ok = false;
        let ultimoX = NaN;
        let ultimoY = NaN;
        for (let i = 0; i + 7 < p.length; i += 8) {
          const x0 = p[i] - o.x;
          const y0 = p[i + 1] - o.y;
          const cx1 = p[i + 2] - o.x;
          const cy1 = p[i + 3] - o.y;
          const cx2 = p[i + 4] - o.x;
          const cy2 = p[i + 5] - o.y;
          const x1 = p[i + 6] - o.x;
          const y1 = p[i + 7] - o.y;
          if (!(finito(x0) && finito(y0) && finito(cx1) && finito(cy1) && finito(cx2) && finito(cy2) && finito(x1) && finito(y1))) continue;
          if (!ok || x0 !== ultimoX || y0 !== ultimoY) {
            ctx.moveTo(x0, y0);
            ok = true;
          }
          if (temBezier) ctx.bezierCurveTo!(cx1, cy1, cx2, cy2, x1, y1);
          else ctx.lineTo(x1, y1);
          ultimoX = x1;
          ultimoY = y1;
        }
        if (ok && fechar) ctx.closePath();
      }
      return;
    }
    const fechar = it.forma === 'poligono';
    for (const p of it.geometriaEmPx) {
      const n = p.length >> 1;
      if (n < 2) continue;
      let ok = false;
      for (let i = 0; i < n; i++) {
        const x = p[i * 2] - o.x;
        const y = p[i * 2 + 1] - o.y;
        if (!(finito(x) && finito(y))) continue;
        if (!ok) {
          ctx.moveTo(x, y);
          ok = true;
        } else ctx.lineTo(x, y);
      }
      if (ok && fechar) ctx.closePath();
    }
  }

  /** Halo de destaque (hover): traço claro, mais grosso, por baixo do desenho normal. */
  private halo(ctx: ContextoFormas2D, it: ItemDesenho, o: PontoMundo, est: EstatisticasPintura): void {
    ctx.strokeStyle = CORES_HALO;
    ctx.lineWidth = Math.max(it.estilo.peso, 1) + 4;
    ctx.globalAlpha = 0.9;
    ctx.setLineDash([]);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    this.caminho(ctx, it, o);
    ctx.stroke();
    est.tracos++;
    est.chamadas += 4;
  }
}
