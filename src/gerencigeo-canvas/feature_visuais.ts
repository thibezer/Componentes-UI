/*
 * Visuais opcionais do canvas (alças, rótulo do offset, cursores remotos, caixa de seleção...). A lógica é sempre do kit;
 * o desenho pode ser do app. Cada visual aceita:
 * - `'padrao'` (ou omitido): o desenho do kit;
 * - `'nenhum'`: o kit não desenha nada (o app desenha o seu, lendo o estado/eventos e chamando os métodos públicos);
 * - função: recebe os dados do item e devolve o elemento do app. Devolver `null`/nada = usar o desenho padrão daquele item;
 *   função que lança também cai no padrão (entrada do consumidor é hostil).
 */

export type OpcaoVisual<I> = 'padrao' | 'nenhum' | ((info: I) => HTMLElement | string | null | undefined | void);

export type VisualResolvido = 'padrao' | 'nenhum' | HTMLElement;

/**
 * Resolve a opção para um item. Texto devolvido pela função vira nó de texto (nunca HTML); só `HTMLElement` entra como está.
 */
export function resolverVisual<I>(opcao: OpcaoVisual<I> | undefined, info: I): VisualResolvido {
  if (opcao === 'nenhum') return 'nenhum';
  if (typeof opcao !== 'function') return 'padrao';
  let r: HTMLElement | string | null | undefined | void;
  try {
    r = opcao(info);
  } catch {
    return 'padrao';
  }
  if (typeof HTMLElement !== 'undefined' && r instanceof HTMLElement) return r;
  if (typeof r === 'string' && r !== '' && typeof document !== 'undefined') {
    const s = document.createElement('span');
    s.textContent = r;
    return s;
  }
  return 'padrao';
}
