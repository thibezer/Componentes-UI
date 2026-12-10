/**
 * Campo de senha: ícone padrão (olho) e troca dos emojis que o consumidor costuma colocar no slot.
 * Lógica de DOM isolada do Custom Element (Regra #4 do AGENTS.md).
 */

const NS_SVG = 'http://www.w3.org/2000/svg';
const EMOJI_OCULTA = '👁️';
const EMOJI_VISIVEL = '🙈';

/** `true` quando o tipo efetivo do campo é senha. */
export function ehTipoSenha(tipo: string): boolean {
  return tipo === 'password';
}

function criarSvg(visivel: boolean): SVGElement {
  const svg = document.createElementNS(NS_SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const olho = document.createElementNS(NS_SVG, 'path');
  olho.setAttribute('d', 'M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z');
  const pupila = document.createElementNS(NS_SVG, 'circle');
  pupila.setAttribute('cx', '12');
  pupila.setAttribute('cy', '12');
  pupila.setAttribute('r', '3');
  svg.append(olho, pupila);

  if (visivel) {
    const risco = document.createElementNS(NS_SVG, 'line');
    risco.setAttribute('x1', '3');
    risco.setAttribute('y1', '3');
    risco.setAttribute('x2', '21');
    risco.setAttribute('y2', '21');
    svg.append(risco);
  }
  return svg;
}

/**
 * Preenche o conteúdo reserva do slot `icone-direita` com o olho (aberto = senha oculta, riscado = visível).
 * Só reconstrói quando o estado muda; fora de senha, esvazia e esconde. O conteúdo reserva só aparece
 * se o consumidor não fornecer o próprio ícone no slot.
 */
export function sincronizarIconePadraoSenha(container: HTMLElement, ehSenha: boolean, senhaVisivel: boolean): void {
  const chave = ehSenha ? (senhaVisivel ? 'visivel' : 'oculta') : '';
  if (container.dataset.estado === chave) return;
  container.dataset.estado = chave;
  if (!chave) {
    container.hidden = true;
    container.replaceChildren();
    return;
  }
  container.hidden = false;
  container.replaceChildren(criarSvg(senhaVisivel));
}

/** Troca 👁️ ↔ 🙈 nos elementos que o consumidor colocou no slot (compatibilidade com o uso antigo). */
export function trocarEmojiSenha(slot: HTMLSlotElement | null, senhaVisivel: boolean): void {
  if (!slot) return;
  slot.assignedElements().forEach((el) => {
    const texto = el.textContent?.trim();
    if (texto === EMOJI_OCULTA || texto === EMOJI_VISIVEL) {
      el.textContent = senhaVisivel ? EMOJI_VISIVEL : EMOJI_OCULTA;
    }
  });
}
