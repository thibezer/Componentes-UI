/**
 * Arrasto do <ui-modal nao-modal> pelo cabeçalho.
 * Responsabilidade única: mover o painel (position fixed) e mantê-lo dentro da janela.
 */

const CLASSE_MOVIDO = 'ui-modal__dialog--movido';

/** Volta o painel à posição do CSS (usado ao fechar). */
export function resetarPosicao(dialogo: HTMLElement): void {
  dialogo.classList.remove(CLASSE_MOVIDO);
  ['left', 'top', 'right', 'bottom'].forEach((p) => dialogo.style.removeProperty(p));
}

/** `!important` inline: vence também o `::part(painel)` da aplicação, que ganha de estilo inline comum. */
function posicionar(dialogo: HTMLElement, x: number, y: number): void {
  dialogo.style.setProperty('left', `${x}px`, 'important');
  dialogo.style.setProperty('top', `${y}px`, 'important');
  dialogo.style.setProperty('right', 'auto', 'important');
  dialogo.style.setProperty('bottom', 'auto', 'important');
}

/** Mantém ao menos o cabeçalho visível dentro da janela. */
function limitar(valor: number, min: number, max: number): number {
  if (!Number.isFinite(valor)) return min;
  return Math.min(Math.max(valor, min), Math.max(min, max));
}

/**
 * Inicia o arrasto a partir de um `pointerdown` no cabeçalho. Ignora botões e controles
 * (o "✕"). Retorna uma função que cancela o arrasto em andamento (ou null se não iniciou).
 */
export function iniciarArrasto(e: PointerEvent, dialogo: HTMLElement, aoTerminar: () => void): (() => void) | null {
  if (e.button !== 0) return null;
  const alvo = e.target as HTMLElement | null;
  if (alvo?.closest?.('button, a, input, select, textarea')) return null;

  const rect = dialogo.getBoundingClientRect();
  const dx = e.clientX - rect.left;
  const dy = e.clientY - rect.top;
  const largura = rect.width;

  dialogo.classList.add(CLASSE_MOVIDO);
  posicionar(dialogo, rect.left, rect.top);
  e.preventDefault();

  const mover = (ev: PointerEvent) => {
    const x = limitar(ev.clientX - dx, 48 - largura, window.innerWidth - 48);
    const y = limitar(ev.clientY - dy, 0, window.innerHeight - 32);
    posicionar(dialogo, x, y);
  };
  const cancelar = () => {
    window.removeEventListener('pointermove', mover);
    window.removeEventListener('pointerup', terminar);
    window.removeEventListener('pointercancel', terminar);
  };
  const terminar = () => {
    cancelar();
    aoTerminar();
  };
  window.addEventListener('pointermove', mover);
  window.addEventListener('pointerup', terminar);
  window.addEventListener('pointercancel', terminar);
  return cancelar;
}
