export interface ContextoAtributosTabela {
  host: HTMLElement;
  containerElement: HTMLDivElement | null;
  emptyElement: HTMLDivElement | null;
  loadingElement: HTMLDivElement | null;
  onTextoVazioAlterado: (texto: string) => void;
  onVirtualizarAlterado: (virtualizar: boolean) => void;
  /** O atributo `src` foi lido (sem buscar nada); `null` = sem atributo. */
  onSrcLido: (src: string | null) => void;
  /** O atributo `src` mudou com o elemento conectado: busca os dados. */
  onCarregarSrc: (src: string) => void;
  onCarregandoAlterado: (carregando: boolean) => void;
  onRenderBody: () => void;
  onRenderTotal: () => void;
}

export const TEXTO_VAZIO_PADRAO = 'Nenhum registro encontrado';

export function sincronizarAtributosTabela(ctx: ContextoAtributosTabela): void {
  const textoVazioAttr = ctx.host.getAttribute('texto-vazio') || ctx.host.getAttribute('empty-text');
  if (textoVazioAttr) ctx.onTextoVazioAlterado(textoVazioAttr);

  const virtAttr = ctx.host.getAttribute('virtualizar') ?? ctx.host.getAttribute('virtualize');
  if (virtAttr !== null) ctx.onVirtualizarAlterado(virtAttr !== 'false');

  // Só registra: buscar a cada sincronização refaria o fetch em qualquer atributo e em cada `carregando`
  ctx.onSrcLido(ctx.host.getAttribute('src'));

  const carregando = ctx.host.hasAttribute('carregando') || ctx.host.hasAttribute('loading');
  ctx.onCarregandoAlterado(carregando);
  if (ctx.loadingElement) {
    ctx.loadingElement.style.display = carregando ? 'flex' : 'none';
  }
}

export function tratarMudancaAtributoTabela(
  name: string,
  newVal: string | null,
  ctx: ContextoAtributosTabela
): void {
  sincronizarAtributosTabela(ctx);

  if (name === 'src') {
    if (newVal && ctx.host.isConnected) ctx.onCarregarSrc(newVal);
    return;
  }
  if (name === 'max-height' && ctx.containerElement) {
    ctx.containerElement.style.maxHeight = newVal || '';
    return;
  }
  if (name === 'texto-vazio' || name === 'empty-text') {
    const texto = newVal || TEXTO_VAZIO_PADRAO;
    ctx.onTextoVazioAlterado(texto);
    if (ctx.emptyElement) {
      const textSpan = ctx.emptyElement.querySelector('.ui-tabela__empty-text');
      if (textSpan) textSpan.textContent = texto;
    }
    ctx.onRenderBody();
    return;
  }
  if (name === 'virtualizar' || name === 'virtualize') {
    if (newVal === null) ctx.onVirtualizarAlterado(true);
    ctx.onRenderTotal();
    return;
  }
  if (name === 'carregando' || name === 'loading') {
    if (ctx.loadingElement) {
      ctx.loadingElement.style.display = (newVal !== null) ? 'flex' : 'none';
    }
    return;
  }
  // `altura-linha`/`row-height` já disparam `aplicarAlturaLinha() -> renderBody()` no host
  if (name === 'altura-linha' || name === 'row-height') return;
  // Rótulo, seleção e textos de estado não mudam as linhas: o host os aplica sem recriar o corpo
  if (name === 'aria-label' || name === 'texto-erro' || name === 'texto-carregando' || name === 'selecao' || name === 'sem-cabecalho') return;
  if (name === 'colunas' || name === 'dados' || name === 'rodape') return;
  if (name === 'texto-sem-resultados' || name === 'densidade' || name === 'density') {
    ctx.onRenderBody();
    return;
  }
  ctx.onRenderTotal();
}
