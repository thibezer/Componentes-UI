import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './ui-modal';
import { lerAjuste } from './modal-ajuste';
import { focaveisDoConteudo } from './modal-foco';

/** ResizeObserver controlado pelo teste: `medir(altura)` simula o painel mudando de tamanho. */
class ObservadorFalso {
  static ativos = new Set<ObservadorFalso>();
  private alvos = new Set<Element>();
  constructor(private aoMudar: () => void) {}
  observe(el: Element) { this.alvos.add(el); ObservadorFalso.ativos.add(this); }
  disconnect() { this.alvos.clear(); ObservadorFalso.ativos.delete(this); }
  unobserve(el: Element) { this.alvos.delete(el); }
  static notificar() {
    ObservadorFalso.ativos.forEach((o) => { if (o.alvos.size) o.aoMudar(); });
  }
}

describe('UIModal: atributo ajuste', () => {
  let modal: any;
  let painel: HTMLElement;
  let altura = 0;
  let animacoes: Array<{ quadros: any; onfinish: (() => void) | null; cancel: () => void }>;

  const medir = (nova: number) => { altura = nova; ObservadorFalso.notificar(); };

  beforeEach(() => {
    ObservadorFalso.ativos.clear();
    vi.stubGlobal('ResizeObserver', ObservadorFalso);
    modal = document.createElement('ui-modal');
    document.body.appendChild(modal);
    painel = modal.shadowRoot.querySelector('.ui-modal__dialog');
    altura = 0;
    animacoes = [];
    Object.defineProperty(painel, 'offsetHeight', { configurable: true, get: () => altura });
    (painel as any).animate = (quadros: any) => {
      const animacao = { quadros, onfinish: null, cancel: vi.fn() };
      animacoes.push(animacao);
      return animacao;
    };
  });

  afterEach(() => {
    modal.remove();
    vi.unstubAllGlobals();
    document.body.style.overflow = '';
  });

  it('aceita só os modos conhecidos', () => {
    expect(lerAjuste('topo')).toBe('topo');
    expect(lerAjuste(' Animado ')).toBe('animado');
    expect(lerAjuste('xyz')).toBeNull();
    expect(lerAjuste(null)).toBeNull();
  });

  it('sem o atributo nada muda', () => {
    modal.abrir();
    medir(200);
    medir(400);
    expect(painel.hasAttribute('data-ajuste')).toBe(false);
    expect(ObservadorFalso.ativos.size).toBe(0);
    expect(animacoes).toHaveLength(0);
  });

  it('marca o painel com o modo, e remove quando o valor é inválido', () => {
    modal.ajuste = 'fixo';
    expect(painel.getAttribute('data-ajuste')).toBe('fixo');
    modal.setAttribute('ajuste', 'qualquer');
    expect(painel.hasAttribute('data-ajuste')).toBe(false);
  });

  it('crescer: guarda a maior altura e zera ao reabrir', () => {
    modal.ajuste = 'crescer';
    modal.abrir();
    medir(300);
    medir(500);
    medir(250);
    expect(painel.style.minHeight).toContain('500px');

    modal.fechar();
    modal.abrir();
    expect(painel.style.minHeight).toBe('');
  });

  it('animado: anima da altura anterior para a nova, sem animar a primeira medida', () => {
    modal.ajuste = 'animado';
    modal.abrir();
    medir(300);
    expect(animacoes).toHaveLength(0);

    medir(500);
    expect(animacoes[0].quadros).toEqual([{ height: '300px' }, { height: '500px' }]);
    expect(painel.hasAttribute('data-animando')).toBe(true);
  });

  it('animado: mudança durante a animação é alcançada quando ela termina', () => {
    modal.ajuste = 'animado';
    modal.abrir();
    medir(300);
    medir(500);
    medir(350);
    expect(animacoes).toHaveLength(1);

    animacoes[0].onfinish!();
    ObservadorFalso.notificar();
    expect(animacoes[1].quadros).toEqual([{ height: '500px' }, { height: '350px' }]);
  });

  it('animado: fechar cancela a animação e desliga o observador', () => {
    modal.ajuste = 'animado';
    modal.abrir();
    medir(300);
    medir(500);
    modal.fechar();

    expect(animacoes[0].cancel).toHaveBeenCalled();
    expect(painel.hasAttribute('data-animando')).toBe(false);
    expect(ObservadorFalso.ativos.size).toBe(0);
  });

  it('animado: respeita a preferência por menos movimento', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    modal.ajuste = 'animado';
    modal.abrir();
    medir(300);
    medir(500);
    expect(animacoes).toHaveLength(0);
    vi.restoreAllMocks();
  });

  it('desliga o observador ao sair do DOM', () => {
    modal.ajuste = 'crescer';
    modal.abrir();
    modal.remove();
    expect(ObservadorFalso.ativos.size).toBe(0);
  });

  it('não conta como focável o que está em área inerte', () => {
    modal.innerHTML = '<div><input id="a"></div><div inert><input id="b"></div>';
    expect(focaveisDoConteudo(modal.shadowRoot).map((el) => el.id)).toEqual(['a']);
  });
});
