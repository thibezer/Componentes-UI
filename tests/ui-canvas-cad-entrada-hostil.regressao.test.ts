import { describe, it, expect, afterEach } from 'vitest';
import '../src/index';
import '../src/components/ui-canvas-cad';

afterEach(() => { document.body.innerHTML = ''; });

function nova(): any {
  const el: any = document.createElement('ui-canvas-cad');
  el.setAttribute('sem-camadas-padrao', '');
  Object.defineProperty(el, 'clientWidth', { value: 800 });
  Object.defineProperty(el, 'clientHeight', { value: 600 });
  document.body.appendChild(el);
  el.inicializarAgora();
  return el;
}
const pt = (id: string): Record<string, unknown> => ({ id, geometria: { tipo: 'Point', coordenada: [-23.5, -46.6] } });

// o que não é lista (objeto, texto, número, função) e as listas com itens nulos/inválidos
const NAO_LISTAS: unknown[] = [{}, 'x<b>', 42, -1, NaN, Infinity, () => 1, { length: 2 }];
const LISTAS_SUJAS: unknown[] = [[null], [undefined, 3, 'a'], [{}], [null, { lat: 'a', lon: NaN }]];

describe('API de coleções (plotar*/plot*/limparCamadas/fitBounds) com entrada hostil (Regra #0)', () => {
  const metodos: Array<[string, (el: any, v: unknown) => void]> = [
    ['plotarPontos', (el, v) => el.plotarPontos(v)],
    ['plotarConexoes', (el, v) => el.plotarConexoes(v)],
    ['plotarPolilinhaSequencial', (el, v) => el.plotarPolilinhaSequencial(v)],
    ['plotarPoligonos', (el, v) => el.plotarPoligonos(v)],
    ['plotPontos', (el, v) => el.plotPontos(v)],
    ['plotSegmentos', (el, v) => el.plotSegmentos(v, v)],
    ['plotPolilinhaTemporaria', (el, v) => el.plotPolilinhaTemporaria(v)],
    ['plotPoligonalHomologada', (el, v) => el.plotPoligonalHomologada(v)],
    ['plotPontosVizinhos', (el, v) => el.plotPontosVizinhos(v)],
    ['plotPoligonosVizinhos', (el, v) => el.plotPoligonosVizinhos(v)],
    ['limparCamadas', (el, v) => el.limparCamadas(v)],
    ['fitBounds', (el, v) => el.fitBounds(v)],
    ['setter pontos', (el, v) => { el.pontos = v; }],
    ['setter segmentos', (el, v) => { el.segmentos = v; }],
    ['setter bancoPontos', (el, v) => { el.bancoPontos = v; }],
    ['setter confrontantes', (el, v) => { el.confrontantes = v; }]
  ];
  for (const [nome, chamar] of metodos) {
    it(`${nome} não lança com entrada que não é lista nem com itens inválidos`, () => {
      const el = nova();
      for (const v of [...NAO_LISTAS, ...LISTAS_SUJAS]) {
        expect(() => chamar(el, v), `${nome}(${String(JSON.stringify(v))})`).not.toThrow();
      }
      // depois da entrada hostil, os getters continuam devolvendo listas
      expect(Array.isArray(el.pontos)).toBe(true);
      expect(Array.isArray(el.segmentos)).toBe(true);
      expect(Array.isArray(el.bancoPontos)).toBe(true);
      expect(Array.isArray(el.confrontantes)).toBe(true);
    });
  }
});

describe('API de feições com entrada hostil (Regra #0)', () => {
  it('juntarFeicoes com ids que não é lista devolve null e emite cad-uniao-falhou', () => {
    const el = nova();
    el.definirFeicoes('c', [pt('a')]);
    let falhou = 0;
    el.addEventListener('cad-uniao-falhou', () => { falhou++; });
    for (const v of [undefined, null, {}, 'ab', 5]) expect(() => el.juntarFeicoes('c', v)).not.toThrow();
    expect(el.juntarFeicoes('c', null)).toBeNull();
    expect(falhou).toBeGreaterThan(0);
  });

  it('selecionarFeicoes e zoomParaFeicoes ignoram refs nulas ou malformadas', () => {
    const el = nova();
    el.definirFeicoes('c', [pt('a')]);
    expect(() => el.selecionarFeicoes([null, undefined, 3, {}, { camadaId: 'c' }])).not.toThrow();
    expect(() => el.zoomParaFeicoes([null, undefined, 3, {}, { camadaId: 'c' }])).not.toThrow();
    expect(el.zoomParaFeicoes([null])).toBe(false);
    el.selecionarFeicoes([null, { camadaId: 'c', id: 'a' }]);
    expect(el.obterFeicoesSelecionadas().map((f: any) => f.id)).toEqual(['a']);
  });

  it('definirTiposSnap e definirVisuais toleram null/undefined/primitivos', () => {
    const el = nova();
    for (const v of [undefined, null, 0, 'x', NaN]) {
      expect(() => el.definirTiposSnap(v)).not.toThrow();
      expect(() => el.definirVisuais(v)).not.toThrow();
    }
    expect(el.tiposSnap).toBeTruthy();
    expect(el.obterVisuais().caixaSelecao).toBeDefined();
  });

  it('tratarCliqueLivreCanvas sem evento não lança', () => {
    const el = nova();
    expect(() => el.tratarCliqueLivreCanvas(undefined)).not.toThrow();
    el.lastCanvasClickTime = 0; // fora da janela de 50 ms que descarta cliques repetidos
    expect(() => el.tratarCliqueLivreCanvas({ latlng: { lat: NaN, lng: NaN } }, { lat: NaN, lng: NaN }, { x: NaN, y: NaN })).not.toThrow();
  });
});
