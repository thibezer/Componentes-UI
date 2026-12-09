import type { OpcoesAnimacao } from '../../core/animacao';

/** Lê os atributos de `<ui-animar>` e devolve preset + opções para `animar()`. Puro: aceita qualquer coisa sem lançar. */

export type GatilhoAnimar = 'carga' | 'visivel' | 'manual';

export interface ConfigAnimar {
  preset: string;
  opcoes: OpcoesAnimacao;
  intervalo: number | undefined;
  gatilho: GatilhoAnimar;
  escalonar: boolean;
  sempre: boolean;
}

/** `"300"` → 300 (ms); `"lenta"`/`"0.3s"` passam como texto; vazio → undefined. */
function numeroOuTexto(v: string | null): number | string | undefined {
  const t = v?.trim();
  if (!t) return undefined;
  return /^-?\d*\.?\d+$/.test(t) ? parseFloat(t) : t;
}

function numero(v: string | null): number | undefined {
  const n = numeroOuTexto(v);
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
}

export function lerConfigAnimar(el: Pick<Element, 'getAttribute' | 'hasAttribute'>): ConfigAnimar {
  const gat = el.getAttribute('gatilho')?.trim();
  const gatilho: GatilhoAnimar = gat === 'visivel' || gat === 'manual' ? gat : 'carga';
  return {
    preset: el.getAttribute('preset')?.trim() || 'fade',
    gatilho,
    escalonar: el.hasAttribute('escalonar'),
    sempre: el.hasAttribute('sempre'),
    intervalo: numero(el.getAttribute('intervalo')),
    opcoes: {
      duracao: numeroOuTexto(el.getAttribute('duracao')),
      easing: el.getAttribute('easing')?.trim() || undefined,
      atraso: numero(el.getAttribute('atraso')),
      distancia: numeroOuTexto(el.getAttribute('distancia')),
      iteracoes: numero(el.getAttribute('iteracoes')),
      manter: el.hasAttribute('manter') ? true : undefined,
    },
  };
}
