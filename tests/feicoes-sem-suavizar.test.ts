import { describe, it, expect, afterEach } from 'vitest';
import L from 'leaflet';
import { GerenciadorFeicoes } from '../src/components/ui-canvas-cad/cad-feicoes';
import { CanvasLayerManager } from '../src/gerencigeo-canvas/layer_manager';
import { RegraVersoes } from '../src/gerencigeo-canvas/feature_versoes';

/*
 * O Leaflet simplifica por padrão (`smoothFactor` 1: descarta vértices a menos de 1 px um do outro). Isso destrói
 * geometria fina, como a ponte de 1 cm que liga as barras de uma faixa de pedestres. O renderizador desliga a suavização
 * (0) em formas normais e só a mantém em formas gigantes.
 */

afterEach(() => { document.body.innerHTML = ''; });

function novo() {
  const el = document.createElement('div');
  Object.defineProperty(el, 'clientWidth', { value: 800 });
  Object.defineProperty(el, 'clientHeight', { value: 600 });
  document.body.appendChild(el);
  const map = L.map(el, { preferCanvas: true, center: [-23.5, -46.6], zoom: 20 });
  const lm = new CanvasLayerManager([]);
  const regra = new RegraVersoes();
  const g = new GerenciadorFeicoes({ obterLayerManager: () => lm, obterMapa: () => map, regra, emitir: () => undefined });
  lm.attachMap(map, { config: {}, graphicScale: {}, onLayerAction: (a: string, d: any) => g.tratarAcaoCamada(a, d), regraVersoes: regra } as never);
  return { g, grupo: () => lm.getLayerInstance('c') as L.LayerGroup };
}

describe('Leaflet sem simplificação de vértices', () => {
  it('polígono e linha normais saem com smoothFactor 0; forma gigante volta ao padrão', () => {
    const { g, grupo } = novo();
    const anel = [[-23.5, -46.6], [-23.5, -46.5999], [-23.4999, -46.5999], [-23.4999, -46.6]];
    const grande = Array.from({ length: 6000 }, (_, i) => [-23.5 + i * 1e-7, -46.6 + (i % 2) * 1e-6]);
    g.definirFeicoes('c', [
      { id: 'p', geometria: { tipo: 'Polygon', aneis: [anel] } },
      { id: 'l', geometria: { tipo: 'LineString', coordenadas: anel } },
      { id: 'g', geometria: { tipo: 'LineString', coordenadas: grande } }
    ] as never);
    const camadas = grupo().getLayers() as L.Polyline[];
    expect(camadas).toHaveLength(3);
    const por = (n: number) => camadas.filter((l) => l.options.smoothFactor === n).length;
    expect(por(0)).toBe(2);
    expect(por(1)).toBe(1);
  });
});
