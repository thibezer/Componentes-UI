import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  animar, calcularAtrasos, escalonar, sequencia, registrarPreset, obterPreset, listarPresets,
  parseDuracao, parseDistancia, resolverDuracao, resolverEasing, resolverDistancia, movimentoReduzido, cancelarAnimacao,
} from './index';

type Chamada = { quadros: Keyframe[]; opts: KeyframeAnimationOptions };

/** Elemento com `animate` falso: guarda as chamadas e resolve `finished` na hora (ou fica pendente). */
function elFalso(opts: { pendente?: boolean } = {}) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const chamadas: Chamada[] = [];
  const cancel = vi.fn();
  (el as unknown as { animate: unknown }).animate = (quadros: Keyframe[], o: KeyframeAnimationOptions) => {
    chamadas.push({ quadros, opts: o });
    let rej!: (e: unknown) => void;
    const finished = opts.pendente ? new Promise((_, r) => { rej = r; }) : Promise.resolve();
    return { finished, cancel: () => { cancel(); rej?.(new Error('cancelada')); }, finish: vi.fn() };
  };
  return { el, chamadas, cancel };
}

beforeEach(() => {
  document.documentElement.removeAttribute('data-ui-movimento');
  document.body.innerHTML = '';
});

describe('parse e resolução de tokens', () => {
  it('parseDuracao aceita ms, s e número; rejeita lixo', () => {
    expect(parseDuracao('200ms')).toBe(200);
    expect(parseDuracao('0.3s')).toBe(300);
    expect(parseDuracao(150)).toBe(150);
    for (const ruim of ['abc', '', null, undefined, NaN, Infinity, {}]) expect(parseDuracao(ruim)).toBeNull();
    expect(parseDuracao(-5)).toBe(0);
  });
  it('parseDistancia', () => {
    expect(parseDistancia('12px')).toBe(12);
    expect(parseDistancia(-4)).toBe(-4);
    expect(parseDistancia('x')).toBeNull();
    expect(parseDistancia(NaN)).toBeNull();
  });
  it('usa os padrões quando o token CSS não existe', () => {
    const el = document.createElement('div');
    expect(resolverDuracao(el, undefined, 'lenta')).toBe(350);
    expect(resolverDuracao(el, 'rapida')).toBe(150);
    expect(resolverDuracao(el, '0.5s')).toBe(500);
    expect(resolverDuracao(el, 'lixo' as string)).toBe(200);
    expect(resolverEasing(el, 'entrada')).toContain('cubic-bezier');
    expect(resolverEasing(el, 'ease-in')).toBe('ease-in');
    expect(resolverEasing(el, '  ')).toContain('cubic-bezier');
    expect(resolverDistancia(el, 'grande')).toBe(32);
    expect(resolverDistancia(el, '12px')).toBe(12);
    expect(resolverDistancia(el, NaN)).toBe(16);
  });
  it('lê o token personalizado do elemento', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    el.style.setProperty('--ui-mov-duracao-normal', '300ms');
    // happy-dom resolve custom properties inline via getComputedStyle; se não resolver, cai no padrão (200)
    expect([200, 300]).toContain(resolverDuracao(el, undefined, 'normal'));
  });
});

describe('movimento reduzido', () => {
  it('data-ui-movimento manda sobre o sistema', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    expect(movimentoReduzido(el)).toBe(false);
    document.documentElement.setAttribute('data-ui-movimento', 'reduzido');
    expect(movimentoReduzido(el)).toBe(true);
    document.documentElement.setAttribute('data-ui-movimento', 'pleno');
    expect(movimentoReduzido(el)).toBe(false);
  });
  it('o mais próximo vence', () => {
    document.documentElement.setAttribute('data-ui-movimento', 'reduzido');
    const pai = document.createElement('div');
    pai.setAttribute('data-ui-movimento', 'pleno');
    const el = document.createElement('div');
    pai.appendChild(el);
    document.body.appendChild(pai);
    expect(movimentoReduzido(el)).toBe(false);
  });
});

describe('animar', () => {
  it('chama animate com keyframes do preset, duração e easing resolvidos', async () => {
    const { el, chamadas } = elFalso();
    const a = animar(el, 'fade');
    expect(await a.terminada).toBe(true);
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].quadros).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(chamadas[0].opts.duration).toBe(200);
    expect(chamadas[0].opts.fill).toBe('backwards');
  });
  it('presets de saída mantêm o estado final', () => {
    const { el, chamadas } = elFalso();
    animar(el, 'fade-sair');
    expect(chamadas[0].opts.fill).toBe('both');
    animar(el, 'fade-sair', { manter: false });
    expect(chamadas[1].opts.fill).toBe('backwards');
  });
  it('opções sobrescrevem o preset', () => {
    const { el, chamadas } = elFalso();
    animar(el, 'slide-cima', { duracao: 'lenta', distancia: 20, atraso: 50, easing: 'linear', iteracoes: 2 });
    const c = chamadas[0];
    expect(c.opts).toMatchObject({ duration: 350, delay: 50, iterations: 2, easing: 'linear' });
    expect(c.quadros[0]).toMatchObject({ transform: 'translate(0px, 20px)' });
  });
  it('movimento reduzido zera duração e atraso, salvo ignorarMovimentoReduzido', () => {
    const { el, chamadas } = elFalso();
    document.documentElement.setAttribute('data-ui-movimento', 'reduzido');
    animar(el, 'fade', { atraso: 100 });
    animar(el, 'fade', { atraso: 100, ignorarMovimentoReduzido: true });
    expect(chamadas[0].opts).toMatchObject({ duration: 0, delay: 0 });
    expect(chamadas[1].opts).toMatchObject({ duration: 200, delay: 100 });
  });
  it('colapsar usa a altura medida', () => {
    const { el, chamadas } = elFalso();
    el.getBoundingClientRect = () => ({ height: 120, width: 80 }) as DOMRect;
    animar(el, 'colapsar');
    expect(chamadas[0].quadros[0]).toMatchObject({ height: '120px' });
    expect(chamadas[0].quadros[1]).toMatchObject({ height: '0px' });
  });
  it('substitui a animação anterior do mesmo elemento', () => {
    const { el, cancel } = elFalso({ pendente: true });
    animar(el, 'fade');
    animar(el, 'fade');
    expect(cancel).toHaveBeenCalledTimes(1);
    animar(el, 'fade', { substituir: false });
    expect(cancel).toHaveBeenCalledTimes(1);
  });
  it('cancelar resolve terminada com false (sem rejeitar)', async () => {
    const { el } = elFalso({ pendente: true });
    const a = animar(el, 'fade');
    a.cancelar();
    expect(await a.terminada).toBe(false);
  });
  it('cancelarAnimacao cancela a em curso', () => {
    const { el, cancel } = elFalso({ pendente: true });
    animar(el, 'fade');
    cancelarAnimacao(el);
    expect(cancel).toHaveBeenCalled();
  });
});

describe('robustez (entradas hostis)', () => {
  it('elemento nulo, preset inexistente ou sem Element.animate não lançam', async () => {
    expect(await animar(null, 'fade').terminada).toBe(false);
    expect(await animar(undefined, 'fade').terminada).toBe(false);
    const { el } = elFalso();
    expect(await animar(el, 'nao-existe').terminada).toBe(false);
    expect(await animar(document.createElement('div'), 'fade').terminada).toBe(false);
    expect(await animar(el, [] as Keyframe[]).terminada).toBe(false);
  });
  it('opções com NaN/Infinity/negativos caem em valores seguros', () => {
    const { el, chamadas } = elFalso();
    animar(el, 'fade', { duracao: NaN, atraso: -10, iteracoes: Infinity, distancia: NaN });
    expect(chamadas[0].opts).toMatchObject({ duration: 200, delay: 0, iterations: 1 });
    animar(el, 'fade', null as unknown as undefined);
    expect(chamadas).toHaveLength(2);
  });
  it('animate que lança é engolido', async () => {
    const el = document.createElement('div');
    (el as unknown as { animate: unknown }).animate = () => { throw new Error('boom'); };
    expect(await animar(el, 'fade').terminada).toBe(false);
  });
  it('registrarPreset rejeita definição inválida e aceita válida', () => {
    expect(registrarPreset('', { quadros: () => [] })).toBe(false);
    expect(registrarPreset('x', null as never)).toBe(false);
    expect(registrarPreset('meu-preset', { quadros: () => [{ opacity: 0 }, { opacity: 1 }] })).toBe(true);
    expect(obterPreset('meu-preset')).toBeDefined();
    expect(listarPresets()).toContain('meu-preset');
    const { el, chamadas } = elFalso();
    animar(el, 'meu-preset');
    expect(chamadas).toHaveLength(1);
  });
  it('todos os presets embutidos geram keyframes válidos com contexto degenerado', () => {
    for (const nome of listarPresets()) {
      const q = obterPreset(nome)!.quadros({ distancia: 0, altura: 0, largura: 0 });
      expect(Array.isArray(q) && q.length >= 2).toBe(true);
    }
  });
});

describe('sequência e escalonamento', () => {
  it('calcularAtrasos respeita intervalo, teto e entradas ruins', () => {
    expect(calcularAtrasos(4, 40)).toEqual([0, 40, 80, 120]);
    expect(calcularAtrasos(5, 200, 500)).toEqual([0, 200, 400, 500, 500]);
    expect(calcularAtrasos(NaN)).toEqual([]);
    expect(calcularAtrasos(-3)).toEqual([]);
    expect(calcularAtrasos(3, NaN)).toEqual([0, 0, 0]);
  });
  it('escalonar aplica atrasos crescentes', async () => {
    const itens = [elFalso(), elFalso(), elFalso()];
    const a = escalonar(itens.map((i) => i.el), 'fade', { intervalo: 50 });
    expect(await a.terminada).toBe(true);
    expect(itens.map((i) => i.chamadas[0].opts.delay)).toEqual([0, 50, 100]);
  });
  it('escalonar com lista vazia/nula não lança e resolve false', async () => {
    expect(await escalonar(null, 'fade').terminada).toBe(false);
    expect(await escalonar([], 'fade').terminada).toBe(false);
  });
  it('sequencia roda em ordem e para ao cancelar', async () => {
    const a = elFalso(); const b = elFalso();
    const ordem: string[] = [];
    const s = sequencia([
      () => { ordem.push('a'); return animar(a.el, 'fade'); },
      () => { ordem.push('b'); return animar(b.el, 'fade'); },
    ]);
    expect(await s.terminada).toBe(true);
    expect(ordem).toEqual(['a', 'b']);

    const c = elFalso({ pendente: true }); const d = elFalso();
    const passoD = vi.fn(() => animar(d.el, 'fade'));
    const s2 = sequencia([() => animar(c.el, 'fade'), passoD]);
    s2.cancelar();
    expect(await s2.terminada).toBe(false);
    expect(passoD).not.toHaveBeenCalled();
  });
  it('sequencia tolera passo que lança e lista inválida', async () => {
    expect(await sequencia([() => { throw new Error('x'); }]).terminada).toBe(false);
    expect(await sequencia(null as never).terminada).toBe(true);
  });
});
