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
  estender: ['Estender: clique perto da ponta a prolongar'],
  concordar: ['Concordar: clique no 1º lado', 'Concordar: clique no 2º lado'],
  chanfrar: ['Chanfrar: clique no 1º lado', 'Chanfrar: clique no 2º lado'],
  hachura: ['Hachura: clique no polígono ou círculo · Shift tira'],
  matriz: ['Matriz: ajuste a grade e clique no mapa para criar'],
  'matriz-polar': ['Matriz polar: clique no centro']
};

/** `passo` é a quantidade de pontos já marcados. */
export function textoDoPasso(modo: FerramentaGesto, passo: number, aviso = ''): string {
  const passos = PASSOS[modo];
  return `${aviso ? `${aviso} · ` : ''}${passos[Math.min(passo, passos.length - 1)]} · Esc encerra`;
}

export class BarraDicaGesto {
  private el: HTMLElement | null = null;
  private texto: HTMLElement | null = null;

  public montar(conteiner: HTMLElement): void {
    this.remover();
    const el = document.createElement('div');
    el.id = ID_HUD_GESTO;
    el.setAttribute('role', 'status');
    // não intercepta o ponteiro: o clique de quem está marcando pontos passa para o mapa
    el.style.cssText = `${CSS_POSICAO_HUD}${CSS_BARRA_HUD};pointer-events:none;margin-bottom:24px;` +
      // quebra em linhas e deixa livre a barra de ferramentas, à esquerda
      'display:flex;flex-wrap:wrap;justify-content:center;min-width:220px;max-width:calc(100% - 260px)';
    this.texto = document.createElement('span');
    el.appendChild(this.texto);
    conteiner.appendChild(el);
    this.el = el;
  }

  /** Sem barra montada (UI própria do app), não faz nada. */
  public mostrar(texto: string): void {
    if (this.texto) this.texto.textContent = texto;
  }

  /** Campo numérico (raio, distâncias); só ele recebe o ponteiro, e o clique nele não chega ao mapa. */
  public campo(rotulo: string, valor: number, aoMudar: (v: number) => boolean, minimo: number | null = 0): void {
    if (!this.el) return;
    const l = document.createElement('label');
    l.style.cssText = 'margin-left:8px;pointer-events:auto';
    l.textContent = `${rotulo} `;
    const i = document.createElement('input');
    i.type = 'number';
    if (minimo !== null) i.min = String(minimo);
    i.step = 'any';
    i.value = String(valor);
    i.style.width = '64px';
    let aceito = i.value;
    i.addEventListener('input', () => {
      if (i.value !== '' && aoMudar(Number(i.value))) aceito = i.value;
    });
    i.addEventListener('blur', () => { i.value = aceito; });
    // Enter e Esc devolvem o teclado ao canvas (o Esc seguinte encerra a ferramenta)
    i.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      i.blur();
    });
    l.appendChild(i);
    for (const tipo of ['click', 'dblclick', 'mousedown', 'pointerdown', 'contextmenu']) l.addEventListener(tipo, (e) => e.stopPropagation());
    this.el.appendChild(l);
  }

  public remover(): void {
    this.el?.remove();
    this.el = null;
    this.texto = null;
  }
}
