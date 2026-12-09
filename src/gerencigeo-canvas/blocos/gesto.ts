/*
 * Gesto de mouse sobre a instância (L2, puro): traduz "ponto de referência + ponto atual do cursor" em mover, girar ou
 * escalar o bloco. Não toca em DOM nem em Leaflet: o canvas fornece os pontos do mapa e grava o resultado. Nunca lança.
 */
import { deslocarGeometria } from '../feature_algoritmos';
import type { GeometriaFeicao, Par } from '../feature_types';
import { ESPACO_GEOGRAFICO } from '../espaco/espaco_geografico';
import type { Espaco } from '../espaco/espaco_tipos';
import type { TransformacaoInstancia } from './tipos';

export type TipoGestoBloco = 'mover' | 'girar' | 'escalar';

export interface OpcoesGesto {
  espaco?: Espaco;
  /** Arredonda o ângulo (ou o deslocamento do giro) a múltiplos deste passo em graus (ex.: 15 com Shift). */
  passoGraus?: number;
  /** Fator mínimo e máximo do escalar (padrão 0,01 e 1000). */
  escalaMin?: number;
  escalaMax?: number;
}

/** O que o gesto muda no mestre: a guia (mover) e/ou a transformação (girar, escalar). */
export interface EfeitoGesto {
  guia?: GeometriaFeicao;
  xf?: Partial<TransformacaoInstancia>;
}

const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const parValido = (p: unknown): p is Par => Array.isArray(p) && p.length >= 2 && fin(p[0]) && fin(p[1]);

/** Origem do bloco: o 1º vértice da guia (o ponto de inserção quando a guia é um ponto). `null` se a guia é inválida. */
export function origemDaGuia(guia: GeometriaFeicao): Par | null {
  try {
    const v: unknown = guia.tipo === 'Point' || guia.tipo === 'Text' ? guia.coordenada
      : guia.tipo === 'Circle' ? guia.centro
        : guia.tipo === 'LineString' ? guia.coordenadas[0]
          : guia.aneis[0]?.[0];
    return parValido(v) ? [v[0], v[1]] : null;
  } catch {
    return null;
  }
}

/** Deslocamento em metros (leste, norte) de `de` até `para`. `null` com pontos inválidos. */
export function deslocamentoDoGesto(de: Par, para: Par, espaco: Espaco = ESPACO_GEOGRAFICO): { lesteM: number; norteM: number } | null {
  if (!parValido(de) || !parValido(para)) return null;
  const [x, y] = espaco.planoLocal(de).paraXY(para);
  return fin(x) && fin(y) ? { lesteM: x, norteM: y } : null;
}

/** Ângulo em graus (anti-horário a partir do leste) da direção `centro → p`. `null` se `p` coincide com o centro. */
function anguloDe(centro: Par, p: Par, espaco: Espaco): number | null {
  const [x, y] = espaco.planoLocal(centro).paraXY(p);
  if (!fin(x) || !fin(y) || Math.hypot(x, y) < 1e-9) return null;
  return (Math.atan2(y, x) * 180) / Math.PI;
}

/** Quanto o cursor girou em torno do `centro` (graus, em (−180, 180]), de `ref` até `atual`. `null` se algum coincide com o centro. */
export function anguloDoGesto(centro: Par, ref: Par, atual: Par, opcoes: OpcoesGesto = {}): number | null {
  if (!parValido(centro) || !parValido(ref) || !parValido(atual)) return null;
  const espaco = opcoes.espaco ?? ESPACO_GEOGRAFICO;
  const a0 = anguloDe(centro, ref, espaco);
  const a1 = anguloDe(centro, atual, espaco);
  if (a0 === null || a1 === null) return null;
  let d = a1 - a0;
  while (d > 180) d -= 360;
  while (d <= -180) d += 360;
  const passo = opcoes.passoGraus;
  if (fin(passo) && passo > 0) d = Math.round(d / passo) * passo;
  return d;
}

/** Fator de escala: distância(centro, atual) ÷ distância(centro, ref), limitado a [escalaMin, escalaMax]. `null` se `ref` coincide com o centro. */
export function fatorDoGesto(centro: Par, ref: Par, atual: Par, opcoes: OpcoesGesto = {}): number | null {
  if (!parValido(centro) || !parValido(ref) || !parValido(atual)) return null;
  const espaco = opcoes.espaco ?? ESPACO_GEOGRAFICO;
  const pl = espaco.planoLocal(centro);
  const [rx, ry] = pl.paraXY(ref);
  const [ax, ay] = pl.paraXY(atual);
  const dr = Math.hypot(rx, ry);
  const da = Math.hypot(ax, ay);
  if (!fin(dr) || !fin(da) || dr < 1e-9) return null;
  const min = fin(opcoes.escalaMin) && opcoes.escalaMin > 0 ? opcoes.escalaMin : 0.01;
  const max = fin(opcoes.escalaMax) && opcoes.escalaMax >= min ? opcoes.escalaMax : 1000;
  return Math.min(max, Math.max(min, da / dr));
}

/**
 * Efeito do gesto sobre o mestre. `guia` e `xfAtual` são os do mestre antes do gesto; `ref` é o 1º clique e `atual` o cursor.
 * Mover vale para qualquer guia; girar e escalar só para guia de ponto (as outras guias não têm transformação).
 * `null` quando o gesto não define efeito (pontos inválidos, centro coincidente, guia sem transformação).
 */
export function efeitoDoGesto(
  tipo: TipoGestoBloco, guia: GeometriaFeicao, xfAtual: TransformacaoInstancia | undefined, ref: Par, atual: Par, opcoes: OpcoesGesto = {}
): EfeitoGesto | null {
  try {
    const espaco = opcoes.espaco ?? ESPACO_GEOGRAFICO;
    if (tipo === 'mover') {
      const d = deslocamentoDoGesto(ref, atual, espaco);
      return d ? { guia: deslocarGeometria(guia, d.lesteM, d.norteM, espaco) } : null;
    }
    const centro = origemDaGuia(guia);
    if (!centro || guia.tipo !== 'Point') return null;
    if (tipo === 'girar') {
      const d = anguloDoGesto(centro, ref, atual, opcoes);
      if (d === null) return null;
      const r = (xfAtual?.rotacao ?? 0) + d;
      return { xf: { rotacao: ((r % 360) + 360) % 360 } };
    }
    if (tipo === 'escalar') {
      const f = fatorDoGesto(centro, ref, atual, opcoes);
      if (f === null) return null;
      return { xf: { escalaX: (xfAtual?.escalaX ?? 1) * f, escalaY: (xfAtual?.escalaY ?? xfAtual?.escalaX ?? 1) * f } };
    }
    return null;
  } catch {
    return null;
  }
}
