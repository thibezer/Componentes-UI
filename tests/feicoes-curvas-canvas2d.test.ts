import { describe, expect, it } from 'vitest';
import type { EstiloVetor } from '../src/gerencigeo-canvas/motor/estilo';
import type { ItemDesenho, ListaDesenho, Vista } from '../src/gerencigeo-canvas/motor/tipos';
import { PintorCanvas2D, type ContextoFormas2D } from '../src/gerencigeo-canvas/renderers/renderizador_formas';

const vistaPadrao: Vista = {
  caixa: { minLat: -23.51, maxLat: -23.49, minLon: -46.61, maxLon: -46.59 },
  zoom: 16,
  larguraPx: 800,
  alturaPx: 600,
  dpr: 1,
  origemPx: { x: 100, y: 200 }
};

const estiloPadrao: EstiloVetor = {
  cor: '#1d4ed8',
  traco: true,
  peso: 2,
  dash: undefined,
  preencher: true,
  corPreenchimento: '#93c5fd',
  opacidadePreenchimento: 0.4,
  opacidadeTraco: 1
};

function criarContexto(comBezier = true): { ctx: ContextoFormas2D; chamadas: Array<[string, ...unknown[]]> } {
  const chamadas: Array<[string, ...unknown[]]> = [];
  const reg = (nome: string) => (...args: unknown[]) => { chamadas.push([nome, ...args]); };
  const ctx: ContextoFormas2D = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'round',
    lineCap: 'round',
    globalAlpha: 1,
    setTransform: reg('setTransform'),
    clearRect: reg('clearRect'),
    save: reg('save'),
    restore: reg('restore'),
    rect: reg('rect'),
    clip: reg('clip'),
    beginPath: reg('beginPath'),
    moveTo: reg('moveTo'),
    lineTo: reg('lineTo'),
    closePath: reg('closePath'),
    arc: reg('arc'),
    fill: reg('fill'),
    stroke: reg('stroke'),
    fillRect: reg('fillRect'),
    setLineDash: reg('setLineDash')
  };
  if (comBezier) ctx.bezierCurveTo = reg('bezierCurveTo');
  return { ctx, chamadas };
}

function pintarItem(item: ItemDesenho, comBezier = true) {
  const { ctx, chamadas } = criarContexto(comBezier);
  const pintor = new PintorCanvas2D({
    camada: () => ({ ctx, largura: 800, altura: 600, dpr: 1 }),
    sobreposicao: () => null
  });
  const lista: ListaDesenho = {
    vista: vistaPadrao,
    origem: vistaPadrao.origemPx!,
    camadas: [{
      camadaId: 'c',
      zIndex: 1,
      opacidade: 1,
      itens: [item],
      estatisticas: { total: 1, desenhadas: 1, marcasLOD: 0, clusters: 0, marcadoresDom: 0, avaliacoesLOD: 0 }
    }]
  };
  const est = pintor.desenhar(lista, vistaPadrao);
  return { chamadas, est };
}

describe('PintorCanvas2D: curvas Bézier nativas', () => {
  it('pinta curva aberta com moveTo + bezierCurveTo e apenas traço (sem fill nem closePath)', () => {
    const item: ItemDesenho = {
      camadaId: 'c',
      id: 'aberta',
      forma: 'curva',
      curvaFechada: false,
      geometriaEmPx: [Float64Array.of(110, 220, 130, 210, 150, 230, 170, 220)],
      raioPx: 0,
      estilo: estiloPadrao,
      selecionada: false
    };
    const { chamadas, est } = pintarItem(item, true);
    expect(chamadas.filter(([k]) => k === 'moveTo')).toEqual([['moveTo', 10, 20]]);
    expect(chamadas.filter(([k]) => k === 'bezierCurveTo')).toEqual([['bezierCurveTo', 30, 10, 50, 30, 70, 20]]);
    expect(chamadas.some(([k]) => k === 'closePath')).toBe(false);
    expect(chamadas.some(([k]) => k === 'fill')).toBe(false);
    expect(chamadas.filter(([k]) => k === 'stroke')).toHaveLength(1);
    expect(est).toMatchObject({ itens: 1, preenchimentos: 0, tracos: 1 });
  });

  it('pinta curva fechada com moveTo + bezierCurveTo + closePath, preenchimento e traço', () => {
    const item: ItemDesenho = {
      camadaId: 'c',
      id: 'fechada',
      forma: 'curva',
      curvaFechada: true,
      geometriaEmPx: [Float64Array.of(
        110, 220, 120, 200, 160, 200, 170, 220,
        170, 220, 170, 260, 140, 270, 110, 220
      )],
      raioPx: 0,
      estilo: estiloPadrao,
      selecionada: false
    };
    const { chamadas, est } = pintarItem(item, true);
    expect(chamadas.filter(([k]) => k === 'moveTo')).toEqual([['moveTo', 10, 20]]);
    expect(chamadas.filter(([k]) => k === 'bezierCurveTo')).toEqual([
      ['bezierCurveTo', 20, 0, 60, 0, 70, 20],
      ['bezierCurveTo', 70, 60, 40, 70, 10, 20]
    ]);
    expect(chamadas.filter(([k]) => k === 'closePath')).toHaveLength(1);
    expect(chamadas.filter(([k]) => k === 'fill')).toHaveLength(1);
    expect(chamadas.filter(([k]) => k === 'stroke')).toHaveLength(1);
    expect(est).toMatchObject({ itens: 1, preenchimentos: 1, tracos: 1 });
  });

  it('cai graciosamente para lineTo quando bezierCurveTo não existe no contexto', () => {
    const item: ItemDesenho = {
      camadaId: 'c',
      id: 'fallback',
      forma: 'curva',
      curvaFechada: true,
      geometriaEmPx: [Float64Array.of(
        110, 220, 120, 200, 160, 200, 170, 220,
        170, 220, 170, 260, 140, 270, 110, 220
      )],
      raioPx: 0,
      estilo: estiloPadrao,
      selecionada: false
    };
    const { chamadas, est } = pintarItem(item, false);
    expect(chamadas.some(([k]) => k === 'bezierCurveTo')).toBe(false);
    expect(chamadas.filter(([k]) => k === 'lineTo')).toEqual([
      ['lineTo', 70, 20],
      ['lineTo', 10, 20]
    ]);
    expect(chamadas.filter(([k]) => k === 'closePath')).toHaveLength(1);
    expect(est).toMatchObject({ itens: 1, preenchimentos: 1, tracos: 1 });
  });

  it('ignora segmentos inválidos (curtos ou com NaN/Infinity) sem lançar', () => {
    const item: ItemDesenho = {
      camadaId: 'c',
      id: 'hostil',
      forma: 'curva',
      curvaFechada: false,
      geometriaEmPx: [
        Float64Array.of(10, 20),
        Float64Array.of(110, NaN, 120, 200, 130, 210, 140, 220, 140, 220, 150, 230, 160, 240, 170, 250)
      ],
      raioPx: 0,
      estilo: estiloPadrao,
      selecionada: false
    };
    const { chamadas } = pintarItem(item, true);
    expect(chamadas.filter(([k]) => k === 'bezierCurveTo')).toEqual([
      ['bezierCurveTo', 50, 30, 60, 40, 70, 50]
    ]);
  });
});
