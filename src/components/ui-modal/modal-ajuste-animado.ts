/**
 * `ajuste="animado"`: desliza a altura do painel quando o conteúdo muda.
 * Responsabilidade única: animar da altura anterior para a nova.
 */
import type { EstrategiaAltura, PausaObservacao } from './tipos';

const DURACAO_MS = 220;
const CURVA = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
const ATRIBUTO_ANIMANDO = 'data-animando';

function prefereSemMovimento(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function criarAlturaAnimada(painel: HTMLElement, pausa: PausaObservacao): EstrategiaAltura {
  let anterior = 0;
  let animacao: Animation | null = null;

  const encerrar = () => {
    animacao = null;
    painel.removeAttribute(ATRIBUTO_ANIMANDO);
  };

  return {
    aoRedimensionar() {
      if (animacao) return;
      const de = anterior;
      const para = painel.offsetHeight;
      anterior = para;
      if (!de || !para || de === para || prefereSemMovimento() || typeof painel.animate !== 'function') return;

      // Sem pausar, a própria animação realimentaria o ResizeObserver a cada quadro
      pausa.pausar();
      painel.setAttribute(ATRIBUTO_ANIMANDO, '');
      animacao = painel.animate([{ height: `${de}px` }, { height: `${para}px` }], { duration: DURACAO_MS, easing: CURVA });
      animacao.onfinish = () => {
        encerrar();
        // A nova observação entrega a medida atual: conteúdo que mudou durante a animação é alcançado
        pausa.retomar();
      };
    },
    parar() {
      if (animacao) {
        // O aviso de fim pode já estar na fila: sem isto ele religaria o observador depois de parado
        animacao.onfinish = null;
        animacao.cancel();
      }
      encerrar();
    },
  };
}
