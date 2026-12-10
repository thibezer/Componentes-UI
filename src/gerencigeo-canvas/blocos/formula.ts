/*
 * Fórmulas dos blocos (L2, puro). Reusa o avaliador seguro de expressões do kit (`avaliarExpressaoMatematica`: sem
 * `eval`, trigonometria em graus, vírgula decimal). O avaliador não tem variáveis: os nomes dos parâmetros e as variáveis da
 * guia (`@area`...) são trocados pelo valor numérico antes de avaliar, o que é seguro porque só entram números.
 *
 * Condição: `se(condicao; entao; senao)` (separador `;`, porque a vírgula é a decimal). A condição compara com
 * `<`, `<=`, `>`, `>=`, `==`, `!=` e combina com `&&` e `||`; sem comparador vale "diferente de zero". Só o ramo escolhido
 * é avaliado. Também é pura: nada de `eval`, e a profundidade e o tamanho são limitados.
 */
import { avaliarExpressaoMatematica } from '../../components/ui-tabela-propriedades/avaliador-expressao';
import type { Expr, ValorParametro } from './tipos';

/** Nomes que o avaliador já usa (funções e constantes): não servem de id de parâmetro. */
export const NOMES_RESERVADOS: ReadonlySet<string> = new Set([
  'pi', 'e', 'sqrt', 'abs', 'round', 'floor', 'ceil', 'trunc', 'sign', 'log', 'ln', 'deg', 'rad', 'sin', 'cos', 'tan',
  'asin', 'acos', 'atan', 'min', 'max', 'pow', 'hypot', 'atan2', 'mod', 'se', 'chave'
]);

// número (consumido inteiro, para `1e5` não virar o nome `e5`) | nome | qualquer outro caractere
const TOKEN = /(\d+(?:[.,]\d+)?(?:[eE][+-]?\d+)?|[.,]\d+)|(@?[A-Za-z_][A-Za-z0-9_]*)|([\s\S])/g;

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

const PROFUNDIDADE_MAXIMA = 8;

function numero(texto: string): number | null {
  try {
    const r = avaliarExpressaoMatematica(texto);
    return typeof r === 'number' && Number.isFinite(r) ? r : null;
  } catch {
    return null;
  }
}

/** Posição do `)` que fecha o `(` em `abre`; -1 se não fecha. */
function fechamento(s: string, abre: number): number {
  let d = 0;
  for (let i = abre; i < s.length; i++) {
    if (s[i] === '(') d++;
    else if (s[i] === ')' && --d === 0) return i;
  }
  return -1;
}

/** Parte `s` nos separadores que estão fora de qualquer parêntese. */
function partirNoTopo(s: string, separadores: readonly string[]): string[] {
  const partes: string[] = [];
  let d = 0;
  let ini = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') d++;
    else if (c === ')') d--;
    else if (d === 0) {
      const sep = separadores.find((x) => s.startsWith(x, i));
      if (sep) {
        partes.push(s.slice(ini, i));
        i += sep.length - 1;
        ini = i + 1;
      }
    }
  }
  partes.push(s.slice(ini));
  return partes;
}

function semParenteses(texto: string): string {
  let s = texto.trim();
  while (s.startsWith('(') && fechamento(s, 0) === s.length - 1) s = s.slice(1, -1).trim();
  return s;
}

function acharComparador(s: string): { pos: number; op: string } | null {
  let d = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') d++;
    else if (c === ')') d--;
    else if (d === 0) {
      const dois = s.slice(i, i + 2);
      if (dois === '<=' || dois === '>=' || dois === '==' || dois === '!=') return { pos: i, op: dois };
      if (c === '<' || c === '>') return { pos: i, op: c };
    }
  }
  return null;
}

function numeroResolvido(texto: string, prof: number): number | null {
  const r = resolverCondicionais(texto, prof + 1);
  return r === null ? null : numero(r);
}

function condicao(texto: string, prof: number): boolean | null {
  if (prof > PROFUNDIDADE_MAXIMA) return null;
  const s = semParenteses(texto);
  if (!s) return null;
  for (const [sep, todas] of [['||', false], ['&&', true]] as const) {
    const partes = partirNoTopo(s, [sep]);
    if (partes.length > 1) {
      let resultado = todas;
      for (const parte of partes) {
        const v = condicao(parte, prof + 1);
        if (v === null) return null;
        resultado = todas ? resultado && v : resultado || v;
      }
      return resultado;
    }
  }
  const cmp = acharComparador(s);
  if (!cmp) {
    const v = numeroResolvido(s, prof);
    return v === null ? null : v !== 0;
  }
  const a = numeroResolvido(s.slice(0, cmp.pos), prof);
  const b = numeroResolvido(s.slice(cmp.pos + cmp.op.length), prof);
  if (a === null || b === null) return null;
  const igual = Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  switch (cmp.op) {
    case '<': return a < b && !igual;
    case '<=': return a < b || igual;
    case '>': return a > b && !igual;
    case '>=': return a > b || igual;
    case '==': return igual;
    default: return !igual;
  }
}

/** Troca cada `se(c; a; b)` pelo número do ramo escolhido. `null` se algum estiver malformado. */
function resolverCondicionais(expr: string, prof: number): string | null {
  if (prof > PROFUNDIDADE_MAXIMA) return null;
  let s = expr;
  for (let guarda = 0; guarda < 64; guarda++) {
    const m = /(^|[^A-Za-z0-9_@])se\s*\(/i.exec(s);
    if (!m) return s;
    const inicio = m.index + m[1].length;
    const abre = m.index + m[0].length - 1;
    const fecha = fechamento(s, abre);
    if (fecha < 0) return null;
    const args = partirNoTopo(s.slice(abre + 1, fecha), [';']);
    if (args.length !== 3) return null;
    const c = condicao(args[0], prof + 1);
    if (c === null) return null;
    const v = numeroResolvido(c ? args[1] : args[2], prof + 1);
    if (v === null) return null;
    s = `${s.slice(0, inicio)}(${v})${s.slice(fecha + 1)}`;
  }
  return null;
}

/** Valor da expressão, ou `null` se for inválida, usar nome desconhecido ou der NaN/Infinity. Nunca lança. */
export function avaliarExpr(expr: Expr | undefined | null, variaveis: Readonly<Record<string, number>> = {}): number | null {
  try {
    if (typeof expr === 'number') return Number.isFinite(expr) ? expr : null;
    if (typeof expr !== 'string' || !expr.trim()) return null;
    const substituida = substituirVariaveis(expr, variaveis);
    const resolvida = /(^|[^A-Za-z0-9_@])se\s*\(/i.test(substituida) ? resolverCondicionais(substituida, 0) : substituida;
    return resolvida === null ? null : numero(resolvida);
  } catch {
    return null;
  }
}

// ---------- textos com {parametro} ----------

const MARCADOR = /\{(?:(n)(?:\s*([+-])\s*(@?[A-Za-z_][A-Za-z0-9_]*|\d+))?|(@?[A-Za-z_][A-Za-z0-9_]*))(?::(\d{1,2}))?\}/g;

/** Os nomes citados como `{nome}` / `{nome:2}` / `{n+inicio}` no texto (sem repetir). */
export function marcadoresDoTexto(texto: string): string[] {
  const nomes = new Set<string>();
  for (const m of texto.matchAll(MARCADOR)) {
    if (m[1]) {
      nomes.add(m[1]);
      if (m[3] && !/^\d+$/.test(m[3])) nomes.add(m[3]);
    } else if (m[4]) {
      nomes.add(m[4]);
    }
  }
  return [...nomes];
}

/** Nomes de parâmetros/variáveis usados como deslocamento em `{n+nome}` ou `{n-nome}`. */
export function deslocamentosDeIndice(texto: string): string[] {
  const nomes = new Set<string>();
  for (const m of texto.matchAll(MARCADOR)) {
    if (m[1] && m[3] && !/^\d+$/.test(m[3])) nomes.add(m[3]);
  }
  return [...nomes];
}

/** Um valor como texto: número com `casas` fixas (ou até 6, sem zeros à direita), booleano como sim/não. */
export function valorComoTexto(v: ValorParametro, casas?: number): string {
  if (typeof v === 'number') return casas !== undefined ? v.toFixed(casas) : String(Number(v.toFixed(6)));
  if (typeof v === 'boolean') return v ? 'sim' : 'não';
  return v;
}

function formatarIndice(v: number, digitos?: number): string {
  const n = Math.trunc(v);
  if (digitos === undefined) return String(n);
  return n < 0 ? `-${String(-n).padStart(digitos, '0')}` : String(n).padStart(digitos, '0');
}

/** Troca `{nome}`, `{nome:casas}`, `{n}`, `{n:digitos}` e `{n+inicio:digitos}` pelo valor que `valorDe` der. */
export function interpolarTexto(
  texto: string,
  valorDe: (nome: string) => ValorParametro | undefined,
  opcoes?: { parametroN?: boolean }
): string {
  return texto.replace(MARCADOR, (inteiro, nNome: string | undefined, op: string | undefined, desloc: string | undefined, outro: string | undefined, casas: string | undefined) => {
    const numCasas = casas === undefined ? undefined : Number(casas);
    if (nNome) {
      const base = valorDe('n');
      if (op && desloc) {
        if (typeof base !== 'number' || !Number.isFinite(base)) return inteiro;
        const delta = /^\d+$/.test(desloc) ? Number(desloc) : valorDe(desloc);
        if (typeof delta !== 'number' || !Number.isFinite(delta)) return inteiro;
        const res = op === '+' ? base + delta : base - delta;
        return formatarIndice(res, numCasas);
      }
      if (base === undefined) return inteiro;
      if (!opcoes?.parametroN && typeof base === 'number' && Number.isFinite(base)) {
        return formatarIndice(base, numCasas);
      }
      return valorComoTexto(base, numCasas);
    }
    const v = outro ? valorDe(outro) : undefined;
    return v === undefined ? inteiro : valorComoTexto(v, numCasas);
  });
}
