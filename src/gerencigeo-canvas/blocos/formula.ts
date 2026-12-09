/*
 * Fórmulas dos parâmetros (L2, puro). Reusa o avaliador seguro de expressões do kit (`avaliarExpressaoMatematica`: sem
 * `eval`, trigonometria em graus, vírgula decimal). O avaliador não tem variáveis: os nomes dos parâmetros são trocados
 * pelo valor numérico antes de avaliar, o que é seguro porque só entram números.
 */
import { avaliarExpressaoMatematica } from '../../components/ui-tabela-propriedades/avaliador-expressao';
import type { Expr } from './tipos';

/** Nomes que o avaliador já usa (funções e constantes): não servem de id de parâmetro. */
export const NOMES_RESERVADOS: ReadonlySet<string> = new Set([
  'pi', 'e', 'sqrt', 'abs', 'round', 'floor', 'ceil', 'trunc', 'sign', 'log', 'ln', 'deg', 'rad', 'sin', 'cos', 'tan',
  'asin', 'acos', 'atan', 'min', 'max', 'pow', 'hypot', 'atan2', 'mod'
]);

// número (consumido inteiro, para `1e5` não virar o nome `e5`) | nome | qualquer outro caractere
const TOKEN = /(\d+(?:[.,]\d+)?(?:[eE][+-]?\d+)?|[.,]\d+)|([A-Za-z_][A-Za-z0-9_]*)|([\s\S])/g;

/** Troca os nomes de `variaveis` pelo valor entre parênteses; nomes seguidos de `(` (funções) e desconhecidos ficam. */
export function substituirVariaveis(expr: string, variaveis: Readonly<Record<string, number>>): string {
  const tokens = [...expr.matchAll(TOKEN)];
  let saida = '';
  for (let i = 0; i < tokens.length; i++) {
    const [texto, numero, nome] = tokens[i];
    if (numero !== undefined || nome === undefined) {
      saida += texto;
      continue;
    }
    // função: o próximo caractere não-espaço é "("
    let j = i + 1;
    while (j < tokens.length && /^\s$/.test(tokens[j][0])) j++;
    const ehFuncao = j < tokens.length && tokens[j][0] === '(';
    if (!ehFuncao && Object.prototype.hasOwnProperty.call(variaveis, nome) && Number.isFinite(variaveis[nome])) {
      saida += `(${variaveis[nome]})`;
    } else {
      saida += texto;
    }
  }
  return saida;
}

/** Valor da expressão, ou `null` se for inválida, usar nome desconhecido ou der NaN/Infinity. Nunca lança. */
export function avaliarExpr(expr: Expr | undefined | null, variaveis: Readonly<Record<string, number>> = {}): number | null {
  try {
    if (typeof expr === 'number') return Number.isFinite(expr) ? expr : null;
    if (typeof expr !== 'string' || !expr.trim()) return null;
    const r = avaliarExpressaoMatematica(substituirVariaveis(expr, variaveis));
    return typeof r === 'number' && Number.isFinite(r) ? r : null;
  } catch {
    return null;
  }
}
