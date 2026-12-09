/**
 * Atalhos do `<ui-editor-bloco>` (L4, puro): traduz a tecla no comando do editor. Não intercepta nada enquanto o foco está
 * num campo de texto (Ctrl+Z ali é do próprio campo), seguindo `alvo-digitavel`.
 */
export type ComandoTecladoEditor = 'desfazer' | 'refazer' | 'proximo' | 'anterior' | 'remover';

export interface ContextoTecladoEditor {
  /** O foco está num campo de texto/seleção. */
  emCampo: boolean;
  /** O foco está num item das listas (a estrutura). */
  naLista: boolean;
  somenteLeitura: boolean;
}

export function comandoDaTecla(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>, ctx: ContextoTecladoEditor): ComandoTecladoEditor | null {
  if (ctx.emCampo || e.altKey) return null;
  const mod = e.ctrlKey || e.metaKey;
  const k = typeof e.key === 'string' ? e.key.toLowerCase() : '';
  if (mod && k === 'z') return ctx.somenteLeitura ? null : e.shiftKey ? 'refazer' : 'desfazer';
  if (mod && k === 'y') return ctx.somenteLeitura ? null : 'refazer';
  if (mod || !ctx.naLista) return null;
  if (k === 'arrowdown') return 'proximo';
  if (k === 'arrowup') return 'anterior';
  if ((k === 'delete' || k === 'backspace') && !ctx.somenteLeitura) return 'remover';
  return null;
}
