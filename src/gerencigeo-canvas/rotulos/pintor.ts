import { fonteDoRotulo } from './estilo';
import type { EstiloRotulo, RotuloPosicionado } from './tipos';

/** O pedaço do `CanvasRenderingContext2D` que os rótulos usam (testável com um falso). */
export interface ContextoTexto {
  font: string;
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  lineJoin: CanvasLineJoin;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(a: number): void;
  fillText(t: string, x: number, y: number): void;
  strokeText(t: string, x: number, y: number): void;
  measureText(t: string): { width: number };
}

/**
 * Larguras já medidas (fonte → texto → px). Vive entre quadros: o pan repete os mesmos textos e `measureText` é caro.
 * Compartilhada porque a largura só depende de fonte e texto.
 */
const larguras = new Map<string, Map<string, number>>();
let totalLarguras = 0;
const LIMITE_LARGURAS = 20000;

/** Mede o texto com a fonte do estilo (cache por fonte+texto, mantido entre quadros). */
export function criarMedidor(ctx: ContextoTexto): (texto: string, estilo: EstiloRotulo) => number {
  return (texto, estilo) => {
    const fonte = fonteDoRotulo(estilo);
    let porTexto = larguras.get(fonte);
    const guardada = porTexto?.get(texto);
    if (guardada !== undefined) return guardada;
    ctx.font = fonte;
    let w = 0;
    try {
      w = ctx.measureText(texto).width;
    } catch {
      w = texto.length * estilo.tamanhoPx * 0.55; // Regra #0: estimativa se o navegador falhar
    }
    if (totalLarguras >= LIMITE_LARGURAS) {
      larguras.clear();
      totalLarguras = 0;
      porTexto = undefined;
    }
    if (!porTexto) {
      porTexto = new Map();
      larguras.set(fonte, porTexto);
    }
    porTexto.set(texto, w);
    totalLarguras++;
    return w;
  };
}

/** Pinta os rótulos já posicionados: contorno (halo) primeiro, depois o preenchimento. O `ctx` já está na escala do dpr. */
export function pintarRotulos(ctx: ContextoTexto, lista: ReadonlyArray<RotuloPosicionado>): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const r of lista) {
    const e = r.entrada.estilo;
    ctx.save();
    try {
      ctx.translate(r.x, r.y);
      if (r.angulo !== 0) ctx.rotate(r.angulo);
      ctx.font = fonteDoRotulo(e);
      if (e.larguraHaloPx > 0) {
        ctx.strokeStyle = e.corHalo;
        ctx.lineWidth = e.larguraHaloPx;
        ctx.strokeText(r.entrada.texto, 0, 0);
      }
      ctx.fillStyle = e.cor;
      ctx.fillText(r.entrada.texto, 0, 0);
    } finally {
      ctx.restore();
    }
  }
}
