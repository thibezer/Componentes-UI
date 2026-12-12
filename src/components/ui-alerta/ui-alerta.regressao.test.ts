import { describe, it, expect, beforeEach } from 'vitest';
import './ui-alerta';
import { UIToast } from './ui-alerta';

function raiz(el: HTMLElement): HTMLElement {
  return el.shadowRoot!.querySelector('.ui-alerta') as HTMLElement;
}

describe('ui-alerta — regressão e robustez', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('tipo malicioso/desconhecido cai em info sem injetar classes', () => {
    const a = document.createElement('ui-alerta');
    a.setAttribute('tipo', 'erro foo"><b');
    document.body.appendChild(a);
    expect(raiz(a).className).toBe('ui-alerta ui-alerta--info');
    expect(raiz(a).querySelector('b')).toBeNull();
  });

  it('aceita aliases em inglês', () => {
    const a = document.createElement('ui-alerta');
    a.setAttribute('variant', 'error');
    document.body.appendChild(a);
    expect(raiz(a).classList.contains('ui-alerta--erro')).toBe(true);
  });

  it('role: alert para erro/alerta e status para info/sucesso', () => {
    const a = document.createElement('ui-alerta');
    a.setAttribute('tipo', 'erro');
    document.body.appendChild(a);
    expect(raiz(a).getAttribute('role')).toBe('alert');
    a.setAttribute('tipo', 'sucesso');
    expect(raiz(a).getAttribute('role')).toBe('status');
  });

  it('mudar atributo do toast preserva a classe ui-toast__banner', () => {
    const t = UIToast.notificar({ tipo: 'info', mensagem: 'x', duracao: 0 });
    t.setAttribute('tipo', 'erro');
    expect(raiz(t).classList.contains('ui-toast__banner')).toBe(true);
    expect(raiz(t).classList.contains('ui-alerta--erro')).toBe(true);
    t.fechar();
  });

  it('ícone é decorativo (aria-hidden)', () => {
    const a = document.createElement('ui-alerta');
    document.body.appendChild(a);
    expect(a.shadowRoot!.querySelector('.ui-alerta__icone')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('reconexão não duplica o fechar', () => {
    const a = document.createElement('ui-alerta');
    a.setAttribute('fechavel', '');
    document.body.appendChild(a);
    let n = 0;
    document.addEventListener('ui-fechar', () => n++);
    const alvo = document.body;
    alvo.removeChild(a);
    alvo.appendChild(a);
    (a.shadowRoot!.querySelector('.ui-alerta__close') as HTMLButtonElement).click();
    expect(n).toBe(1);
  });
});
