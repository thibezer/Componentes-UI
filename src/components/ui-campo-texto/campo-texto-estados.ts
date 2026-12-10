import { renderizarRotulo } from '../../core/rotulo';

export interface ContextoLabelPlaceholder {
  labelElement: HTMLLabelElement;
  inputElement: HTMLInputElement;
  labelText: string | null;
  placeholderText: string;
  isFlutuante: boolean;
  estaFocado: boolean;
  obrigatorio?: boolean;
}

export function sincronizarLabelEPlaceholder(ctx: ContextoLabelPlaceholder): void {
  const { labelElement, inputElement, labelText, placeholderText, isFlutuante, estaFocado, obrigatorio } = ctx;
  const temValor = inputElement.value.trim() !== '';

  let temAutofill = false;
  try {
    temAutofill = inputElement.matches(':-webkit-autofill');
  } catch {
    temAutofill = false;
  }

  if (labelText) {
    renderizarRotulo(labelElement, labelText, Boolean(obrigatorio), 'ui-campo-texto__asterisco');
    labelElement.style.display = 'flex';

    if (isFlutuante) {
      if (estaFocado || temValor || temAutofill) {
        labelElement.classList.add('ui-campo-texto__label--ativa');
      } else {
        labelElement.classList.remove('ui-campo-texto__label--ativa');
      }
    } else {
      labelElement.classList.remove('ui-campo-texto__label--ativa');
    }
  } else {
    labelElement.style.display = 'none';
  }

  if (isFlutuante && !estaFocado && !temValor && !temAutofill) {
    inputElement.placeholder = '';
  } else {
    inputElement.placeholder = placeholderText;
  }
}

export function sincronizarIconeSenha(
  container: HTMLSpanElement,
  ehSenhaOuAlternar: boolean,
  senhaVisivel: boolean
): void {
  if (ehSenhaOuAlternar) {
    container.classList.add('ui-campo-texto__icone--clicavel');
    container.setAttribute('role', 'button');
    container.setAttribute('tabindex', '0');
    container.setAttribute('aria-label', senhaVisivel ? 'Ocultar senha' : 'Exibir senha');
  } else {
    container.classList.remove('ui-campo-texto__icone--clicavel');
    container.removeAttribute('role');
    container.removeAttribute('tabindex');
    container.removeAttribute('aria-label');
  }
}

// Movido para o núcleo (compartilhado com <ui-area-texto>); reexportado para manter a API pública.
export { sincronizarFeedbackErro } from '../../core/campo-feedback';
