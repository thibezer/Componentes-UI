/*
 * Cota associativa (L2, puro): liga os pontos medidos a vértices de feições e refaz os pontos quando elas mudam.
 * O vínculo nunca é apagado: sem a feição (ou o vértice) a cota fica onde estava e volta a acompanhar se ele reaparecer.
 */

import { partesDaLinha, type Feicao, type LatLonPar } from '../feature_types';
import { ESPACO_GEOGRAFICO } from '../espaco';
import { deslocamentoDoPonto } from '../feature_entrada_valores';
import type { Cota, VinculoCota } from './tipos';

/** Cerca de 0,1 mm: o snap devolve a coordenada exata do vértice. */
const MESMO_PONTO = 1e-9;
const igual = (a: LatLonPar, b: LatLonPar): boolean => Math.abs(a[0] - b[0]) <= MESMO_PONTO && Math.abs(a[1] - b[1]) <= MESMO_PONTO;

/** Vértices que aceitam cota, sempre na mesma ordem (no círculo, o centro). */
export function verticesDaFeicao(f: Feicao): LatLonPar[] {
  const g = f.geometria;
  if (g.tipo === 'LineString') return partesDaLinha(g).flat();
  if (g.tipo === 'Polygon') return g.aneis.flat();
  if (g.tipo === 'Circle') return [g.centro];
  return [g.coordenada];
}

/** Um vínculo por ponto (`null` = ponto solto), preferindo a feição que contém mais pontos da cota. */
export function vincularPontos(pontos: readonly LatLonPar[], feicoes: readonly Feicao[]): (VinculoCota | null)[] {
  const candidatas = feicoes
    .filter((f) => !f.excluida)
    .map((f) => ({ f, v: verticesDaFeicao(f) }))
    .map((c) => ({ ...c, achados: pontos.filter((p) => c.v.some((q) => igual(p, q))).length }))
    .filter((c) => c.achados > 0)
    .sort((a, b) => b.achados - a.achados);
  return pontos.map((p) => {
    for (const { f, v } of candidatas) {
      const indice = v.findIndex((q) => igual(p, q));
      if (indice >= 0) return { camadaId: f.camadaId, id: f.id, indice, total: v.length };
    }
    return null;
  });
}

/** Leva `posicao` junto: a linha de cota mantém o afastamento em metros e acompanha o giro. */
function reposicionar(cota: Cota, antes: LatLonPar[], depois: LatLonPar[]): LatLonPar {
  const m = (de: LatLonPar, ate: LatLonPar) => deslocamentoDoPonto(ESPACO_GEOGRAFICO, de, ate);
  const mover = (origem: LatLonPar, dx: number, dy: number): LatLonPar => ESPACO_GEOGRAFICO.deslocar(origem, dx, dy);
  if (cota.tipo === 'alinhada') {
    const u = m(antes[0], antes[1]);
    const w = m(depois[0], depois[1]);
    const [lu, lw] = [Math.hypot(u.dx, u.dy), Math.hypot(w.dx, w.dy)];
    if (lu > 0 && lw > 0) {
      const p = m(antes[0], cota.posicao);
      const aoLongo = ((p.dx * u.dx + p.dy * u.dy) / lu) * (lw / lu);
      const afastado = (u.dx * p.dy - u.dy * p.dx) / lu;
      return mover(depois[0], (w.dx * aoLongo - w.dy * afastado) / lw, (w.dy * aoLongo + w.dx * afastado) / lw);
    }
  }
  if (cota.tipo === 'angular') {
    const meio = (p: LatLonPar[]): number => {
      const [a, b] = [m(p[0], p[1]), m(p[0], p[2])];
      const [na, nb] = [Math.hypot(a.dx, a.dy) || 1, Math.hypot(b.dx, b.dy) || 1];
      return Math.atan2(a.dy / na + b.dy / nb, a.dx / na + b.dx / nb);
    };
    const p = m(antes[0], cota.posicao);
    const raio = Math.hypot(p.dx, p.dy);
    const angulo = Math.atan2(p.dy, p.dx) + meio(depois) - meio(antes);
    return mover(depois[0], raio * Math.cos(angulo), raio * Math.sin(angulo));
  }
  // lineares: a média do deslocamento dos pontos
  const d = [m(antes[0], depois[0]), m(antes[1], depois[1])];
  return mover(cota.posicao, (d[0].dx + d[1].dx) / 2, (d[0].dy + d[1].dy) / 2);
}

/** A cota com os pontos atualizados pelas feições, ou `null` se nada mudou. Não altera a recebida. */
export function acompanharFeicoes(cota: Cota, buscar: (camadaId: string, id: string) => Feicao | undefined): Cota | null {
  if (!cota.vinculos) return null;
  let mudou = false;
  const vinculos = [...cota.vinculos];
  const pontos = cota.pontos.map((ponto, i) => {
    const v = vinculos[i];
    const f = v ? buscar(v.camadaId, v.id) : undefined;
    if (!v || !f || f.excluida) return ponto;
    const vertices = verticesDaFeicao(f);
    let indice = v.indice;
    if (vertices.length !== v.total) {
      // vértice incluído ou excluído: só segue se o ponto medido ainda existir
      indice = vertices.findIndex((q) => igual(q, ponto));
      if (indice < 0) return ponto;
      vinculos[i] = { ...v, indice, total: vertices.length };
      mudou = true;
    }
    const novo = vertices[indice];
    if (!novo || igual(novo, ponto)) return ponto;
    mudou = true;
    return [novo[0], novo[1]] as LatLonPar;
  });
  if (!mudou) return null;
  return { ...cota, pontos, vinculos, posicao: reposicionar(cota, cota.pontos, pontos) };
}
