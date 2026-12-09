/*
 * Transformações do bloco (L2, puro): da geometria local (metros, x leste / y norte) para o mapa e de volta, mais a matriz
 * da instância (escala, espelho, rotação). Reusa `Matriz2D` e o plano local do `Espaco`, então serve ao espaço geográfico
 * e ao plano da prancha.
 */
import type { GeometriaFeicao, NoCurva, Par } from '../feature_types';
import type { Espaco } from '../espaco/espaco_tipos';
import { compor, escala, rotacao, translacao, type Matriz2D } from '../espaco/espaco_matriz';
import { sanearXf } from './marcas';
import type { DefinicaoBloco, TransformacaoInstancia } from './tipos';

const GRAU = Math.PI / 180;

/** Aplica `fn` a todo par da geometria (vértices, alças das curvas, centro). `fatorRaio` multiplica o raio do círculo. */
export function mapearGeometria(g: GeometriaFeicao, fn: (p: Par) => Par, fatorRaio = 1): GeometriaFeicao {
  const no = (n: NoCurva): NoCurva => {
    const novo: NoCurva = { ponto: fn(n.ponto) };
    if (n.entrada) novo.entrada = fn(n.entrada);
    if (n.saida) novo.saida = fn(n.saida);
    if (n.modo) novo.modo = n.modo;
    return novo;
  };
  switch (g.tipo) {
    case 'Point': return { tipo: 'Point', coordenada: fn(g.coordenada) };
    case 'Text': return { ...g, coordenada: fn(g.coordenada) };
    case 'Circle': return { ...g, centro: fn(g.centro), raioMetros: g.raioMetros * fatorRaio };
    case 'LineString': {
      const nova: GeometriaFeicao = { tipo: 'LineString', coordenadas: g.coordenadas.map(fn) };
      if (g.partes) nova.partes = g.partes.map((p) => p.map(fn));
      if (g.curva) nova.curva = g.curva.map(no);
      return nova;
    }
    case 'Polygon': {
      const nova: GeometriaFeicao = { tipo: 'Polygon', aneis: g.aneis.map((a) => a.map(fn)) };
      if (g.curva) nova.curva = g.curva.map(no);
      return nova;
    }
  }
}

/** Fator de área linear da matriz (raiz do |determinante|): quanto o raio de um círculo cresce. */
export function fatorDaMatriz(m: Matriz2D): number {
  const f = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
  return Number.isFinite(f) ? f : 1;
}

/**
 * Matriz da instância: leva a geometria local (relativa ao `pontoBase`) ao referencial do mapa em metros: tira o ponto base,
 * escala/espelha e gira (nessa ordem). Só a guia de ponto tem transformação; linha e polígono usam a identidade.
 */
export function matrizDaInstancia(
  def: Pick<DefinicaoBloco, 'pontoBase' | 'comportamento' | 'guia'>,
  xf?: TransformacaoInstancia
): Matriz2D {
  const x = def.guia === 'ponto' ? sanearXf(xf) : undefined;
  const ex = x?.escalaX ?? 1;
  const ey = def.comportamento.escalaUniforme ? ex : (x?.escalaY ?? 1);
  const sx = ex * (x?.espelhoX ? -1 : 1);
  const sy = ey * (x?.espelhoY ? -1 : 1);
  return compor(translacao(-def.pontoBase[0], -def.pontoBase[1]), escala(sx, sy), rotacao((x?.rotacao ?? 0) * GRAU));
}

/** Rotação da instância em radianos (0 quando a guia não é ponto). */
export function rotacaoDaInstancia(guia: DefinicaoBloco['guia'], xf?: TransformacaoInstancia): number {
  return guia === 'ponto' ? (sanearXf(xf)?.rotacao ?? 0) * GRAU : 0;
}

/** Geometria do mapa → referencial local em metros com origem em `origem` (x leste, y norte). */
export function mapaParaLocal(g: GeometriaFeicao, origem: Par, espaco: Espaco): GeometriaFeicao {
  const pl = espaco.planoLocal(origem);
  return mapearGeometria(g, (p) => pl.paraXY(p));
}

/** Referencial local em metros (origem em `origem`) → geometria do mapa. */
export function localParaMapa(g: GeometriaFeicao, origem: Par, espaco: Espaco): GeometriaFeicao {
  const pl = espaco.planoLocal(origem);
  return mapearGeometria(g, (p) => pl.deXY(p));
}
