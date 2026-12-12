import { describe, expect, it } from 'vitest';
import { ehCoordenadaPlotavel, ehLatLonValido, ehPontoPlotavel, ehNumeroFinito, ehPar, lerPar, normalizarPonto, paraNumeroFinito } from './ponto';

describe('ehNumeroFinito', () => {
  it('aceita números finitos, inclusive 0 e negativos', () => {
    expect(ehNumeroFinito(0)).toBe(true);
    expect(ehNumeroFinito(-0)).toBe(true);
    expect(ehNumeroFinito(-15.78)).toBe(true);
  });
  it('rejeita NaN, Infinity e não-números', () => {
    for (const v of [NaN, Infinity, -Infinity, '1', null, undefined, {}, [], true]) expect(ehNumeroFinito(v)).toBe(false);
  });
});

describe('paraNumeroFinito', () => {
  it('converte número e string numérica, preservando 0', () => {
    expect(paraNumeroFinito(0)).toBe(0);
    expect(paraNumeroFinito('0')).toBe(0);
    expect(paraNumeroFinito(' -47.9 ')).toBe(-47.9);
  });
  it('devolve null para vazio, texto, NaN, Infinity e tipos errados', () => {
    for (const v of ['', '  ', 'abc', 'NaN', 'Infinity', NaN, Infinity, null, undefined, {}, [], true]) expect(paraNumeroFinito(v)).toBeNull();
  });
});

describe('ehPar / lerPar', () => {
  it('par [a, b] finito é válido; zero conta', () => {
    expect(ehPar([0, 0])).toBe(true);
    expect(ehPar([-15.7, -47.9])).toBe(true);
  });
  it('rejeita tamanho errado, NaN, null e não-array', () => {
    for (const v of [[], [1], [1, 2, 3], [NaN, 1], [1, Infinity], null, undefined, 'ab', { 0: 1, 1: 2 }]) expect(ehPar(v)).toBe(false);
  });
  it('lerPar aceita posição GeoJSON com altitude (3 itens) e devolve só os 2 primeiros', () => {
    expect(lerPar([1, 2, 300])).toEqual([1, 2]);
    expect(lerPar([1, NaN, 3])).toBeNull();
    expect(lerPar([1])).toBeNull();
  });
});

describe('ehLatLonValido', () => {
  it('limites geográficos, com 0,0 válido', () => {
    expect(ehLatLonValido(0, 0)).toBe(true);
    expect(ehLatLonValido(90, 180)).toBe(true);
    expect(ehLatLonValido(-90, -180)).toBe(true);
  });
  it('rejeita fora de faixa e não finitos', () => {
    expect(ehLatLonValido(90.0001, 0)).toBe(false);
    expect(ehLatLonValido(0, 180.0001)).toBe(false);
    expect(ehLatLonValido(NaN, 0)).toBe(false);
    expect(ehLatLonValido(0, Infinity)).toBe(false);
  });
});

describe('normalizarPonto', () => {
  it('objeto com lat/lon', () => {
    expect(normalizarPonto({ lat: -15.7, lon: -47.9 })).toEqual({ lat: -15.7, lon: -47.9 });
  });
  it('objeto com lat/lng (Leaflet)', () => {
    expect(normalizarPonto({ lat: -15.7, lng: -47.9 })).toEqual({ lat: -15.7, lon: -47.9 });
  });
  it('mesma precedência do app: lon vence lng quando ambos existem', () => {
    expect(normalizarPonto({ lat: 1, lon: 2, lng: 3 })).toEqual({ lat: 1, lon: 2 });
  });
  it('lng é usado quando lon é inválido ou ausente (null/undefined)', () => {
    expect(normalizarPonto({ lat: 1, lon: null, lng: 3 })).toEqual({ lat: 1, lon: 3 });
    expect(normalizarPonto({ lat: 1, lon: undefined, lng: 3 })).toEqual({ lat: 1, lon: 3 });
  });
  it('coordenada 0 é válida (regressão: `!lat || !lon` descartava)', () => {
    expect(normalizarPonto({ lat: 0, lon: 0 })).toEqual({ lat: 0, lon: 0 });
    expect(normalizarPonto([0, 0])).toEqual({ lat: 0, lon: 0 });
  });
  it('strings numéricas do backend são convertidas', () => {
    expect(normalizarPonto({ lat: '-15.7', lon: '-47.9' })).toEqual({ lat: -15.7, lon: -47.9 });
  });
  it('par [lat, lon] vira objeto, sem inverter', () => {
    expect(normalizarPonto([-15.7, -47.9])).toEqual({ lat: -15.7, lon: -47.9 });
  });
  it('entradas hostis devolvem null e nunca lançam', () => {
    const hostil = {
      get lat(): number { throw new Error('boom'); },
      lon: 1,
    };
    for (const v of [null, undefined, 0, 'x', NaN, [], [1], {}, { lat: 1 }, { lon: 1 }, { lat: NaN, lon: 1 }, { lat: 1, lon: Infinity }, hostil]) {
      expect(() => normalizarPonto(v)).not.toThrow();
      expect(normalizarPonto(v)).toBeNull();
    }
  });
  it('não muta a entrada', () => {
    const e = Object.freeze({ lat: 1, lng: 2 });
    expect(normalizarPonto(e)).toEqual({ lat: 1, lon: 2 });
  });
});

describe('ehCoordenadaPlotavel (Lote 5a: congela o comportamento antigo, só rejeita ±Infinity)', () => {
  /** Expressão que o kit usava nos 4 pontos de plotagem (mapa_linhas, mapa_marcadores, vector_lines_builder). */
  const legado = (lat: unknown, lon: unknown): boolean =>
    !!((lat as number) && (lon as number) && (lat as number) !== 0 && (lon as number) !== 0);

  const valores: unknown[] = [
    -24.17, -23.44, -53.88, -53.25, 0.0001, -0.0001, 90, -90, 180, -180, 91, 999.9, 1e308,
    0, -0, NaN, null, undefined, '', ' ', '-23.5', '0', 'abc', 'NaN', true, false, {}, [], [1],
  ];

  it('para todo par de valores NÃO infinitos, devolve exatamente o mesmo que o código antigo', () => {
    for (const lat of valores) for (const lon of valores) {
      expect(ehCoordenadaPlotavel(lat, lon), `lat=${String(lat)} lon=${String(lon)}`).toBe(legado(lat, lon));
    }
  });
  it('mantém 0 = sem coordenada (null do BD vira 0 no app)', () => {
    expect(ehCoordenadaPlotavel(0, -50)).toBe(false);
    expect(ehCoordenadaPlotavel(-23, 0)).toBe(false);
    expect(ehCoordenadaPlotavel(0, 0)).toBe(false);
    expect(ehCoordenadaPlotavel(null, null)).toBe(false);
    expect(ehCoordenadaPlotavel(undefined, -50)).toBe(false);
    expect(ehCoordenadaPlotavel('', '')).toBe(false);
  });
  it('strings numéricas continuam aceitas', () => {
    expect(ehCoordenadaPlotavel('-23.5', '-53.1')).toBe(true);
  });
  it('ÚNICA mudança: ±Infinity passa a ser rejeitado', () => {
    for (const inf of [Infinity, -Infinity]) {
      expect(legado(inf, -50)).toBe(true); // hoje passava
      expect(ehCoordenadaPlotavel(inf, -50)).toBe(false);
      expect(ehCoordenadaPlotavel(-23, inf)).toBe(false);
    }
  });
  it('não faz checagem de faixa (opção B recusada pelo app)', () => {
    expect(ehCoordenadaPlotavel(91, 181)).toBe(true);
  });
  it('lat/lon válidos de verdade continuam plotáveis', () => {
    expect(ehCoordenadaPlotavel(-23.8, -53.5)).toBe(true);
  });
});

describe('ehPontoPlotavel (type guard do mesmo critério)', () => {
  it('acompanha ehCoordenadaPlotavel e estreita os tipos', () => {
    const p: { lat?: number; lon?: number } = { lat: -23.8, lon: -53.5 };
    if (ehPontoPlotavel(p)) expect(p.lat.toFixed(1)).toBe('-23.8');
    else throw new Error('deveria ser plotável');
    expect(ehPontoPlotavel({ lat: 0, lon: -53 })).toBe(false);
    expect(ehPontoPlotavel({ lat: undefined, lon: -53 })).toBe(false);
    expect(ehPontoPlotavel({ lat: Infinity, lon: -53 })).toBe(false);
  });
});
