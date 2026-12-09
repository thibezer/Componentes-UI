/**
 * Tema de medidas: um único ponto para o app controlar a "régua" de todos os controles.
 * Responsabilidade única: validar densidade/altura/raio (hostis por definição) e escrevê-los como
 * `data-densidade` + variáveis CSS (`--ui-campo-altura`, `--ui-raio-borda`) em `<html>` ou em um contêiner.
 *
 * Os presets de densidade (alturas sm/md/lg, escala de espaço) vivem em `tokens/spacing.css`, então o mesmo
 * efeito funciona sem JS: `<html data-densidade="compacta">`.
 *
 * Precedência (do mais forte ao mais fraco): `altura` do próprio controle > `altura` deste tema >
 * preset de `densidade` > token global.
 */

import { normalizarAltura } from './altura-controle';
import { isBrowser } from './ssr-safe';

export const DENSIDADES = ['compacta', 'padrao', 'confortavel'] as const;
export type Densidade = (typeof DENSIDADES)[number];

/** Nome do `CustomEvent` emitido no alvo a cada `definirTemaMedidas` (bubbles, detail = estado). */
export const EVENTO_TEMA_MEDIDAS = 'ui-tema-medidas';

export interface TemaMedidas {
  /** Preset de densidade: `compacta`, `padrao` ou `confortavel` (aceita `sm|md|lg`). */
  densidade?: string | null;
  /** Altura única dos controles (número em px, ou `px|rem|em`). */
  altura?: string | number | null;
  /** Raio de borda base (número em px, ou `px|rem`); 0 = interface reta. */
  raio?: string | number | null;
}

export interface TemaMedidasAplicado {
  densidade: Densidade | null;
  altura: string | null;
  raio: string | null;
}

const SINONIMOS: Readonly<Record<string, Densidade>> = {
  compacta: 'compacta', compacto: 'compacta', sm: 'compacta',
  padrao: 'padrao', 'padrão': 'padrao', normal: 'padrao', md: 'padrao',
  confortavel: 'confortavel', 'confortável': 'confortavel', relaxada: 'confortavel', relaxado: 'confortavel',
  conforto: 'confortavel', lg: 'confortavel'
};

const RAIO_MAX_PX = 48;
const RAIO_MAX_REM = 3;
const VAR_ALTURA = '--ui-campo-altura';
const VAR_RAIO = '--ui-raio-borda';

/** Variáveis inline escritas por nós, por elemento: só essas são removidas ao limpar. */
const ESCRITAS = new WeakMap<Element, Set<string>>();

export function normalizarDensidade(valor: string | null | undefined): Densidade | null {
  const chave = (valor ?? '').toString().trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(SINONIMOS, chave) ? SINONIMOS[chave] : null;
}

/** Raio: `0..48px` (ou até 3rem); lixo, negativo, `calc(` e `;` devolvem `null`. */
export function normalizarRaio(valor: string | number | null | undefined): string | null {
  if (valor === null || valor === undefined) return null;
  const m = /^(\d+(?:\.\d+)?|\.\d+)(px|rem)?$/.exec(String(valor).trim().toLowerCase());
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return null;
  const unidade = m[2] ?? 'px';
  return unidade === 'px' ? `${Math.min(RAIO_MAX_PX, n)}px` : `${Math.min(RAIO_MAX_REM, n)}rem`;
}

function alvoPadrao(): HTMLElement | null {
  return isBrowser ? document.documentElement : null;
}

function escrever(el: HTMLElement, nome: string, valor: string | null): void {
  let set = ESCRITAS.get(el);
  if (valor) {
    el.style.setProperty(nome, valor);
    if (!set) ESCRITAS.set(el, (set = new Set()));
    set.add(nome);
  } else if (set?.has(nome)) {
    el.style.removeProperty(nome);
    set.delete(nome);
  }
}

/** Estado atual (lido do alvo): densidade pelo atributo, altura/raio pelas variáveis inline. */
export function lerTemaMedidas(alvo?: HTMLElement | null): TemaMedidasAplicado {
  const el = alvo ?? alvoPadrao();
  if (!el) return { densidade: null, altura: null, raio: null };
  return {
    densidade: normalizarDensidade(el.getAttribute('data-densidade')),
    altura: el.style.getPropertyValue(VAR_ALTURA) || null,
    raio: el.style.getPropertyValue(VAR_RAIO) || null
  };
}

/**
 * Aplica o tema de medidas no alvo (padrão `<html>`; passe um contêiner para escopo local).
 * Chaves ausentes ficam como estão; `null` ou valor inválido remove o que este módulo havia escrito.
 * Nunca lança (Regra #0); fora do navegador (SSR) não faz nada.
 */
export function definirTemaMedidas(tema: TemaMedidas, alvo?: HTMLElement | null): TemaMedidasAplicado {
  const el = alvo ?? alvoPadrao();
  if (!el || !tema || typeof tema !== 'object') return lerTemaMedidas(el);
  try {
    if ('densidade' in tema) {
      const d = normalizarDensidade(tema.densidade as string);
      if (d) el.setAttribute('data-densidade', d);
      else el.removeAttribute('data-densidade');
    }
    if ('altura' in tema) escrever(el, VAR_ALTURA, normalizarAltura(tema.altura));
    if ('raio' in tema) escrever(el, VAR_RAIO, normalizarRaio(tema.raio));
    const estado = lerTemaMedidas(el);
    el.dispatchEvent(new CustomEvent(EVENTO_TEMA_MEDIDAS, { bubbles: true, detail: estado }));
    return estado;
  } catch {
    return lerTemaMedidas(el);
  }
}

/** Remove densidade e as variáveis que este módulo escreveu no alvo. */
export function limparTemaMedidas(alvo?: HTMLElement | null): void {
  definirTemaMedidas({ densidade: null, altura: null, raio: null }, alvo);
}
