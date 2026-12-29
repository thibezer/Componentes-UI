/*
 * Posição dos HUDs do canvas (`#cm-draw-hud` e `#cm-vertex-edit-hud`). Os dois usam a mesma regra, em CSS:
 * centralizados na área visível do mapa (descontadas as margens de barras e painéis sobrepostos),
 * ancorados à base e sem passar dos limites (largura e altura máximas; o conteúdo quebra de linha e, no extremo, é cortado).
 *
 * As margens vêm de custom properties no conteiner do mapa: `--cad-hud-topo`, `--cad-hud-base`,
 * `--cad-hud-esquerda` e `--cad-hud-direita`. Quem prefere CSS define-as no host (`ui-canvas-cad { --cad-hud-base: 56px }`);
 * `definirMargensHud` as grava inline no conteiner do mapa (e vence o CSS do host).
 */

export interface MargensHud {
  topo: number;
  base: number;
  esquerda: number;
  direita: number;
}

export const MARGEM_HUD_PADRAO: MargensHud = { topo: 0, base: 16, esquerda: 0, direita: 0 };

/** Folga mínima entre o HUD e as bordas da área visível (px). */
export const FOLGA_HUD = 16;
/** Parte da largura do mapa que o HUD pode ocupar, no máximo. */
export const FRACAO_LARGURA_HUD = 0.92;

export const PROPRIEDADES_HUD: Record<keyof MargensHud, string> = {
  topo: '--cad-hud-topo',
  base: '--cad-hud-base',
  esquerda: '--cad-hud-esquerda',
  direita: '--cad-hud-direita'
};

/** Posicionamento comum aos dois HUDs. Equivale a `posicaoHud`. */
export const CSS_POSICAO_HUD =
  'position:absolute;box-sizing:border-box;z-index:10000;' +
  'left:calc(var(--cad-hud-esquerda,0px) + (100% - var(--cad-hud-esquerda,0px) - var(--cad-hud-direita,0px)) / 2);' +
  'bottom:var(--cad-hud-base,16px);transform:translateX(-50%);width:max-content;' +
  'max-width:min(92%, calc(100% - var(--cad-hud-esquerda,0px) - var(--cad-hud-direita,0px) - 16px));' +
  'max-height:calc(100% - var(--cad-hud-topo,0px) - var(--cad-hud-base,16px) - 8px);overflow:hidden;' +
  'display:flex;flex-wrap:wrap;';

/** Mesma conta do CSS, em número: serve de referência para os testes e para quem posiciona algo junto do HUD. */
export function posicaoHud(largura: number, altura: number, margens: Partial<MargensHud> = {}): {
  centroX: number; base: number; larguraMax: number; alturaMax: number;
} {
  const m = { ...MARGEM_HUD_PADRAO, ...margens };
  const visivel = Math.max(0, largura - m.esquerda - m.direita);
  return {
    centroX: m.esquerda + visivel / 2,
    base: m.base,
    larguraMax: Math.max(0, Math.min(largura * FRACAO_LARGURA_HUD, visivel - FOLGA_HUD)),
    alturaMax: Math.max(0, altura - m.topo - m.base - 8)
  };
}

/** Grava (ou, para chaves ausentes/inválidas, remove) as margens no conteiner do mapa. */
export function aplicarMargensHud(conteiner: HTMLElement, margens: Partial<MargensHud>): void {
  for (const k of Object.keys(PROPRIEDADES_HUD) as Array<keyof MargensHud>) {
    const v = margens[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) conteiner.style.setProperty(PROPRIEDADES_HUD[k], `${v}px`);
    else conteiner.style.removeProperty(PROPRIEDADES_HUD[k]);
  }
}

/**
 * Como o controle (editor de vértices, desenho, offset) mostra a barra de ferramentas dele:
 * - `'padrao'` (ou omitido): a barra pronta do kit;
 * - `'nenhum'`: nenhuma barra (a lógica segue igual; a UI é de quem consome, via métodos públicos e `aoEstado`);
 * - função: recebe o controle e devolve o elemento da UI própria (`null`/nada = sem barra). Se o elemento ainda não
 *   está no DOM, o kit o põe no contêiner do mapa e o remove ao encerrar; se já está em outro lugar, é de quem o criou.
 */
export type OpcaoHud<C> = 'padrao' | 'nenhum' | ((controle: C) => HTMLElement | null | undefined | void);

/** Barra acoplada a um controle: `padrao` é a barra do kit (para as atualizações de texto/botões), `remover` desfaz o que o kit fez. */
export interface HudAcoplado {
  padrao: HTMLElement | null;
  remover(): void;
}

const SEM_HUD: HudAcoplado = { padrao: null, remover: () => undefined };

/**
 * Resolve a opção de HUD: monta a barra padrão (`criarPadrao`) ou aciona a função do consumidor. Nunca lança: se a
 * função do consumidor falhar, cai na barra padrão.
 */
export function acoplarHud<C>(
  opcao: OpcaoHud<C> | undefined,
  controle: C,
  conteiner: HTMLElement,
  criarPadrao: () => HTMLElement,
  /** Impede que a UI do consumidor inicie pan/seleção no mapa (o Leaflet decide como; sem `stopPropagation` de `click`, que quebraria delegação de eventos como a do React). */
  isolar?: (el: HTMLElement) => void
): HudAcoplado {
  if (opcao === 'nenhum') return SEM_HUD;
  if (typeof opcao === 'function') {
    let el: HTMLElement | null | undefined | void;
    let falhou = false;
    try {
      el = opcao(controle);
    } catch {
      falhou = true;
    }
    if (!falhou) {
      if (typeof HTMLElement === 'undefined' || !(el instanceof HTMLElement)) return SEM_HUD;
      if (el.parentNode) return SEM_HUD;
      chamarSeguro(isolar, el);
      conteiner.appendChild(el);
      return { padrao: null, remover: () => el.remove() };
    }
  }
  const padrao = criarPadrao();
  conteiner.appendChild(padrao);
  return { padrao, remover: () => padrao.remove() };
}

/** Chama um callback do consumidor sem deixar a exceção dele derrubar o controle. */
export function chamarSeguro<A extends unknown[]>(fn: ((...args: A) => unknown) | undefined, ...args: A): void {
  if (!fn) return;
  try {
    fn(...args);
  } catch {
    /* o callback é do consumidor; a edição segue */
  }
}

/*
 * Visual dos HUDs (barra de edição e painel do nó): superfície escura, borda fina, botões "fantasmas" (sem borda até o hover).
 * Cada cor vem de uma custom property `--cad-hud-*` no host, com padrão neutro; o app só mapeia as suas.
 */
export const HUD_COR = {
  superficie: 'var(--cad-hud-superficie,var(--ui-cad-superficie,var(--ui-cor-superficie,#141417)))',
  borda: 'var(--cad-hud-borda,var(--ui-cad-borda,var(--ui-cor-borda,rgba(255,255,255,.1))))',
  texto: 'var(--cad-hud-texto,var(--ui-cad-texto,var(--ui-cor-texto,#e1e1e6)))',
  suave: 'var(--cad-hud-suave,var(--ui-cor-texto-secundario,#888899))',
  destaque: 'var(--cad-hud-destaque,var(--ui-cad-destaque,var(--ui-cor-primaria,#00e08a)))',
  campo: 'var(--cad-hud-campo,var(--ui-cor-hover-menu,rgba(255,255,255,.06)))'
} as const;

export const CSS_BARRA_HUD =
  `gap:2px 6px;align-items:center;padding:3px 8px;border-radius:6px;background:${HUD_COR.superficie};color:${HUD_COR.texto};` +
  `font:12px var(--ui-fonte-base,sans-serif);border:1px solid ${HUD_COR.borda};box-shadow:0 4px 14px rgba(0,0,0,.45);pointer-events:auto`;

/** Botão fantasma de 24 px; `destaque` pinta o texto com a cor de destaque (ação principal). */
export function cssBotaoHud(destaque = false): string {
  return `display:inline-flex;align-items:center;height:24px;padding:0 8px;font:inherit;font-size:11.5px;border-radius:4px;border:0;background:transparent;` +
    `color:${destaque ? HUD_COR.destaque : HUD_COR.suave};${destaque ? 'font-weight:600;' : ''}cursor:pointer;white-space:nowrap`;
}

export const CSS_CAMPO_HUD =
  `height:22px;box-sizing:border-box;padding:0 6px;font:inherit;font-size:11px;border-radius:4px;border:1px solid ${HUD_COR.borda};` +
  `background:${HUD_COR.campo};color:${HUD_COR.texto};outline:none`;

/** Hover e foco dos botões fantasmas, sem CSS global: liga os eventos no próprio elemento. */
export function ligarHoverHud(b: HTMLElement): void {
  b.addEventListener('mouseenter', () => { if (!(b as HTMLButtonElement).disabled) b.style.background = 'var(--ui-cor-hover-menu,rgba(255,255,255,.08))'; });
  b.addEventListener('mouseleave', () => { if (b.getAttribute('aria-pressed') !== 'true') b.style.background = 'transparent'; });
}

/** Divisor vertical fino entre grupos de controles. */
export function separadorHud(): HTMLElement {
  const d = document.createElement('span');
  d.setAttribute('aria-hidden', 'true');
  d.style.cssText = `flex:none;align-self:center;width:1px;height:14px;margin:0 2px;background:${HUD_COR.borda}`;
  return d;
}

/** Agrupa botões numa pílula segmentada (borda única, cantos só nas pontas). */
export function segmentadoHud(...botoes: HTMLElement[]): HTMLElement {
  const g = document.createElement('span');
  g.style.cssText = `display:inline-flex;align-items:center;border:1px solid ${HUD_COR.borda};border-radius:5px;overflow:hidden;height:24px;box-sizing:border-box`;
  botoes.forEach((b, i) => {
    b.style.borderRadius = '0';
    b.style.height = '22px';
    if (i > 0) b.style.borderLeft = `1px solid ${HUD_COR.borda}`;
  });
  g.append(...botoes);
  return g;
}

/** Campo com a unidade dentro, à direita (ex.: m, °). */
export function campoComUnidadeHud(input: HTMLInputElement, unidade: string): HTMLElement {
  const w = document.createElement('span');
  w.style.cssText = 'position:relative;display:inline-flex;align-items:center';
  input.style.paddingRight = '16px';
  const u = document.createElement('span');
  u.textContent = unidade;
  u.style.cssText = `position:absolute;right:5px;font-size:10px;color:${HUD_COR.suave};pointer-events:none`;
  w.append(input, u);
  return w;
}
