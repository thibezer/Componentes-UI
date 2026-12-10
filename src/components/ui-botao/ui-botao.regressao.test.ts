import { describe, it, expect, afterEach } from 'vitest';
import './ui-botao';

describe('ui-botao: atributo disabled alternado', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('remover o atributo disabled reabilita o botão (o callback do atributo não prende _formDisabled)', () => {
    const b = document.createElement('ui-botao') as any;
    b.setAttribute('disabled', '');
    document.body.appendChild(b);
    expect(b.shadowRoot.querySelector('button').disabled).toBe(true);
    b.removeAttribute('disabled');
    expect(b.disabled).toBe(false);
    expect(b.shadowRoot.querySelector('button').disabled).toBe(false);
  });
});
