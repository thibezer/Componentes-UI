const SELETORES_FOCAVEIS =
  'a[href], button, input, textarea, select, details, [tabindex]:not([tabindex="-1"]), ui-campo-texto, ui-input, ui-area-texto, ui-textarea, ui-botao, ui-botao-primario, ui-checkbox, ui-switch, ui-lista-flutuante, ui-radio, ui-select, ui-segmented';

export const SELETOR_DRAWERS_ABERTOS =
  'ui-drawer[aberto], ui-drawer[open], ui-sheet[aberto], ui-sheet[open], ui-painel-lateral[aberto], ui-painel-lateral[open], ui-gaveta[aberto], ui-gaveta[open]';

const SELETOR_OVERLAYS_ABERTOS =
  `ui-modal[aberto], ui-modal[open], ui-dialog[aberto], ui-dialog[open], ${SELETOR_DRAWERS_ABERTOS}`;

/** Elemento realmente focado, atravessando Shadow DOMs. */
export function elementoAtivoProfundo(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let ativo = document.activeElement as HTMLElement | null;
  while (ativo?.shadowRoot?.activeElement) {
    ativo = ativo.shadowRoot.activeElement as HTMLElement;
  }
  return ativo;
}

/** Verifica se `alvo` é `ativo` ou algum ancestral de `ativo` (atravessando Shadow DOMs). */
export function contemFocoDrawer(alvo: Node, ativo: Node | null): boolean {
  let atual: Node | null = ativo;
  while (atual) {
    if (atual === alvo) return true;
    const raiz: Node = atual.getRootNode();
    atual = atual.parentNode ?? (raiz instanceof ShadowRoot ? raiz.host : null);
  }
  return false;
}

function ehElementoVisivelEFocavel(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') {
    return false;
  }
  try {
    const estilo = window.getComputedStyle(el);
    return estilo.display !== 'none' && estilo.visibility !== 'hidden';
  } catch {
    return true;
  }
}

/**
 * Localiza todos os elementos focáveis dentro do Shadow DOM e nos slots associados.
 */
export function obterElementosFocaveis(shadowRoot: ShadowRoot, _hostElement?: HTMLElement): HTMLElement[] {
  const encontrados = new Set<HTMLElement>();

  Array.from(shadowRoot.querySelectorAll<HTMLElement>(SELETORES_FOCAVEIS)).forEach((el) => {
    if (ehElementoVisivelEFocavel(el)) {
      encontrados.add(el);
    }
  });

  const slotElements = shadowRoot.querySelectorAll('slot');
  slotElements.forEach((slot) => {
    const assigned = slot.assignedElements({ flatten: true });
    assigned.forEach((node) => {
      if (node instanceof HTMLElement) {
        if (node.matches(SELETORES_FOCAVEIS) && ehElementoVisivelEFocavel(node)) {
          encontrados.add(node);
        }
        Array.from(node.querySelectorAll<HTMLElement>(SELETORES_FOCAVEIS)).forEach((filho) => {
          if (ehElementoVisivelEFocavel(filho)) {
            encontrados.add(filho);
          }
        });
      }
    });
  });

  return Array.from(encontrados);
}

/**
 * Foca o elemento `[autofocus]`, ou o primeiro controle do conteúdo projetado,
 * ou o próprio painel para que leitores de tela anunciem o diálogo.
 */
export function focarConteudoInicialDrawer(shadowRoot: ShadowRoot, painelElement: HTMLElement): void {
  const focaveis = obterElementosFocaveis(shadowRoot);
  const auto = focaveis.find((el) => el.hasAttribute('autofocus'));
  if (auto) {
    auto.focus();
    return;
  }

  // Prefere focar controles do conteúdo projetado antes do botão fechar
  const primeiroConteudo = focaveis.find((el) => !shadowRoot.contains(el));
  if (primeiroConteudo) {
    primeiroConteudo.focus();
    return;
  }

  painelElement.focus();
}

/**
 * Verifica se a instância é o overlay (drawer/sheet/painel-lateral/gaveta) no topo da pilha de abertos.
 */
export function isTopMostDrawer(elemento: HTMLElement): boolean {
  if (typeof document === 'undefined') return true;
  const overlaysAbertos = Array.from(document.querySelectorAll(SELETOR_OVERLAYS_ABERTOS));
  if (overlaysAbertos.length === 0) return false;
  return overlaysAbertos[overlaysAbertos.length - 1] === elemento;
}

/**
 * Aplica a armadilha de foco (Focus Trap) para navegação estrita com a tecla Tab.
 */
export function gerenciarTabTrap(
  e: KeyboardEvent,
  focables: HTMLElement[],
  hostElement: HTMLElement,
  shadowRoot: ShadowRoot
): void {
  if (focables.length === 0) {
    e.preventDefault();
    return;
  }

  const firstFocable = focables[0];
  const lastFocable = focables[focables.length - 1];
  const ativo = elementoAtivoProfundo();
  const dentroDoDrawer = contemFocoDrawer(hostElement, ativo) || contemFocoDrawer(shadowRoot, ativo);

  if (e.shiftKey) {
    if (ativo === firstFocable || !dentroDoDrawer) {
      e.preventDefault();
      lastFocable.focus();
    }
  } else {
    if (ativo === lastFocable || !dentroDoDrawer) {
      e.preventDefault();
      firstFocable.focus();
    }
  }
}

/**
 * Controla o bloqueio de rolagem do body quando drawers ou modais estão visíveis.
 */
export function atualizarScrollLockDrawer(): void {
  if (typeof document === 'undefined') return;
  const abertos = document.querySelectorAll(SELETOR_OVERLAYS_ABERTOS);
  if (abertos.length > 0) {
    document.body.style.overflow = 'hidden';
  } else {
    document.body.style.overflow = '';
  }
}
