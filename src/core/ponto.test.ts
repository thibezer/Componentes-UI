import { describe, expect, it } from 'vitest';
import { ehLatLonValido, ehNumeroFinito, ehPar, lerPar, normalizarPonto, paraNumeroFinito } from './ponto';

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
