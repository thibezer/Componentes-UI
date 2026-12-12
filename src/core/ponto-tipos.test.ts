import { describe, expect, expectTypeOf, it } from 'vitest';
import type { PontoXY, ParNumeros, PontoLatLon } from './ponto';
import type { PontoPx } from '../gerencigeo-canvas/feature_caixa';
import type { PontoMundo } from '../gerencigeo-canvas/feature_lod';
import type { PontoPixel } from '../components/ui-canvas-cad/cad-evento-coordenadas';
import type { Par, LatLonPar } from '../gerencigeo-canvas/feature_types';
import type { XY } from '../gerencigeo-canvas/espaco/espaco_tipos';
import type { PontoCAD } from '../gerencigeo-canvas/types';

/**
 * Prova de compatibilidade estrutural dos tipos duplicados com os tipos base. A checagem é do `tsc`
 * (os `expectTypeOf` não fazem nada em execução): se alguém alterar um tipo antigo, a compilação falha.
 */
describe('tipos antigos têm exatamente a forma dos tipos base', () => {
  it('{ x, y }: PontoPx, PontoMundo, PontoPixel', () => {
    expectTypeOf<PontoPx>().toEqualTypeOf<PontoXY>();
    expectTypeOf<PontoMundo>().toEqualTypeOf<PontoXY>();
    expectTypeOf<PontoPixel>().toEqualTypeOf<PontoXY>();
    expect(true).toBe(true);
  });
  it('[number, number]: Par, LatLonPar, XY', () => {
    expectTypeOf<Par>().toEqualTypeOf<ParNumeros>();
    expectTypeOf<LatLonPar>().toEqualTypeOf<ParNumeros>();
    expectTypeOf<XY>().toEqualTypeOf<ParNumeros>();
    expect(true).toBe(true);
  });
  it('PontoCAD é atribuível a PontoLatLon (tem lat e lon numéricos)', () => {
    expectTypeOf<PontoCAD>().toMatchTypeOf<PontoLatLon>();
    expect(true).toBe(true);
  });
});
