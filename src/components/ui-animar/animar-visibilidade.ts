/** Observa a visibilidade do elemento. Sem IntersectionObserver (SSR/ambientes antigos) avisa "entrou" na hora. */
export function observarVisibilidade(el: Element, aoMudar: (visivel: boolean) => void): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    aoMudar(true);
    return () => {};
  }
  const io = new IntersectionObserver((entradas) => {
    const ultima = entradas[entradas.length - 1];
    if (ultima) aoMudar(ultima.isIntersecting);
  }, { threshold: 0.1 });
  io.observe(el);
  return () => io.disconnect();
}
