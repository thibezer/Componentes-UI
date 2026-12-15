import { describe, it, expect, afterEach } from 'vitest';
import '../src/canvas';
import type { UICanvasCAD } from '../src/components/ui-canvas-cad';
import { ESPACO_PLANO } from '../src/gerencigeo-canvas/espaco/espaco_plano';
import { latLonParaUtmExato, utmParaLatLon } from '../src/gerencigeo-canvas/espaco/utm';
import { offsetParalelo } from '../src/gerencigeo-canvas/feature_algoritmos';
import { ladoEDistancia, previaOffset } from '../src/gerencigeo-canvas/feature_offset';
import { offsetPlano, ladoEDistanciaPlano } from '../src/gerencigeo-canvas/feature_offset_plano';
import { offsetElipsoide, geodesicoParaEcef, ecefParaGeodesico } from '../src/gerencigeo-canvas/feature_offset_elipsoide';
import { amostrarCurva } from '../src/gerencigeo-canvas/feature_curvas';
import { distanciaMetros } from '../src/gerencigeo-canvas/feature_metricas';
import type { GeometriaFeicao, LatLonPar, NoCurva } from '../src/gerencigeo-canvas/feature_types';

afterEach(() => { document.body.innerHTML = ''; });

describe('separação offset plano e elipsoide', () => {
  it('conversão UTM direta e inversa tem precisão submilimétrica nos fusos brasileiros', () => {
    const pontos: Array<[number, number, number]> = [
      [-9.975, -67.824, 19],   // Rio Branco (19S)
      [-22.221, -54.805, 21],  // Dourados (21S)
      [-23.766, -53.325, 22],  // Umuarama (22S)
      [-24.000, -51.000, 22],  // Meridiano central 22S
      [-22.906, -43.172, 23],  // Rio de Janeiro (23S)
      [-8.054, -34.881, 25],   // Recife (25S)
    ];
    for (const [lat, lon, fuso] of pontos) {
      const utm = latLonParaUtmExato(lat, lon, fuso)!;
      const volta = utmParaLatLon(utm.este, utm.norte, utm.fuso, utm.hemisferio)!;
      expect(distanciaMetros([lat, lon], volta)).toBeLessThan(1e-4);
    }
  });

  it('conversão geodésica <-> ECEF (GRS80) faz ida e volta exata', () => {
    const [x, y, z] = geodesicoParaEcef(-23.766, -53.325, 450);
    const [lat, lon, alt] = ecefParaGeodesico(x, y, z);
    expect(lat).toBeCloseTo(-23.766, 10);
    expect(lon).toBeCloseTo(-53.325, 10);
    expect(alt).toBeCloseTo(450, 6);
  });

  it('modo plano (UTM) calcula exatamente no plano cartesiano (este, norte) e difere do elipsoide pelo fator de escala', () => {
    // No meridiano central (-51°), fator de escala k0 = 0.9996 => 100 m UTM = 100,04 m no terreno
    const p1Utm = latLonParaUtmExato(-24.0, -51.0, 22)!;
    const p2LatLon = utmParaLatLon(p1Utm.este + 200, p1Utm.norte, 22, 'S')!;
    const linha: GeometriaFeicao = { tipo: 'LineString', coordenadas: [[-24.0, -51.0], p2LatLon] };

    const rPlano = offsetParalelo(linha, 100, 'esquerda', { modo: 'plano', fusoUtm: 22 })!;
    const rElip = offsetParalelo(linha, 100, 'esquerda', { modo: 'elipsoide' })!;
    expect(rPlano.tipo).toBe('LineString');
    expect(rElip.tipo).toBe('LineString');
    if (rPlano.tipo !== 'LineString' || rElip.tipo !== 'LineString') throw new Error('tipo');

    const uPlano0 = latLonParaUtmExato(rPlano.coordenadas[0][0], rPlano.coordenadas[0][1], 22)!;
    expect(uPlano0.este - p1Utm.este).toBeCloseTo(0, 3);
    expect(uPlano0.norte - p1Utm.norte).toBeCloseTo(100, 3); // exato no plano UTM (< 0,1 mm)

    // No elipsoide: 100 m reais no terreno (~99,96 m no grid UTM, ~4 cm de diferença)
    expect(distanciaMetros([-24.0, -51.0], rElip.coordenadas[0])).toBeCloseTo(100, 3);
    const uElip0 = latLonParaUtmExato(rElip.coordenadas[0][0], rElip.coordenadas[0][1], 22)!;
    expect(Math.abs(uPlano0.norte - uElip0.norte)).toBeGreaterThan(0.035);
    expect(Math.abs(uPlano0.norte - uElip0.norte)).toBeLessThan(0.045);
  });

  it('modo plano com ESPACO_PLANO (2D puro em mm) não usa conversão geográfica', () => {
    const g: GeometriaFeicao = { tipo: 'LineString', coordenadas: [[10, 20], [110, 20], [110, 120]] };
    const r = offsetPlano(g, 5, 'direita', { espaco: ESPACO_PLANO })!;
    expect(r.tipo).toBe('LineString');
    if (r.tipo !== 'LineString') throw new Error('tipo');
    expect(r.coordenadas[0][0]).toBeCloseTo(10, 6);
    expect(r.coordenadas[0][1]).toBeCloseTo(15, 6);
    expect(r.coordenadas[1][0]).toBeCloseTo(115, 6);
    expect(r.coordenadas[1][1]).toBeCloseTo(15, 6);
    expect(ladoEDistanciaPlano(g, [50, 24], { espaco: ESPACO_PLANO })).toEqual({ lado: 'esquerda', distancia: 4 });
  });

  it('ladoEDistancia e previaOffset respeitam o modo escolhido (plano vs elipsoide)', () => {
    const p1 = [-24.0, -51.0] as LatLonPar;
    const u1 = latLonParaUtmExato(p1[0], p1[1], 22)!;
    const p2 = utmParaLatLon(u1.este + 200, u1.norte, 22, 'S')!;
    const cursor = utmParaLatLon(u1.este + 100, u1.norte + 100, 22, 'S')!;
    const g: GeometriaFeicao = { tipo: 'LineString', coordenadas: [p1, p2] };

    const lePlano = ladoEDistancia(g, cursor, { modo: 'plano', fusoUtm: 22 })!;
    const leElip = ladoEDistancia(g, cursor, { modo: 'elipsoide' })!;
    expect(lePlano.lado).toBe('esquerda');
    expect(lePlano.distancia).toBeCloseTo(100, 4);
    expect(leElip.distancia).toBeCloseTo(100 / 0.9996, 2);

    const pv = previaOffset(g, cursor, null, { modo: 'plano', fusoUtm: 22 })!;
    expect(pv.distancia).toBeCloseTo(100, 4);
  });

  it('elipsoide SGL considera altitudeM quando informada', () => {
    const p1: LatLonPar = [-24.0, -51.0];
    const p2: LatLonPar = [-24.0, -50.998];
    const g: GeometriaFeicao = { tipo: 'LineString', coordenadas: [p1, p2] };
    const r0 = offsetElipsoide(g, 1000, 'esquerda', { altitudeM: 0 })!;
    const r1000 = offsetElipsoide(g, 1000, 'esquerda', { altitudeM: 1000 })!;
    if (r0.tipo !== 'LineString' || r1000.tipo !== 'LineString') throw new Error('tipo');
    // 1000 m acima do elipsoide reduz o arco em ~1000 / 6378137 ≈ 0,0157% (~15,7 cm em 1 km)
    const d = distanciaMetros(r0.coordenadas[0], r1000.coordenadas[0]);
    expect(d).toBeGreaterThan(0.10);
    expect(d).toBeLessThan(0.20);
  });

  it('elipsoide SGL usa a altitude de cada vértice de referência (Manual SIGEF 3.3)', () => {
    const p1: LatLonPar = [-24.0, -51.0];
    const p2: LatLonPar = [-24.0, -50.998];
    const g: GeometriaFeicao = { tipo: 'LineString', coordenadas: [p1, p2] };
    const igual = offsetElipsoide(g, 30, 'esquerda', { altitudeM: 500 })!;
    const refsIguais = offsetElipsoide(g, 30, 'esquerda', { referenciasAltitude: [[p1[0], p1[1], 500], [p2[0], p2[1], 500]] })!;
    const mista = offsetElipsoide(g, 30, 'esquerda', { referenciasAltitude: [[p1[0], p1[1], 0], [p2[0], p2[1], 1000]] })!;
    const media = offsetElipsoide(g, 30, 'esquerda', { referenciasAltitude: [[p1[0], p1[1], 500], [p2[0], p2[1], 500]] })!;
    if (igual.tipo !== 'LineString' || refsIguais.tipo !== 'LineString' || mista.tipo !== 'LineString' || media.tipo !== 'LineString') throw new Error('tipo');
    // referências iguais equivalem à altitude única
    expect(distanciaMetros(igual.coordenadas[0], refsIguais.coordenadas[0])).toBeLessThan(1e-6);
    // altitudes diferentes por vértice mudam a origem do SGL e o resultado, sem quebrar a geometria
    expect(mista.coordenadas.length).toBe(2);
    expect(distanciaMetros(mista.coordenadas[0], media.coordenadas[0])).toBeLessThan(0.05);
  });

  it('referências de altitude sem coincidência caem na média; sem referências, em altitudeM', () => {
    const p1: LatLonPar = [-24.0, -51.0];
    const p2: LatLonPar = [-24.0, -50.998];
    const g: GeometriaFeicao = { tipo: 'LineString', coordenadas: [p1, p2] };
    const ref = offsetElipsoide(g, 30, 'esquerda', { referenciasAltitude: [[-10, -10, 700]] })!;
    const alt = offsetElipsoide(g, 30, 'esquerda', { altitudeM: 700 })!;
    const vazia = offsetElipsoide(g, 30, 'esquerda', { altitudeM: 700, referenciasAltitude: [] })!;
    if (ref.tipo !== 'LineString' || alt.tipo !== 'LineString' || vazia.tipo !== 'LineString') throw new Error('tipo');
    expect(distanciaMetros(ref.coordenadas[0], alt.coordenadas[0])).toBeLessThan(1e-6);
    expect(distanciaMetros(vazia.coordenadas[0], alt.coordenadas[0])).toBeLessThan(1e-6);
  });

  it('polígono côncavo que se cruza (U afunilado / ampulheta) retorna null em vez de formar laço', () => {
    const u1 = latLonParaUtmExato(-23.766, -53.325, 22)!;
    const utm = (dx: number, dy: number): LatLonPar => utmParaLatLon(u1.este + dx, u1.norte + dy, 22, 'S')!;
    const trapU: LatLonPar[] = [[0, 0], [60, 0], [60, 50], [35, 50], [45, 15], [15, 15], [25, 50], [0, 50]]
      .map(([x, y]) => utm(x, y));
    const ampulheta: LatLonPar[] = [[0, 0], [40, 0], [40, 20], [24, 30], [40, 40], [40, 60], [0, 60], [0, 40], [16, 30], [0, 20]]
      .map(([x, y]) => utm(x, y));

    expect(offsetPlano({ tipo: 'Polygon', aneis: [trapU] }, 8, 'direita', { fusoUtm: 22 })).toBeNull();
    expect(offsetElipsoide({ tipo: 'Polygon', aneis: [ampulheta] }, 10, 'esquerda')).toBeNull();
  });

  it('curva mista com quina viva (formato D) funciona também para fora sem distorcer', () => {
    const C: LatLonPar = [-23.766, -53.325];
    const u0 = latLonParaUtmExato(C[0], C[1], 22)!;
    const xy = (x: number, y: number): LatLonPar => utmParaLatLon(u0.este + x, u0.norte + y, 22, 'S')!;
    const nos: NoCurva[] = [
      { ponto: xy(-100, 0), entrada: xy(-100, 55.228) },
      { ponto: xy(100, 0), saida: xy(100, 55.228) },
      { ponto: xy(0, 100), entrada: xy(55.228, 100), saida: xy(-55.228, 100) }
    ];
    const g: GeometriaFeicao = { tipo: 'Polygon', aneis: [amostrarCurva(nos, true)], curva: nos };

    for (const modo of ['elipsoide', 'plano'] as const) {
      const fora = offsetParalelo(g, 10, 'direita', { modo, fusoUtm: 22 });
      expect(fora).not.toBeNull();
      if (!fora || fora.tipo !== 'Polygon') throw new Error('tipo');
      expect(fora.curva).toBeDefined();
      const amostra = amostrarCurva(fora.curva!, true, 16);
      // Todos os pontos do contorno externo devem estar a pelo menos ~10 m do centro/borda interna (sem puxar para dentro)
      const maxX = Math.max(...amostra.map((p) => latLonParaUtmExato(p[0], p[1], 22)!.este - u0.este));
      expect(maxX).toBeCloseTo(110, 0);
    }
  });

  it('<ui-canvas-cad> permite ao app consumidor escolher modo-offset ("plano" vs "elipsoide")', () => {
    const el = document.createElement('ui-canvas-cad') as UICanvasCAD;
    el.setAttribute('zona-projecao', '22');
    el.setAttribute('modo-offset', 'plano');
    document.body.appendChild(el);
    expect(el.modoOffset).toBe('plano');

    const p1Utm = latLonParaUtmExato(-24.0, -51.0, 22)!;
    const p2 = utmParaLatLon(p1Utm.este + 200, p1Utm.norte, 22, 'S')!;
    el.definirFeicoes('c', [{ id: 'l1', geometria: { tipo: 'LineString', coordenadas: [[-24.0, -51.0], p2] } }]);

    const criadaPlano = el.offsetFeicao('c', 'l1', 100, 'esquerda', { id: 'l1-plano' })!;
    expect(criadaPlano).not.toBeNull();
    if (criadaPlano.geometria.tipo !== 'LineString') throw new Error('tipo');
    const uPlano = latLonParaUtmExato(criadaPlano.geometria.coordenadas[0][0], criadaPlano.geometria.coordenadas[0][1], 22)!;
    expect(uPlano.norte - p1Utm.norte).toBeCloseTo(100, 3);

    el.modoOffset = 'elipsoide';
    expect(el.getAttribute('modo-offset')).toBe('elipsoide');
    const criadaElip = el.offsetFeicao('c', 'l1', 100, 'esquerda', { id: 'l1-elip' })!;
    expect(criadaElip).not.toBeNull();
    if (criadaElip.geometria.tipo !== 'LineString') throw new Error('tipo');
    expect(distanciaMetros([-24.0, -51.0], criadaElip.geometria.coordenadas[0])).toBeCloseTo(100, 3);
  });
});
