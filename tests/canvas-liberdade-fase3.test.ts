import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import L from 'leaflet';
import { CORES_CAD, corCad, varCad } from '../src/gerencigeo-canvas/cores_cad';
import { estiloVetorDe } from '../src/gerencigeo-canvas/motor/estilo';
import { iconeSvg } from '../src/gerencigeo-canvas/renderers/marcadores_feicoes';
import type { Feicao } from '../src/gerencigeo-canvas/feature_types';

const ler = (p: string) => readFileSync(resolve(__dirname, '../src', p), 'utf8');

const comVariaveis = (vars: Record<string, string>): L.Map => {
  const el = document.createElement('div');
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  document.body.appendChild(el);
  return { getContainer: () => el } as unknown as L.Map;
};

afterEach(() => { document.body.innerHTML = ''; });

describe('cores desenhadas no mapa', () => {
  it('sem variável vale a cor de sempre', () => {
    expect(CORES_CAD).toMatchObject({ selecao: '#38bdf8', snap: '#22d3ee', vertice: '#0d99ff', desenho: '#22d3ee', offset: '#22d3ee', 'offset-previa': '#f59e0b', mover: '#e65100' });
    expect(corCad(null, 'vertice')).toBe('#0d99ff');
    expect(corCad(comVariaveis({}), 'selecao')).toBe('#38bdf8');
  });

  it('a variável --ui-cad-<nome> troca a cor; valor hostil é ignorado', () => {
    const mapa = comVariaveis({ '--ui-cad-selecao': '#ff0000', '--ui-cad-snap': 'url(javascript:x)' });
    expect(corCad(mapa, 'selecao')).toBe('#ff0000');
    expect(corCad(mapa, 'snap')).toBe('#22d3ee');
    expect(varCad('vertice')).toBe('var(--ui-cad-vertice,#0d99ff)');
  });

  const ponto: Feicao = { id: 'p', camadaId: 'c', geometria: { tipo: 'Point', coordenada: [0, 0] }, propriedades: {} };

  it('a feição selecionada usa a cor pedida (canvas) e a variável CSS (marcador DOM)', () => {
    expect(estiloVetorDe(ponto, {}, true).cor).toBe('#38bdf8');
    expect(estiloVetorDe(ponto, {}, true, '#ff0000').cor).toBe('#ff0000');
    expect(estiloVetorDe(ponto, {}, false, '#ff0000').cor).not.toBe('#ff0000');
    expect(String(iconeSvg(ponto, {}, true).options.html)).toContain('var(--ui-cad-selecao,#38bdf8)');
  });
});

describe('painéis, barras e popups seguem o tema', () => {
  const css = ler('components/ui-canvas-cad/ui-canvas-cad.css');

  it('a folha do CAD não tem cor fixa fora de um valor reserva de var()', () => {
    // tira os var(--x, reserva) de dentro para fora; o que sobrar não pode ter cor de painel
    let resto = css.replace(/\/\*[\s\S]*?\*\//g, '');
    for (let antes = ''; antes !== resto;) { antes = resto; resto = resto.replace(/var\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, 'V'); }
    // sombras e o contorno branco do pulso de destaque (sobre o mapa) continuam fixos
    resto = resto.split('\n').filter((l) => !/box-shadow|text-shadow|border: 2px solid #ffffff/.test(l)).join('\n');
    expect(resto.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d/g) ?? []).toEqual([]);
  });

  it('usa os tokens do kit como base', () => {
    for (const t of ['--ui-cor-superficie', '--ui-cor-texto', '--ui-cor-primaria', '--ui-cor-borda']) expect(css).toContain(t);
  });

  it('o texto dos popups não é branco fixo', () => {
    for (const f of ['feature_popup.ts', 'sigef_consultor.ts', 'renderers/vector_lines_builder.ts', 'renderers/vector_points_renderer.ts', 'renderers/vector_polygons_renderer.ts']) {
      expect(ler(`gerencigeo-canvas/${f}`), f).not.toMatch(/color:\s*(#fff(fff)?\b|rgba\(255,)/);
    }
  });
});
