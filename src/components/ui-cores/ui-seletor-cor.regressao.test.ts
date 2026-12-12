import { describe, it, expect, afterEach } from 'vitest';
import './index';
import type { UISeletorCor } from './ui-seletor-cor';
import { normalizarEspessura, normalizarOpacidade } from './cores-utils';

describe('<ui-seletor-cor>: regressão de valores numéricos vazios', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('normalizarOpacidade/Espessura: null, vazio e booleano viram o padrão (antes viravam 0)', () => {
    for (const v of [null, undefined, '', '   ', true, false, [], {}, 'abc']) {
      expect(normalizarOpacidade(v, 0.6)).toBe(0.6);
      expect(normalizarEspessura(v, 3)).toBe(3);
    }
    expect(normalizarOpacidade('0.2')).toBe(0.2);
    expect(normalizarOpacidade(0)).toBe(0);
    expect(normalizarEspessura('4')).toBe(4);
  });

  it('configurar e definir* com null mantêm opacidade/espessura válidas', () => {
    const el = document.createElement('ui-seletor-cor') as UISeletorCor;
    document.body.appendChild(el);
    el.configurar({ opacidade: null as never, espessuraTraco: null as never });
    expect(el.opacidade).toBe(0.35);
    expect(el.espessura).toBe(2.5);
    el.definirOpacidade(0.8);
    el.definirOpacidade(null as never);
    expect(el.opacidade).toBe(0.8);
    el.definirEspessura(7);
    el.definirEspessura('' as never);
    expect(el.espessura).toBe(7);
  });
});
