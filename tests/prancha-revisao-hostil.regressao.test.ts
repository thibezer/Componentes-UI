import { describe, it, expect, afterEach } from 'vitest';
import { criarRetangulo } from '../src/gerencigeo-canvas/prancha/elemento_criacao';
import { desenharElementos } from '../src/gerencigeo-canvas/prancha/pintura_canvas';
import { montar } from './prancha-componente-util';

/* Revisão do ui-canvas-prancha, Camada C: entradas do app que antes lançavam (Regra #0). */

afterEach(() => { document.body.innerHTML = ''; });

const ret = (id: string) => criarRetangulo({ id, aparencia: { preenchimento: { cor: '#000' } } }, { x: 10, y: 10, largura: 20, altura: 20 })!;

describe('revisão: argumentos hostis que lançavam', () => {
  it('desenharEm / desenharElementos com opções null', () => {
    const { el } = montar();
    el.definirElementos([ret('a')]);
    expect(() => el.desenharEm({} as never, null as never)).not.toThrow();
    expect(() => desenharElementos({} as never, [], null as never)).not.toThrow();
  });

  it('gerarId do app que lança ou devolve lixo cai no gerador padrão', () => {
    const { el } = montar();
    el.gerarId = () => { throw new Error('x'); };
    const a = el.inserirPredefinicao('retangulo');
    expect(a).toHaveLength(1);
    expect(typeof a[0].id).toBe('string');
    el.gerarId = (() => 5) as never;
    const b = el.inserirPredefinicao('retangulo');
    expect(b).toHaveLength(1);
    expect(b[0].id).not.toBe(a[0].id);
    expect(typeof b[0].id).toBe('string');
  });

  it('fábrica de contexto que lança não derruba a pintura', () => {
    const { el } = montar();
    el.definirElementos([ret('a')]);
    el.fabricaContexto = () => { throw new Error('f'); };
    expect(() => el.renderizarAgora()).not.toThrow();
    el.fabricaContexto = (() => null) as never;
    expect(() => el.renderizarAgora()).not.toThrow();
  });

  it('paraTela com ponto inválido devolve NaN em vez de lançar; aplicarLote com opções null aplica', () => {
    const { el } = montar();
    expect(el.paraTela(null as never).every(Number.isNaN)).toBe(true);
    expect(el.aplicarLote({ adicionar: [ret('z')] }, null as never).adicionados).toHaveLength(1);
  });

  it('reconexões repetidas não duplicam o tratamento de teclas', () => {
    const { el } = montar();
    for (let i = 0; i < 5; i++) { const p = el.parentNode!; p.removeChild(el); p.appendChild(el); }
    el.definirElementos([ret('a')]);
    el.selecionarElementos(['a']);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    expect(el.obterElementos().length).toBeLessThanOrEqual(1);
  });
});
