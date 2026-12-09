import { describe, it, expect, vi, afterEach } from 'vitest';
import './ui-animar';
import type { UIAnimar } from './ui-animar';
import { lerConfigAnimar } from './animar-opcoes';
import { observarVisibilidade } from './animar-visibilidade';

/* Caça ao pânico: atributos hostis, reconexão rápida e ausência de APIs. */

function falsearAnimate(el: HTMLElement, calls: unknown[][] = []) {
  (el as unknown as { animate: unknown }).animate = (...args: unknown[]) => {
    calls.push(args);
    return { finished: Promise.resolve(), cancel: () => {}, finish: () => {} };
  };
  return calls;
}
afterEach(() => { document.body.innerHTML = ''; vi.unstubAllGlobals(); });

describe('<ui-animar> robustez', () => {
  it('atributos hostis (NaN, negativos, HTML, vazio) não lançam e caem nos padrões', async () => {
    document.body.innerHTML = '<ui-animar gatilho="manual" preset="<img src=x onerror=alert(1)>" duracao="NaN" atraso="-5" distancia="abc" iteracoes="Infinity" intervalo="x"><b>x</b></ui-animar>';
    const el = document.querySelector('ui-animar') as UIAnimar;
    falsearAnimate(el);
    await expect(el.reproduzir()).resolves.toBe(false); // preset inexistente
    el.setAttribute('preset', 'fade');
    const calls = falsearAnimate(el);
    await expect(el.reproduzir()).resolves.toBe(true);
    expect(calls[0][1]).toMatchObject({ duration: 200, delay: 0, iterations: 1 });
  });

  it('lerConfigAnimar aceita elementos sem atributos e valores estranhos', () => {
    const el = document.createElement('div');
    el.setAttribute('intervalo', '  ');
    el.setAttribute('gatilho', 'VISIVEL');
    expect(lerConfigAnimar(el)).toMatchObject({ preset: 'fade', gatilho: 'carga', intervalo: undefined });
  });

  it('conectar/desconectar muitas vezes não acumula observers nem dispara depois de removido', async () => {
    let vivos = 0;
    vi.stubGlobal('IntersectionObserver', class { observe() { vivos++; } disconnect() { vivos--; } });
    const el = document.createElement('ui-animar') as UIAnimar;
    el.setAttribute('gatilho', 'visivel');
    for (let i = 0; i < 20; i++) { document.body.appendChild(el); el.remove(); }
    expect(vivos).toBe(0);
  });

  it('gatilho carga: remover antes do microtask não anima', async () => {
    const el = document.createElement('ui-animar') as UIAnimar;
    const calls = falsearAnimate(el);
    document.body.appendChild(el);
    el.remove();
    await Promise.resolve();
    await Promise.resolve();
    expect(calls).toHaveLength(0);
  });

  it('sem IntersectionObserver o gatilho visivel toca na hora (nunca fica invisível)', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const aviso = vi.fn();
    observarVisibilidade(document.createElement('div'), aviso);
    expect(aviso).toHaveBeenCalledWith(true);
  });

  it('reproduzir várias vezes seguidas só emite o fim da última', async () => {
    document.body.innerHTML = '<ui-animar gatilho="manual">x</ui-animar>';
    const el = document.querySelector('ui-animar') as UIAnimar;
    falsearAnimate(el);
    const fim = vi.fn();
    el.addEventListener('ui-animar-fim', fim);
    await Promise.all([el.reproduzir(), el.reproduzir(), el.reproduzir()]);
    expect(fim).toHaveBeenCalledTimes(1);
  });
});
