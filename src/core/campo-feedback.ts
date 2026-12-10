/**
 * Erro e texto de ajuda dos campos de texto (`<ui-campo-texto>`, `<ui-area-texto>`).
 * Responsabilidade única: refletir o estado de erro no invólucro, no controle nativo e no rodapé,
 * sempre com texto puro (nunca HTML) e com o emoji de aviso marcado como decorativo.
 */

/**
 * Reflete erro e texto de ajuda no campo. `prefixo` é o bloco BEM do componente (padrão `ui-campo-texto`),
 * permitindo que `<ui-area-texto>` reutilize a mesma regra com suas próprias classes.
 */
export function sincronizarFeedbackErro(
  wrapper: HTMLElement,
  input: HTMLInputElement | HTMLTextAreaElement,
  helper: HTMLElement,
  temErro: boolean,
  mensagemErro: string | null,
  helperText: string | null,
  prefixo: string = 'ui-campo-texto'
): void {
  if (temErro) {
    wrapper.classList.add(`${prefixo}__wrapper--erro`);
    input.setAttribute('aria-invalid', 'true');
  } else {
    wrapper.classList.remove(`${prefixo}__wrapper--erro`);
    input.removeAttribute('aria-invalid');
  }

  if (temErro && mensagemErro) {
    // O emoji é decorativo: leitores de tela leem só a mensagem (o anúncio vem da região viva do campo)
    if (helper.dataset.erro !== mensagemErro) {
      const aviso = document.createElement('span');
      aviso.setAttribute('aria-hidden', 'true');
      aviso.textContent = '⚠️';
      helper.replaceChildren(aviso, document.createTextNode(` ${mensagemErro}`));
      helper.dataset.erro = mensagemErro;
    }
    helper.className = `${prefixo}__helper ${prefixo}__helper--erro`;
    helper.style.display = 'block';
  } else if (helperText) {
    delete helper.dataset.erro;
    if (helper.textContent !== helperText) helper.textContent = helperText;
    helper.className = `${prefixo}__helper`;
    helper.style.display = 'block';
  } else {
    helper.style.display = 'none';
  }
}
