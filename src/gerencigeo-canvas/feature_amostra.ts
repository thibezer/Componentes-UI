import { partesDaLinha, type Feicao } from './feature_types';
import type { PontoPx, Projetor } from './feature_caixa';
import { pontoNoPoligono } from './feature_algoritmos';
import type { Espaco } from './espaco/espaco_tipos';
import { ESPACO_GEOGRAFICO } from './espaco/espaco_geografico';

/*
 * Qual feição está sob um ponto da tela (conta-gotas, consultas). Puro: recebe as candidatas e um projetor.
 * Prioridade: ponto/texto > linha > área; entre áreas, a menor.
 */

export const TOLERANCIA_AMOSTRA_PX = 6;

const dist = (a: PontoPx, b: PontoPx): number => Math.hypot(a.x - b.x, a.y - b.y);

function distSegmento(p: PontoPx, a: PontoPx, b: PontoPx): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const c = dx * dx + dy * dy;
  const t = c === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / c));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function areaEnvelopePx(f: Feicao, projetar: Projetor): number {
  const g = f.geometria;
  if (g.tipo !== 'Polygon') return 0;
  // laço em vez de Math.max(...xs): anéis com centenas de milhares de vértices estourariam a pilha
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const v of g.aneis[0]) {
    const p = projetar(v);
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return (maxX - minX) * (maxY - minY);
}

export function feicaoNoPonto(
  cursor: PontoPx,
  candidatas: Feicao[],
  projetar: Projetor,
  tolerancia = TOLERANCIA_AMOSTRA_PX,
  espaco: Espaco = ESPACO_GEOGRAFICO
): Feicao | null {
  let ponto: { f: Feicao; d: number } | null = null;
  let linha: { f: Feicao; d: number } | null = null;
  let area: { f: Feicao; a: number } | null = null;

  for (const f of candidatas) {
    if (f.excluida || f.oculta) continue;
    const g = f.geometria;
    if (g.tipo === 'Point' || g.tipo === 'Text') {
      const d = dist(cursor, projetar(g.coordenada));
      if (d <= tolerancia + 2 && (!ponto || d < ponto.d)) ponto = { f, d };
    } else if (g.tipo === 'LineString') {
      let d = Infinity;
      for (const parte of partesDaLinha(g)) {
        const px = parte.map(projetar);
        for (let i = 1; i < px.length; i++) d = Math.min(d, distSegmento(cursor, px[i - 1], px[i]));
      }
      if (d <= tolerancia && (!linha || d < linha.d)) linha = { f, d };
    } else if (g.tipo === 'Circle') {
      const c = projetar(g.centro);
      const borda = projetar(espaco.pontoDeMedidaDoRaio(g.centro, g.raioMetros));
      const r = dist(c, borda);
      if (dist(cursor, c) <= r) {
        const a = Math.PI * r * r;
        if (!area || a < area.a) area = { f, a };
      }
    } else {
      // polígono: dentro (pelo desenho do cursor em lat/lon equivalente) ou perto da borda (anel externo e furos)
      const aneisPx = g.aneis.map((anel) => anel.map(projetar));
      let d = Infinity;
      for (const anelPx of aneisPx) {
        for (let i = 0; i < anelPx.length - 1; i++) {
          d = Math.min(d, distSegmento(cursor, anelPx[i], anelPx[i + 1]));
        }
        if (anelPx.length > 2) {
          d = Math.min(d, distSegmento(cursor, anelPx[anelPx.length - 1], anelPx[0]));
        }
      }
      const dentro = pontoNoPoligono(
        [cursor.y, cursor.x],
        aneisPx.map((anel) => anel.map((p) => [p.y, p.x] as [number, number]))
      );
      if (dentro || d <= tolerancia) {
        const a = areaEnvelopePx(f, projetar);
        if (!area || a < area.a) area = { f, a };
      }
    }
  }
  return ponto?.f ?? linha?.f ?? area?.f ?? null;
}
