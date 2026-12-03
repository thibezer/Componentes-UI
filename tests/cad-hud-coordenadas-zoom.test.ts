import { describe, it, expect } from 'vitest';
import { textoZoomHud, TEXTOS_HUD_VAZIO } from '../src/components/ui-canvas-cad/cad-hud-coordenadas';

describe('HUD de coordenadas: zoom e estado vazio', () => {
  it('zoom com no máximo 1 casa', () => {
    expect(textoZoomHud(14)).toBe('Zoom: 14');
    expect(textoZoomHud(14.5)).toBe('Zoom: 14.5');
    expect(textoZoomHud(14.37)).toBe('Zoom: 14.4');
    expect(textoZoomHud(14.96)).toBe('Zoom: 15');
  });

  it('zoom inválido não quebra', () => {
    for (const v of [NaN, Infinity, null, undefined, '14']) expect(textoZoomHud(v)).toBe('Zoom: —');
  });

  it('estado vazio é imutável', () => {
    expect(TEXTOS_HUD_VAZIO).toEqual({ fuso: '—', utm: 'E: — | N: —', geo: 'Lat: — Lon: —' });
    expect(Object.isFrozen(TEXTOS_HUD_VAZIO)).toBe(true);
  });
});
