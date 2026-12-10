import { describe, it, expect, afterEach } from 'vitest';
import './ui-modal';

describe('UIModal nao-modal', () => {
  let modal: any;
  afterEach(() => { modal?.remove(); document.body.style.overflow = ''; });

  function criar(): any {
    modal = document.createElement('ui-modal');
    modal.setAttribute('nao-modal', '');
    modal.innerHTML = '<button id="b">x</button>';
    document.body.appendChild(modal);
    return modal;
  }

  it('não aplica inert nem bloqueia a rolagem da página', () => {
    const main = document.createElement('main');
    document.body.appendChild(main);
    criar().abrir();
    expect(main.hasAttribute('inert')).toBe(false);
    expect(document.body.style.overflow).toBe('');
    expect(modal.shadowRoot.querySelector('.ui-modal__dialog').getAttribute('aria-modal')).toBe('false');
    main.remove();
  });

  it('Esc só fecha com o foco dentro da janela', () => {
    criar().abrir();
    const fora = document.createElement('button');
    document.body.appendChild(fora);
    fora.focus();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(modal.aberto).toBe(true);

    (modal.querySelector('#b') as HTMLElement).focus();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(modal.aberto).toBe(false);
    fora.remove();
  });

  it('arrastar pelo cabeçalho move o painel e fechar devolve a posição', () => {
    criar().abrir();
    const dialogo = modal.shadowRoot.querySelector('.ui-modal__dialog') as HTMLElement;
    const cab = modal.shadowRoot.querySelector('.ui-modal__header') as HTMLElement;
    cab.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 100, clientY: 100, bubbles: true, cancelable: true }));
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 150, clientY: 130 }));
    expect(dialogo.classList.contains('ui-modal__dialog--movido')).toBe(true);
    window.dispatchEvent(new PointerEvent('pointerup'));
    modal.fechar();
    expect(dialogo.classList.contains('ui-modal__dialog--movido')).toBe(false);
    expect(dialogo.style.getPropertyValue('left')).toBe('');
  });
});
