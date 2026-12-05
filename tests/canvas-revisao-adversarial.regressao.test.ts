import { describe, it, expect, afterEach } from 'vitest';
import '../src/index';
import '../src/components/ui-canvas-cad';
import { juntarPoligonos } from '../src/gerencigeo-canvas/feature_algoritmos';

afterEach(() => { document.body.innerHTML = ''; });

function nova(): any {
  const el: any = document.createElement('ui-canvas-cad');
  Object.defineProperty(el, 'clientWidth', { value: 800 });
  Object.defineProperty(el, 'clientHeight', { value: 600 });
  document.body.appendChild(el);
  el.inicializarAgora();
  return el;
}
const pt = (id: string): Record<string, unknown> => ({ id, geometria: { tipo: 'Point', coordenada: [-23.5, -46.6] } });
const area = (a: number[][]): number => {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const [y1, x1] = a[i]; const [y2, x2] = a[(i + 1) % a.length]; s += x1 * y2 - x2 * y1; }
  return Math.abs(s) / 2;
};

describe('painel de camadas: nome e id são texto, nunca HTML (Regra #3)', () => {
  it('nome com HTML não cria elementos', () => {
    const el = nova();
    el.definirFeicoes('c1', [pt('a')], { nome: 'x<img src=x onerror=window.__xss=1>.geojson' });
    el.renderLayersUI();
    expect(el.shadowRoot.querySelectorAll('[onerror]').length).toBe(0);
    expect(el.shadowRoot.textContent).toContain('<img src=x onerror');
  });

  it('id com aspas e sinais não quebra o render nem injeta atributos', () => {
    const el = nova();
    const id = 'a"b><svg onload=1>';
    el.definirFeicoes(id, [pt('a')]);
    expect(() => el.renderLayersUI()).not.toThrow();
    expect(() => el.renderLayersUI()).not.toThrow(); // 2º render: caminho de sincronização
    expect(el.shadowRoot.querySelectorAll('[onload]').length).toBe(0);
    const chk = [...el.shadowRoot.querySelectorAll('.layer-chk-visibility')].find((c: Element) => c.getAttribute('data-layer-id') === id);
    expect(chk).toBeTruthy();
  });
});

describe('juntarPoligonos independe do sentido dos anéis', () => {
  const d = 0.001;
  const A: [number, number][] = [[0, 0], [0, d], [d, d], [d, 0]];
  const B: [number, number][] = [[0, d], [0, 2 * d], [d, 2 * d], [d, d]];
  it('mesmo sentido e sentido oposto dão a mesma área (soma das partes)', () => {
    const esperado = area(A) + area(B);
    const r1 = juntarPoligonos(A, B, 1)!;
    const r2 = juntarPoligonos(A, [...B].reverse(), 1)!;
    const r3 = juntarPoligonos([...A].reverse(), B, 1)!;
    expect(area(r1)).toBeCloseTo(esperado, 12);
    expect(area(r2)).toBeCloseTo(esperado, 12);
    expect(area(r3)).toBeCloseTo(esperado, 12);
  });
});

describe('definirFeicoes avisa ids duplicados', () => {
  it('duplicado entra em recusadas e o último continua valendo', () => {
    const el = nova();
    const r = el.definirFeicoes('c', [pt('d'), { ...pt('d'), propriedades: { v: 2 } }, pt('e')]);
    expect(r.aceitas).toBe(2);
    expect(r.recusadas.length).toBe(1);
    expect(r.recusadas[0]).toContain('d');
    expect(el.obterFeicoes('c').find((f: any) => f.id === 'd').propriedades.v).toBe(2);
  });
});
