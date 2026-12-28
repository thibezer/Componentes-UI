/*
 * Matriz (array do CAD): cópias em grade ou em volta de um centro (L2, puro). Entrada inválida devolve `null`.
 */

import { tracosDeCorte, transformarGeometria, type Transformacao } from './feature_transformacoes';
import type { GeometriaFeicao, LatLonPar } from './feature_types';
import type { Espaco } from './espaco/espaco_tipos';
import { ESPACO_GEOGRAFICO } from './espaco/espaco_geografico';

export type DefinicaoMatriz =
  /** Grade: `dx` m para leste e `dy` m para norte entre colunas e linhas; o original é a primeira posição. */
  | { tipo: 'retangular'; linhas: number; colunas: number; dx: number; dy: number }
  /** `quantidade` conta o original; `angulo` é o total coberto (360 = volta inteira); `girar: false` mantém a orientação. */
  | { tipo: 'polar'; centro: LatLonPar; quantidade: number; angulo?: number; girar?: boolean };

/** Teto de cópias (vezes a quantidade de feições) para um valor digitado errado não travar a tela. */
export const MAXIMO_COPIAS_MATRIZ = 2000;

const par = (p: unknown): p is LatLonPar => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const inteiro = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1;

/** Meio do envelope das geometrias (referência da grade e da matriz polar sem giro). */
export function meioDe(geometrias: readonly GeometriaFeicao[], espaco: Espaco = ESPACO_GEOGRAFICO): LatLonPar | null {
  let [minA, maxA, minB, maxB] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const g of geometrias) {
    const pts = g.tipo === 'Point' || g.tipo === 'Text' ? [g.coordenada] : tracosDeCorte(g, espaco).flat();
    for (const [a, b] of pts) {
      minA = Math.min(minA, a); maxA = Math.max(maxA, a);
      minB = Math.min(minB, b); maxB = Math.max(maxB, b);
    }
  }
  return Number.isFinite(minA) && Number.isFinite(minB) ? [(minA + maxA) / 2, (minB + maxB) / 2] : null;
}

/** As cópias (sem o original): `copias[i][j]` é a i-ésima posição da j-ésima geometria. */
export function copiasEmMatriz(
  geometrias: readonly GeometriaFeicao[], def: DefinicaoMatriz, espaco: Espaco = ESPACO_GEOGRAFICO
): GeometriaFeicao[][] | null {
  if (!Array.isArray(geometrias) || !geometrias.length || !def) return null;
  const meio = meioDe(geometrias, espaco);
  if (!meio) return null;
  const operacoes: Transformacao[] = [];
  if (def.tipo === 'retangular') {
    const { linhas, colunas, dx, dy } = def;
    if (!inteiro(linhas) || !inteiro(colunas) || !Number.isFinite(dx) || !Number.isFinite(dy)) return null;
    const total = linhas * colunas - 1;
    if (total < 1 || total * geometrias.length > MAXIMO_COPIAS_MATRIZ) return null;
    if ((colunas > 1 && dx === 0) || (linhas > 1 && dy === 0)) return null; // cópias empilhadas
    for (let l = 0; l < linhas; l++) {
      for (let c = 0; c < colunas; c++) if (l || c) operacoes.push({ tipo: 'mover', centro: meio, dx: c * dx, dy: l * dy });
    }
  } else if (def.tipo === 'polar') {
    const { centro, quantidade, angulo = 360, girar = true } = def;
    if (!par(centro) || !inteiro(quantidade) || quantidade < 2 || !Number.isFinite(angulo) || angulo === 0 || Math.abs(angulo) > 360) return null; // além de uma volta, empilha cópias
    if ((quantidade - 1) * geometrias.length > MAXIMO_COPIAS_MATRIZ) return null;
    // volta inteira: o último não pode cair em cima do original
    const passo = angulo / (Math.abs(angulo) >= 360 ? quantidade : quantidade - 1);
    const plano = espaco.planoLocal(centro);
    const [x, y] = plano.paraXY(meio);
    for (let i = 1; i < quantidade; i++) {
      if (girar) operacoes.push({ tipo: 'girar', centro, graus: i * passo });
      else {
        const r = (i * passo * Math.PI) / 180;
        operacoes.push({ tipo: 'mover', centro, dx: x * Math.cos(r) - y * Math.sin(r) - x, dy: x * Math.sin(r) + y * Math.cos(r) - y });
      }
    }
  } else return null;

  const copias: GeometriaFeicao[][] = [];
  for (const op of operacoes) {
    const posicao = geometrias.map((g) => transformarGeometria(g, op, espaco));
    if (posicao.some((g) => !g)) return null;
    copias.push(posicao as GeometriaFeicao[]);
  }
  return copias;
}
