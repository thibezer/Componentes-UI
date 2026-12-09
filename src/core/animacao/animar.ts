import { obterPreset } from './presets';
import { movimentoReduzido, resolverDistancia, resolverDuracao, resolverEasing } from './movimento';
import type { Animacao, DefinicaoPreset, OpcoesAnimacao } from './tipos';

/**
 * `animar(el, preset, opts)`: executa um preset (ou keyframes próprios) via Web Animations API.
 * Nunca lança: elemento nulo, preset desconhecido ou ausência de `Element.animate` (SSR/testes) resolvem `terminada` com `false`.
 */

const emCurso = new WeakMap<Element, globalThis.Animation>();

const INATIVA: Animacao = {
  terminada: Promise.resolve(false),
  cancelar: () => {},
  finalizar: () => {},
};

function medir(el: Element): { altura: number; largura: number } {
  const r = el.getBoundingClientRect?.();
  const altura = r && Number.isFinite(r.height) && r.height > 0 ? r.height : (el as HTMLElement).scrollHeight || 0;
  const largura = r && Number.isFinite(r.width) ? r.width : 0;
  return { altura, largura };
}

export function animar(el: Element | null | undefined, preset: string | DefinicaoPreset | Keyframe[], opcoes: OpcoesAnimacao = {}): Animacao {
  try {
    if (!el || typeof (el as HTMLElement).animate !== 'function') return INATIVA;
    const def: DefinicaoPreset | undefined = typeof preset === 'string'
      ? obterPreset(preset)
      : Array.isArray(preset) ? { quadros: () => preset } : preset;
    if (!def || typeof def.quadros !== 'function') return INATIVA;

    const opts = opcoes ?? {};
    const tamanho = def.medeTamanho ? medir(el) : { altura: 0, largura: 0 };
    const quadros = def.quadros({ distancia: resolverDistancia(el, opts.distancia), ...tamanho });
    if (!Array.isArray(quadros) || quadros.length === 0) return INATIVA;

    const reduzido = !opts.ignorarMovimentoReduzido && movimentoReduzido(el);
    const duracao = reduzido ? 0 : resolverDuracao(el, opts.duracao, def.duracao ?? 'normal');
    const atraso = reduzido ? 0 : Math.max(0, Number.isFinite(opts.atraso) ? (opts.atraso as number) : 0);
    const manter = opts.manter ?? def.manter ?? false;
    const iteracoes = Number.isFinite(opts.iteracoes) && (opts.iteracoes as number) > 0 ? (opts.iteracoes as number) : 1;

    if (opts.substituir !== false) emCurso.get(el)?.cancel();

    const anim = (el as HTMLElement).animate(quadros, {
      duration: duracao,
      delay: atraso,
      easing: resolverEasing(el, opts.easing, def.easing ?? 'padrao'),
      iterations: iteracoes,
      fill: manter ? 'both' : 'backwards',
    });
    emCurso.set(el, anim);

    const terminada = anim.finished.then(
      () => { if (emCurso.get(el) === anim) emCurso.delete(el); return true; },
      () => false,
    );
    return {
      terminada,
      cancelar: () => { try { anim.cancel(); } catch { /* já finalizada */ } },
      finalizar: () => { try { anim.finish(); } catch { /* sem efeito */ } },
    };
  } catch {
    return INATIVA;
  }
}

/** Cancela a animação em curso de um elemento (volta ao estado normal). */
export function cancelarAnimacao(el: Element | null | undefined): void {
  if (!el) return;
  try { emCurso.get(el)?.cancel(); } catch { /* ignora */ }
  emCurso.delete(el);
}
