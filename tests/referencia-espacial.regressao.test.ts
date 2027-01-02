/**
 * Regressão dos sistemas de referência (Camada C do AGENTS.md): fuso do HUD UTM, métricas do <ui-camadas> no
 * elipsoide e leitura de coordenadas em texto. Cada caso falhava antes da correção.
 */
import { describe, it, expect } from 'vitest';
import '../src/components/ui-canvas-cad';
import { lerFusoUtm, textosHudCoordenadas } from '../src/components/ui-canvas-cad/cad-hud-coordenadas';
import { sincronizarAtributoCAD } from '../src/components/ui-canvas-cad/cad-atributos-sync';
import { calcularAreaPoligono, calcularDistanciaPontos, calcularComprimentoLinha } from '../src/components/ui-camadas/camadas-metricas';
import { areaMetros2, distanciaMetros } from '../src/gerencigeo-canvas/feature_metricas';
import { parseCoordenada } from '../src/gerencigeo-canvas/utils';
import { dmsParaDd } from '../src/gerencigeo-canvas/feature_algoritmos';
import type { LatLonPar } from '../src/gerencigeo-canvas/feature_types';

describe('HUD UTM: fuso', () => {
  it('sem fuso declarado usa o fuso natural do cursor (antes: 22 fixo, E = 1.865.510 em Salvador)', () => {
    const t = textosHudCoordenadas(-12.97, -38.5)!;
    expect(t.fuso).toBe('24S');
    expect(t.utm).toBe('E: 554.227,81 m | N: 8.566.128,75 m');
    expect(t.geo).toBe('Lat: -12.970000° Lon: -38.500000°');
  });

  it('com fuso declarado converte nele', () => {
    expect(textosHudCoordenadas(-12.97, -38.5, 24)!.fuso).toBe('24S');
    expect(textosHudCoordenadas(-23.5, -46.6, 23)!.fuso).toBe('23S');
    expect(textosHudCoordenadas(-23.5, -46.6, 22)!.fuso).toBe('22S');
  });

  it('fora da faixa UTM (|lat| > 84) mostra traço e mantém lat/lon; não finito devolve null', () => {
    const t = textosHudCoordenadas(85, 10)!;
    expect(t.utm).toBe('E: — | N: —');
    expect(t.fuso).toBe('—');
    expect(t.geo).toContain('85.000000');
    expect(textosHudCoordenadas(NaN, 0)).toBeNull();
    expect(textosHudCoordenadas(0, Infinity)).toBeNull();
  });

  it('lerFusoUtm aceita só inteiros de 1 a 60', () => {
    expect(lerFusoUtm('22')).toBe(22);
    expect(lerFusoUtm('22S')).toBe(22);
    expect(lerFusoUtm(' 60 ')).toBe(60);
    expect(lerFusoUtm(23)).toBe(23);
    expect(lerFusoUtm(23.9)).toBe(23);
    for (const v of ['0', '61', '99', '-3', 'x', '', null, undefined, NaN, Infinity, {}, 0, 61]) expect(lerFusoUtm(v)).toBeNull();
  });

  it('atributo zona-projecao acima de 60 é ignorado', () => {
    const chamadas: Array<number | undefined> = [];
    const host = document.createElement('div') as any;
    const controller = { zonaProjecao: 22, context: { zonaProjecao: 22 } } as any;
    const ctx = {
      host, controller, mapContainer: null, broadcastConfig: { conectar: () => undefined } as any,
      setLayerOpacity: () => undefined, setLayerScaleMode: () => undefined,
      atualizarZonaProjecao: (z: number | undefined) => { chamadas.push(z); }
    };
    sincronizarAtributoCAD(ctx, 'zona-projecao', null as any, '99');
    sincronizarAtributoCAD(ctx, 'fuso', null as any, '61');
    expect(chamadas).toEqual([]);
    expect(controller.zonaProjecao).toBe(22);
  });

  it('o componente sem fuso declarado mantém o padrão público 22 e ignora fuso inválido', () => {
    const el = document.createElement('ui-canvas-cad') as any;
    expect(el.zonaProjecao).toBe(22);
    el.zonaProjecao = 99;
    expect(el.zonaProjecao).toBe(22);
    expect(el.hasAttribute('zona-projecao')).toBe(false);
  });
});

describe('<ui-camadas>: métricas no elipsoide GRS80', () => {
  const quadrado: LatLonPar[] = [[-20, -50], [-20, -49.9], [-19.9, -49.9], [-19.9, -50]];

  it('área igual à do núcleo (antes: esfera de raio a, +0,5%)', () => {
    const nucleo = areaMetros2([quadrado]);
    expect(calcularAreaPoligono(quadrado) / nucleo).toBeCloseTo(1, 9);
    expect(calcularAreaPoligono([quadrado]) / nucleo).toBeCloseTo(1, 9);
  });

  it('distância e comprimento iguais aos do núcleo (antes: +0,56% no sentido N-S)', () => {
    const a: LatLonPar = [-20, -50];
    const b: LatLonPar = [-20.009, -50];
    expect(calcularDistanciaPontos(a, b)).toBeCloseTo(distanciaMetros(a, b), 6);
    expect(calcularComprimentoLinha([a, b, [-20.009, -50.01]])).toBeCloseTo(distanciaMetros(a, b) + distanciaMetros(b, [-20.009, -50.01]), 6);
  });

  it('anel em GeoJSON [lon, lat] sem ambiguidade (|lon| > 90) é reconhecido (antes: área 32% menor)', () => {
    const lonLat = [[-100, 40], [-99.99, 40], [-99.99, 40.01], [-100, 40.01]];
    const latLon: LatLonPar[] = [[40, -100], [40, -99.99], [40.01, -99.99], [40.01, -100]];
    expect(calcularAreaPoligono(lonLat) / areaMetros2([latLon])).toBeCloseTo(1, 9);
    expect(calcularDistanciaPontos([-100, 40], [-99.99, 40])).toBeCloseTo(distanciaMetros([40, -100], [40, -99.99]), 6);
  });

  it('entradas hostis continuam sem lançar', () => {
    expect(calcularAreaPoligono(null)).toBe(0);
    expect(calcularAreaPoligono([[1, 2]])).toBe(0);
    expect(calcularDistanciaPontos([NaN, 0], [0, 0])).toBe(0);
    expect(calcularComprimentoLinha('x')).toBe(0);
  });
});

describe('parseCoordenada: texto', () => {
  it('DMS vira decimal em vez de ser cortado no grau (antes: -23°45\'30" virava -23, ~84 km)', () => {
    const c = parseCoordenada('-23°45\'30"', '46°37\'59,88"O')!;
    expect(c.lat).toBeCloseTo(-23.758333, 6);
    expect(c.lon).toBeCloseTo(-46.633300, 6);
    expect(parseCoordenada('23 45 30 S', '-46.5')!.lat).toBeCloseTo(-23.758333, 6);
  });

  it('texto que não é número nem DMS é recusado (antes: "-23.456,7" virava -23.456)', () => {
    expect(parseCoordenada('-23.456,7', '-46')).toBeNull();
    expect(parseCoordenada('-23abc', '-46')).toBeNull();
    expect(parseCoordenada('1.234.5', '-46')).toBeNull();
    expect(parseCoordenada(Infinity, -46)).toBeNull();
  });

  it('decimal com vírgula ou ponto continua aceito', () => {
    expect(parseCoordenada('-23,766100', '-53,320400')).toEqual({ lat: -23.7661, lon: -53.3204 });
    expect(parseCoordenada(' -23.5 ', '-46')).toEqual({ lat: -23.5, lon: -46 });
    expect(parseCoordenada(-23.5, '+46')).toEqual({ lat: -23.5, lon: 46 });
  });
});

describe('dmsParaDd: estrito', () => {
  it('decimal só no último componente e graus até 180', () => {
    expect(dmsParaDd('-23.456.7')).toBeNull();
    expect(dmsParaDd('23.5 30')).toBeNull();
    expect(dmsParaDd('200 0 0')).toBeNull();
    expect(dmsParaDd('23 30.5')).toBeCloseTo(23.508333, 6);
    expect(dmsParaDd('180')).toBe(180);
  });
});
