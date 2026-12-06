import { describe, it, expect } from 'vitest';
import { gerarElipse, gerarEstrela, gerarPoligonoRegular } from '../src/gerencigeo-canvas/feature_formas';
import { feicaoNoPonto } from '../src/gerencigeo-canvas/feature_amostra';
import { ESPACO_GEOGRAFICO } from '../src/gerencigeo-canvas/espaco/espaco_geografico';
import type { Feicao, LatLonPar } from '../src/gerencigeo-canvas/feature_types';
import type { Projetor } from '../src/gerencigeo-canvas/feature_caixa';

describe('feature_formas — proteção contra NaN e Infinity', () => {
  const valido: LatLonPar = [-23.5, -46.6];
  const invalidos: LatLonPar[] = [
    [NaN, -46.6],
    [-23.5, NaN],
    [Infinity, -46.6],
    [-23.5, -Infinity],
    [NaN, Infinity],
  ];

  it('gerarElipse retorna null para coordenadas NaN ou Infinity', () => {
    for (const inv of invalidos) {
      expect(gerarElipse(inv, valido)).toBeNull();
      expect(gerarElipse(valido, inv)).toBeNull();
    }
  });

  it('gerarPoligonoRegular retorna null para coordenadas ou lados NaN/Infinity', () => {
    for (const inv of invalidos) {
      expect(gerarPoligonoRegular(inv, valido)).toBeNull();
      expect(gerarPoligonoRegular(valido, inv)).toBeNull();
    }
    expect(gerarPoligonoRegular(valido, [-23.501, -46.599], NaN)).toBeNull();
    expect(gerarPoligonoRegular(valido, [-23.501, -46.599], Infinity)).toBeNull();
  });

  it('gerarEstrela retorna null para coordenadas ou pontas NaN/Infinity', () => {
    for (const inv of invalidos) {
      expect(gerarEstrela(inv, valido)).toBeNull();
      expect(gerarEstrela(valido, inv)).toBeNull();
    }
    expect(gerarEstrela(valido, [-23.501, -46.599], NaN)).toBeNull();
    expect(gerarEstrela(valido, [-23.501, -46.599], Infinity)).toBeNull();
  });
});

describe('feature_amostra — feicaoNoPonto em Circle e Polygon com furo', () => {
  const projetar: Projetor = ([lat, lon]) => ({ x: lon, y: lat });

  it('Circle: respeita o raio exato (dist <= r) conforme contrato de caracterização', () => {
    const centro: LatLonPar = [0, 0];
    const raioMetros = 1000;
    const circulo: Feicao = {
      id: 'circ-1',
      camadaId: 'c1',
      propriedades: {},
      geometria: { tipo: 'Circle', centro, raioMetros },
    };

    const cPx = projetar(centro);
    const bordaPx = projetar(ESPACO_GEOGRAFICO.pontoDeMedidaDoRaio(centro, raioMetros));
    const r = Math.hypot(bordaPx.x - cPx.x, bordaPx.y - cPx.y);
    const tolerancia = 6;

    const dentroDoRaio = { x: cPx.x + r * 0.9, y: cPx.y };
    expect(feicaoNoPonto(dentroDoRaio, [circulo], projetar, tolerancia)).toBe(circulo);

    const foraDoRaio = { x: cPx.x + r + 0.5, y: cPx.y };
    expect(feicaoNoPonto(foraDoRaio, [circulo], projetar, tolerancia)).toBeNull();
  });

  it('Polygon com furo: detecta clique na borda do anel interno dentro da tolerância', () => {
    const poligonoComFuro: Feicao = {
      id: 'poly-furo',
      camadaId: 'c1',
      propriedades: {},
      geometria: {
        tipo: 'Polygon',
        aneis: [
          [
            [0, 0],
            [0, 100],
            [100, 100],
            [100, 0],
          ],
          [
            [20, 20],
            [20, 80],
            [80, 80],
            [80, 20],
          ],
        ],
      },
    };
    const tolerancia = 5;

    // Bem no centro do furo (fora do polígono e longe das bordas) -> null
    expect(feicaoNoPonto({ x: 50, y: 50 }, [poligonoComFuro], projetar, tolerancia)).toBeNull();

    // Dentro do furo, mas dentro da tolerância da borda interna (x=20..80, y=20)
    expect(feicaoNoPonto({ x: 50, y: 23 }, [poligonoComFuro], projetar, tolerancia)).toBe(poligonoComFuro);

    // Dentro do furo e fora da tolerância da borda interna
    expect(feicaoNoPonto({ x: 50, y: 26 }, [poligonoComFuro], projetar, tolerancia)).toBeNull();
  });
});
