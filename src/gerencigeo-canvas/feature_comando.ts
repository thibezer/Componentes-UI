/*
 * Linha de comando do desenho (L2, puro, sem DOM): texto digitado → comando tipado.
 *
 * Números aceitam vírgula ou ponto decimal; os dois valores de um par são separados por `;` ou espaço.
 *   `20`      distância na direção do cursor      `@10;5`    10 para leste e 5 para norte do último ponto
 *   `20<45`   distância e ângulo (0° = leste)     `-51;-23`  coordenada absoluta (x;y = longitude;latitude)
 */

import type { Ferramenta } from './feature_desenho';
import { PASSO_ORTO, PASSO_POLAR, type PassoTrava } from './feature_trava';

export type ComandoDigitado =
  | { tipo: 'ferramenta'; ferramenta: Ferramenta }
  | { tipo: 'distancia'; valor: number }
  | { tipo: 'polar'; distancia: number; angulo: number }
  | { tipo: 'relativo'; dx: number; dy: number }
  | { tipo: 'absoluto'; x: number; y: number }
  /** `passo` `undefined` = alternar o padrão. */
  | { tipo: 'trava'; familia: 'orto' | 'polar'; passo: PassoTrava | undefined }
  | { tipo: 'concluir' }
  | { tipo: 'desfazer' }
  | { tipo: 'sair' }
  | { tipo: 'invalido'; texto: string };

export const ATALHOS_COMANDO: Readonly<Record<string, Ferramenta>> = {
  p: 'ponto', ponto: 'ponto', l: 'linha', linha: 'linha', pl: 'poligono', poligono: 'poligono', r: 'retangulo', ret: 'retangulo', retangulo: 'retangulo',
  c: 'circulo', circulo: 'circulo', el: 'elipse', elipse: 'elipse', 'poligono-regular': 'poligono-regular', estrela: 'estrela',
  t: 'texto', texto: 'texto', caneta: 'caneta', di: 'medir-distancia', 'medir-distancia': 'medir-distancia', aa: 'medir-area', 'medir-area': 'medir-area',
  dividir: 'dividir', of: 'offset', offset: 'offset', laco: 'selecao-laco', 'selecao-laco': 'selecao-laco', 'conta-gotas': 'conta-gotas',
  m: 'mover', mover: 'mover', ro: 'girar', girar: 'girar', sc: 'escalar', escalar: 'escalar', mi: 'espelhar', espelhar: 'espelhar',
  tr: 'aparar', aparar: 'aparar', ex: 'estender', estender: 'estender',
  dal: 'cota', cota: 'cota', dli: 'cota-linear', 'cota-linear': 'cota-linear', dan: 'cota-angular', 'cota-angular': 'cota-angular'
};

const NUM = '([+-]?(?:\\d+(?:[.,]\\d+)?|[.,]\\d+))';
const POLAR = new RegExp(`^@?${NUM}\\s*<\\s*${NUM}$`);
const PAR = new RegExp(`^(@?)${NUM}(?:\\s*;\\s*|\\s+)${NUM}$`);
const SO_NUMERO = new RegExp(`^${NUM}$`);

const numero = (t: string): number => Number(t.replace(',', '.'));

function trava(familia: 'orto' | 'polar', argumento: string | undefined): ComandoDigitado | null {
  if (argumento === undefined) return { tipo: 'trava', familia, passo: undefined };
  if (argumento === 'off' || argumento === 'nao') return { tipo: 'trava', familia, passo: null };
  if (argumento === 'on' || argumento === 'sim') return { tipo: 'trava', familia, passo: familia === 'orto' ? PASSO_ORTO : PASSO_POLAR };
  const n = SO_NUMERO.test(argumento) ? numero(argumento) : NaN;
  return familia === 'polar' && n > 0 && n <= 180 ? { tipo: 'trava', familia, passo: n } : null;
}

/** Linha vazia é `concluir` (o Enter vazio dos CAD). */
export function interpretarComando(entrada: unknown): ComandoDigitado {
  const bruto = typeof entrada === 'string' ? entrada.trim() : '';
  const t = bruto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const invalido: ComandoDigitado = { tipo: 'invalido', texto: bruto };
  if (typeof entrada !== 'string') return invalido;
  if (t === '' || t === 'ok' || t === 'fim') return { tipo: 'concluir' };
  if (t === 'u' || t === 'desfazer') return { tipo: 'desfazer' };
  if (t === 'esc' || t === 'sair' || t === 'cancelar') return { tipo: 'sair' };
  const [palavra, argumento, resto] = t.split(/\s+/);
  if ((palavra === 'orto' || palavra === 'polar') && resto === undefined) return trava(palavra, argumento) ?? invalido;
  if (Object.prototype.hasOwnProperty.call(ATALHOS_COMANDO, t)) return { tipo: 'ferramenta', ferramenta: ATALHOS_COMANDO[t] };

  const polar = POLAR.exec(t);
  if (polar) {
    const distancia = numero(polar[1]);
    return distancia > 0 ? { tipo: 'polar', distancia, angulo: numero(polar[2]) } : invalido;
  }
  const par = PAR.exec(t);
  if (par) {
    const [a, b] = [numero(par[2]), numero(par[3])];
    return par[1] ? { tipo: 'relativo', dx: a, dy: b } : { tipo: 'absoluto', x: a, y: b };
  }
  if (SO_NUMERO.test(t)) {
    const valor = numero(t);
    return valor > 0 ? { tipo: 'distancia', valor } : invalido;
  }
  return invalido;
}
