import { describe, it, expect } from 'vitest';
import L from 'leaflet';
import { ICONES_FEICAO, iconeSvg } from '../src/gerencigeo-canvas/renderers/marcadores_feicoes';
import type { LayerStyleDef } from '../src/gerencigeo-canvas/types';

const VEGETACAO = ['tree', 'tree_round', 'tree_conifer', 'palm', 'shrub', 'flower', 'grass', 'hedge'];

describe('ícones de vegetação das feições de ponto', () => {
  it.each(VEGETACAO)('"%s" tem desenho SVG', (id) => {
    expect(ICONES_FEICAO[id]).toMatch(/^<(path|rect|circle)/);
  });

  it.each(VEGETACAO)('"%s" é desenhado no marcador com a cor e o tamanho da feição', (id) => {
    const icone = iconeSvg(
      { id: 'v', geometria: { tipo: 'Point', coordenada: [0, 0] }, estilo: { icone: id, corTraco: '#16a34a', tamanhoIcone: 30 } } as never,
      { corPrimaria: '#000' } as LayerStyleDef
    );
    const html = String((icone as L.DivIcon).options.html);
    expect(html).toContain(ICONES_FEICAO[id]);
    expect(html).toContain('#16a34a');
    expect(html).toContain('width="30"');
  });

  it('ícone desconhecido continua sem desenho (cai no marcador padrão)', () => {
    expect(ICONES_FEICAO['inexistente']).toBeUndefined();
  });
});
