import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import './index';
import { fecharSeletorCor } from './ui-seletor-cor';
import type { UIControleCores } from './ui-controle-cores';

describe('<ui-controle-cores>: regressão e robustez', () => {
  let el: UIControleCores;

  beforeEach(() => {
    el = document.createElement('ui-controle-cores') as UIControleCores;
    document.body.appendChild(el);
  });

  afterEach(() => {
    fecharSeletorCor(false);
    document.body.innerHTML = '';
  });

  it('atributo opacidade vazio mantém a opacidade atual (antes virava 0)', () => {
    el.opacidade = 0.6;
    el.setAttribute('opacidade', '');
    expect(el.opacidade).toBe(0.6);
    el.setAttribute('opacidade', 'abc');
    expect(el.opacidade).toBe(0.6);
    el.setAttribute('opacidade', '0.2');
    expect(el.opacidade).toBe(0.2);
  });

  it('definirCores/definirMisto/atalhos/semCor com null ou tipos trocados não estouram', () => {
    const antes = el.obterCores();
    expect(() => el.definirCores(null as never)).not.toThrow();
    expect(() => el.definirMisto(null as never)).not.toThrow();
    expect(() => { el.atalhos = null as never; }).not.toThrow();
    expect(() => { el.atalhos = 'abc' as never; }).not.toThrow();
    expect(() => { el.atalhos = [] as never; }).not.toThrow();
    expect(() => el.semCor(null as never)).not.toThrow();
    expect(() => el.definirAlvo(42 as never)).not.toThrow();
    expect(() => el.definirCores({ preenchimento: {} as never, opacidade: {} as never, espessuraTraco: [] as never })).not.toThrow();
    expect(el.obterCores().traco).toBe(antes.traco);
    expect(Object.keys(el.atalhos)).toEqual([]);
  });

  it('reconectar várias vezes não duplica eventos nem listeners', () => {
    const eventos: unknown[] = [];
    el.addEventListener('ui-cores-change', (e) => eventos.push((e as CustomEvent).detail));
    for (let i = 0; i < 3; i++) {
      el.remove();
      document.body.appendChild(el);
    }
    (el.shadowRoot!.querySelector('[data-acao="inverter"]') as HTMLElement).click();
    expect(eventos).toHaveLength(1);
  });

  it('o estilo vem de folha adotada e o Shadow DOM tem só uma árvore de amostras', () => {
    const r = el.shadowRoot!;
    expect(r.querySelectorAll('[data-alvo]')).toHaveLength(2);
    if ('adoptedStyleSheets' in r) {
      expect(r.querySelector('style')).toBeNull();
      expect((r as ShadowRoot).adoptedStyleSheets.length).toBe(1);
    }
  });

  it('segundo elemento reutiliza a mesma folha de estilo', () => {
    const outro = document.createElement('ui-controle-cores') as UIControleCores;
    document.body.appendChild(outro);
    const r = el.shadowRoot!;
    if ('adoptedStyleSheets' in r) {
      expect(outro.shadowRoot!.adoptedStyleSheets[0]).toBe(r.adoptedStyleSheets[0]);
    }
  });
});
