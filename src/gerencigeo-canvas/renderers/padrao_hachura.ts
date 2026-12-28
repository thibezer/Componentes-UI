/*
 * Padrão de preenchimento da hachura: um ladrilho com o fundo da forma (cor e opacidade) e as linhas por cima, então um
 * único `fill()` com opacidade 1 pinta os dois, no renderizador canvas e no Leaflet (Canvas).
 */

import type { EstiloVetor } from '../motor/estilo';
import type { HachuraResolvida } from '../motor/hachura';

const cache = new Map<string, CanvasPattern | null>();
const MAXIMO_EM_CACHE = 200;

/** O padrão pronto para `fillStyle`, ou `null` sem Canvas 2D (SSR, testes): o chamador usa a cor lisa. */
export function padraoHachura(h: HachuraResolvida, fundo: string, opacidadeFundo: number, mpp = 0, ancora?: { x: number; y: number }): CanvasPattern | null {
  if (typeof OffscreenCanvas === 'undefined') return null;
  const dpr = Math.max(1, (globalThis as { devicePixelRatio?: number }).devicePixelRatio || 1);
  const passo = passoHachuraPx(h, mpp);
  const chave = `${h.angulo}|${passo}|${h.cor}|${h.espessura}|${h.cruzada}|${fundo}|${opacidadeFundo}|${dpr}`;
  const pronto = cache.get(chave);
  if (pronto !== undefined) return posicionar(pronto, h.angulo, passo, dpr, ancora);
  let padrao: CanvasPattern | null = null;
  try {
    const lado = Math.round(passo * dpr);
    const c = new OffscreenCanvas(lado, lado);
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.globalAlpha = Math.min(1, Math.max(0, opacidadeFundo));
      ctx.fillStyle = fundo;
      ctx.fillRect(0, 0, lado, lado);
      ctx.globalAlpha = 1;
      ctx.fillStyle = h.cor;
      const esp = Math.max(1, h.espessura * dpr);
      ctx.fillRect(0, 0, lado, esp);
      if (h.cruzada) ctx.fillRect(0, 0, esp, lado);
      padrao = ctx.createPattern(c, 'repeat');
    }
  } catch {
    padrao = null;
  }
  if (cache.size >= MAXIMO_EM_CACHE) cache.clear();
  cache.set(chave, padrao);
  return posicionar(padrao, h.angulo, passo, dpr, ancora);
}

/** Px entre as linhas na vista atual: os metros convertidos pelo zoom, dentro do que se enxerga e cabe num ladrilho. */
export function passoHachuraPx(h: HachuraResolvida, mpp: number): number {
  if (!h.espacamentoMetros || !(mpp > 0)) return h.espacamento;
  return Math.round(Math.min(1024, Math.max(3, h.espacamentoMetros / mpp)));
}

/**
 * Gira o padrão. Com `ancora` (origem do canvas em px de mundo), as linhas ficam presas ao terreno ao arrastar o mapa;
 * o padrão é partilhado, então a posição é refeita a cada uso.
 */
function posicionar(padrao: CanvasPattern | null, angulo: number, passo: number, dpr: number, ancora?: { x: number; y: number }): CanvasPattern | null {
  if (!padrao?.setTransform || typeof DOMMatrix === 'undefined') return padrao;
  // o y da tela cresce para baixo: ângulo anti-horário é rotação negativa
  const m = new DOMMatrix().rotate(-angulo);
  if (ancora) {
    const r = (angulo * Math.PI) / 180;
    const [x, y] = [-ancora.x, -ancora.y];
    const lado = Math.round(passo * dpr) / dpr;
    m.translateSelf((x * Math.cos(r) - y * Math.sin(r)) % lado, (x * Math.sin(r) + y * Math.cos(r)) % lado);
  }
  padrao.setTransform(m.scale(1 / dpr));
  return padrao;
}

/** O `fillStyle` da forma: o padrão de hachura quando há um (já com o fundo), senão a cor lisa com sua opacidade. */
export function preenchimentoDe(e: EstiloVetor, mpp = 0, ancora?: { x: number; y: number }): { estilo: string | CanvasPattern; opacidade: number } {
  const padrao = e.hachura ? padraoHachura(e.hachura, e.corPreenchimento, e.opacidadePreenchimento, mpp, ancora) : null;
  return padrao ? { estilo: padrao, opacidade: 1 } : { estilo: e.corPreenchimento, opacidade: e.opacidadePreenchimento };
}
