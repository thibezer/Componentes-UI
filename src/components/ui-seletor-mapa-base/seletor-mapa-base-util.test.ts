import { describe, it, expect } from 'vitest';
import { decidirAbertura, lerCentroMiniatura, preencherModeloTile, textoContagem, tileDoPonto, urlMiniatura } from './seletor-mapa-base-util';

describe('seletor-mapa-base-util', () => {
  it('textoContagem', () => {
    expect(textoContagem(1)).toBe('1 opção');
    expect(textoContagem(9)).toBe('9 opções');
    expect(textoContagem(NaN)).toBe('0 opções');
    expect(textoContagem(-3)).toBe('0 opções');
  });

  it('decidirAbertura: baixo se couber, senão o lado com mais espaço', () => {
    expect(decidirAbertura(100, 400, 300)).toBe('baixo');
    expect(decidirAbertura(600, 84, 334)).toBe('cima');
    expect(decidirAbertura(50, 80, 300)).toBe('baixo');
    expect(decidirAbertura(NaN, Infinity, 10)).toBe('baixo');
  });

  it('lerCentroMiniatura rejeita entradas hostis', () => {
    expect(lerCentroMiniatura('-23.7,-53.3')).toEqual({ lat: -23.7, lng: -53.3, zoom: 2 });
    expect(lerCentroMiniatura('-23.7,-53.3,30')).toEqual({ lat: -23.7, lng: -53.3, zoom: 19 });
    for (const v of [null, undefined, '', 'a,b', '1', '1,2,3,4', '91,0', '0,181', '0,0,x']) expect(lerCentroMiniatura(v)).toBeNull();
  });

  it('tileDoPonto: valores conhecidos e limites', () => {
    expect(tileDoPonto(0, 0, 0)).toEqual({ z: 0, x: 0, y: 0 });
    expect(tileDoPonto(0, 0, 2)).toEqual({ z: 2, x: 2, y: 2 });
    expect(tileDoPonto(-23.766, -53.32, 12)).toEqual({ z: 12, x: 1441, y: 2326 });
    expect(tileDoPonto(90, 180, 3)).toEqual({ z: 3, x: 7, y: 0 });
    expect(tileDoPonto(NaN, NaN, NaN)).toEqual({ z: 2, x: 2, y: 2 });
  });

  it('preencherModeloTile/urlMiniatura só aceitam http(s)', () => {
    const t = { z: 1, x: 0, y: 1 };
    expect(preencherModeloTile('https://{s}.t/{z}/{y}/{x}{r}', t)).toBe('https://a.t/1/1/0');
    expect(preencherModeloTile('data:image/png,{z}', t)).toBeNull();
    expect(preencherModeloTile(undefined, t)).toBeNull();
    expect(urlMiniatura({ id: 'a', nome: 'A', thumbnailUrl: 'javascript:x', tileUrl: 'https://t/{z}' }, t)).toBe('https://t/1');
    expect(urlMiniatura(undefined, t)).toBeNull();
  });
});
