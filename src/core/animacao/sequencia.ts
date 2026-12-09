import { animar } from './animar';
import { INTERVALO_ESCALONADO_PADRAO, type Animacao, type DefinicaoPreset, type OpcoesAnimacao } from './tipos';

/** Atrasos (ms) escalonados: `i * intervalo`, com teto para listas grandes não demorarem demais. Puro. */
export function calcularAtrasos(n: number, intervalo: number = INTERVALO_ESCALONADO_PADRAO, teto = 600): number[] {
  const qtd = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  const passo = Number.isFinite(intervalo) ? Math.max(0, intervalo) : 0;
  const max = Number.isFinite(teto) ? Math.max(0, teto) : 600;
  return Array.from({ length: Math.min(qtd, 100_000) }, (_, i) => Math.min(i * passo, max));
}

function agrupar(animacoes: Animacao[]): Animacao {
  return {
    terminada: Promise.all(animacoes.map((a) => a.terminada)).then((r) => r.length > 0 && r.every(Boolean)),
    cancelar: () => animacoes.forEach((a) => a.cancelar()),
    finalizar: () => animacoes.forEach((a) => a.finalizar()),
  };
}

export interface OpcoesEscalonar extends OpcoesAnimacao {
  /** ms entre o início de cada elemento (padrão: token `--ui-mov-intervalo-escalonado` ≈ 40ms). */
  intervalo?: number;
  /** Atraso máximo acumulado em ms (padrão 600). */
  teto?: number;
}

/** Anima vários elementos em cascata (`stagger`). */
export function escalonar(elementos: ArrayLike<Element> | null | undefined, preset: string | DefinicaoPreset | Keyframe[], opcoes: OpcoesEscalonar = {}): Animacao {
  const lista = elementos ? Array.from(elementos) : [];
  const { intervalo, teto, ...resto } = opcoes ?? {};
  const atrasos = calcularAtrasos(lista.length, intervalo, teto);
  return agrupar(lista.map((el, i) => animar(el, preset, { ...resto, atraso: (resto.atraso ?? 0) + atrasos[i] })));
}

/** Roda os passos um depois do outro. Cancelar interrompe o passo atual e os seguintes. */
export function sequencia(passos: Array<() => Animacao>): Animacao {
  let cancelada = false;
  let atual: Animacao | null = null;
  const terminada = (async () => {
    for (const passo of Array.isArray(passos) ? passos : []) {
      if (cancelada) return false;
      try { atual = passo(); } catch { return false; }
      if (!(await atual.terminada)) return false;
    }
    return !cancelada;
  })();
  return {
    terminada,
    cancelar: () => { cancelada = true; atual?.cancelar(); },
    finalizar: () => { atual?.finalizar(); },
  };
}

/** Roda todas ao mesmo tempo. */
export function paralelo(animacoes: Animacao[]): Animacao {
  return agrupar(Array.isArray(animacoes) ? animacoes : []);
}
