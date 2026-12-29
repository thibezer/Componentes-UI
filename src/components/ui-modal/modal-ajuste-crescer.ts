/**
 * `ajuste="crescer"`: o painel acompanha o conteúdo para cima, mas nunca encolhe enquanto aberto.
 * Responsabilidade única: guardar a maior altura vista.
 */
import type { EstrategiaAltura } from './modal-ajuste';

export function criarAlturaCrescente(painel: HTMLElement): EstrategiaAltura {
  let maior = 0;

  return {
    aoRedimensionar() {
      const altura = painel.offsetHeight;
      if (altura <= maior) return;
      maior = altura;
      // `min-height` vence `max-height` no CSS: o limite da janela precisa entrar no próprio valor
      painel.style.minHeight = `min(${altura}px, var(--_ui-modal-limite, 85vh))`;
    },
    parar() {
      maior = 0;
    },
  };
}
