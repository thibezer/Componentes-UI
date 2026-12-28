/* Instrução na tela dos gestos de mouse (mover, girar, escalar, espelhar, aparar, estender): textos e barra. */

import { CSS_BARRA_HUD, CSS_POSICAO_HUD } from '../../gerencigeo-canvas/feature_hud';
import type { FerramentaGesto } from './cad-mover-gesto';

export const ID_HUD_GESTO = 'cm-gesto-hud';

/** Instrução de cada passo, na ordem dos cliques. */
const PASSOS: Record<FerramentaGesto, readonly string[]> = {
  mover: ['Mover: clique no ponto de referência', 'Mover: clique no destino · Shift trava em 45°'],
  girar: ['Girar: clique no centro do giro', 'Girar: clique num ponto de referência', 'Girar: clique no ângulo desejado · Shift: passos de 45°'],
  escalar: ['Escalar: clique no centro', 'Escalar: clique num ponto de referência', 'Escalar: clique no tamanho desejado'],
  espelhar: ['Espelhar: clique no 1º ponto do eixo', 'Espelhar: clique no 2º ponto · Ctrl mantém o original'],
  aparar: ['Aparar: clique no trecho a apagar'],
  estender: ['Estender: clique perto da ponta a prolongar']
};

/** `passo` é a quantidade de pontos já marcados. */
export function textoDoPasso(modo: FerramentaGesto, passo: number, aviso = ''): string {
  const passos = PASSOS[modo];
  return `${aviso ? `${aviso} · ` : ''}${passos[Math.min(passo, passos.length - 1)]} · Esc encerra`;
}

export class BarraDicaGesto {
  private el: HTMLElement | null = null;

  public montar(conteiner: HTMLElement): void {
    this.remover();
    const el = document.createElement('div');
    el.id = ID_HUD_GESTO;
    el.setAttribute('role', 'status');
    // não intercepta o ponteiro: o clique de quem está marcando pontos passa para o mapa
    el.style.cssText = `${CSS_POSICAO_HUD}${CSS_BARRA_HUD};pointer-events:none;margin-bottom:24px`;
    conteiner.appendChild(el);
    this.el = el;
  }

  /** Sem barra montada (UI própria do app), não faz nada. */
  public mostrar(texto: string): void {
    if (this.el) this.el.textContent = texto;
  }

  public remover(): void {
    this.el?.remove();
    this.el = null;
  }
}
