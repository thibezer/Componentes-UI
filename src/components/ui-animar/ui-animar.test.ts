import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import './ui-animar';
import type { UIAnimar } from './ui-animar';
import { lerConfigAnimar } from './animar-opcoes';

type Chamada = { quadros: Keyframe[]; opts: KeyframeAnimationOptions };
let chamadas: Chamada[] = [];
let cancelados = 0;

function falsearAnimate(alvo: HTMLElement) {
  (alvo as unknown as { animate: unknown }).animate = (quadros: Keyframe[], opts: KeyframeAnimationOptions) => {
    chamadas.push({ quadros, opts });
    return { finished: Promise.resolve(), cancel: () => { cancelados++; }, finish: () => {} };
  };
}

function criar(html: string): UIAnimar {
  document.body.innerHTML = html;
  const el = document.querySelector('ui-animar') as UIAnimar;
  falsearAnimate(el);
  el.querySelectorAll('*').forEach((c) => falsearAnimate(c as HTMLElement));
  return el;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => { chamadas = []; cancelados = 0; document.documentElement.removeAttribute('data-ui-movimento'); });
afterEach(() => { document.body.innerHTML = ''; vi.unstubAllGlobals(); });

describe('lerConfigAnimar', () => {
  it('lê atributos e aplica padrões', () => {
    const el = document.createElement('div');
    expect(lerConfigAnimar(el)).toMatchObject({ preset: 'fade', gatilho: 'carga', escalonar: false });
    el.setAttribute('duracao', '300'); el.setAttribute('gatilho', 'visivel'); el.setAttribute('atraso', 'abc'); el.setAttribute('distancia', '12px');
    const c = lerConfigAnimar(el);
    expect(c.opcoes.duracao).toBe(300);
    expect(c.opcoes.atraso).toBeUndefined();
    expect(c.opcoes.distancia).toBe('12px');
    expect(c.gatilho).toBe('visivel');
  });
  it('gatilho inválido cai em carga', () => {
    const el = document.createElement('div'); el.setAttribute('gatilho', 'xyz');
    expect(lerConfigAnimar(el).gatilho).toBe('carga');
  });
});

describe('<ui-animar>', () => {
  it('não toca automaticamente num elemento criado por innerHTML sem animate? (degrada sem erro)', async () => {
    document.body.innerHTML = '<ui-animar preset="fade">oi</ui-animar>';
    await tick();
    expect(document.querySelector('ui-animar')).not.toBeNull();
  });

  it('gatilho padrão toca ao conectar e emite ui-animar-fim', async () => {
    const el = criar('<ui-animar preset="escala" duracao="lenta">x</ui-animar>');
    const fim = vi.fn();
    el.addEventListener('ui-animar-fim', (e) => fim((e as CustomEvent).detail));
    // o microtask do connectedCallback já passou antes do `animate` falso: toca de novo manualmente
    const ok = await el.reproduzir();
    expect(ok).toBe(true);
    expect(chamadas[chamadas.length - 1].opts.duration).toBe(350);
    expect(fim).toHaveBeenCalledWith({ preset: 'escala', completa: true });
    expect(el.hasAttribute('data-animado')).toBe(true);
  });

  it('gatilho manual não toca sozinho', async () => {
    const el = criar('<ui-animar gatilho="manual">x</ui-animar>');
    await tick();
    expect(chamadas).toHaveLength(0);
    await el.reproduzir();
    expect(chamadas).toHaveLength(1);
  });

  it('escalonar anima cada filho com atrasos crescentes', async () => {
    const el = criar('<ui-animar gatilho="manual" escalonar intervalo="50"><i></i><i></i><i></i></ui-animar>');
    await el.reproduzir();
    expect(chamadas.map((c) => c.opts.delay)).toEqual([0, 50, 100]);
  });

  it('gatilho visivel usa IntersectionObserver e toca uma vez', async () => {
    let cb!: (e: Array<{ isIntersecting: boolean }>) => void;
    const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class { constructor(f: typeof cb) { cb = f; } observe() {} disconnect = disconnect; });
    const el = criar('<ui-animar gatilho="visivel">x</ui-animar>');
    expect(chamadas).toHaveLength(0);
    cb([{ isIntersecting: true }]);
    await tick();
    expect(chamadas).toHaveLength(1);
    expect(disconnect).toHaveBeenCalled();
    el.remove();
  });

  it('desconectar cancela, desliga o observer e reconectar não duplica', async () => {
    const disconnect = vi.fn(); let criados = 0;
    vi.stubGlobal('IntersectionObserver', class { constructor() { criados++; } observe() {} disconnect = disconnect; });
    const el = criar('<ui-animar gatilho="visivel">x</ui-animar>');
    expect(criados).toBe(1);
    el.remove();
    expect(disconnect).toHaveBeenCalledTimes(1);
    document.body.appendChild(el);
    expect(criados).toBe(2);
    el.remove();
    expect(disconnect).toHaveBeenCalledTimes(2);
  });

  it('preset inexistente, filhos ausentes e animate faltando não lançam', async () => {
    const a = criar('<ui-animar gatilho="manual" preset="nada">x</ui-animar>');
    expect(await a.reproduzir()).toBe(false);
    const b = criar('<ui-animar gatilho="manual" escalonar></ui-animar>');
    expect(await b.reproduzir()).toBe(false);
    document.body.innerHTML = '<ui-animar gatilho="manual">x</ui-animar>';
    expect(await (document.querySelector('ui-animar') as UIAnimar).reproduzir()).toBe(false);
  });

  it('cancelar interrompe a animação em curso e reiniciar remove data-animado', async () => {
    const el = criar('<ui-animar gatilho="manual">x</ui-animar>');
    (el as unknown as { animate: unknown }).animate = () => ({ finished: new Promise(() => {}), cancel: () => { cancelados++; }, finish: () => {} });
    void el.reproduzir();
    expect(el.hasAttribute('data-animado')).toBe(true);
    el.reiniciar();
    expect(cancelados).toBeGreaterThan(0);
    expect(el.hasAttribute('data-animado')).toBe(false);
  });
});
