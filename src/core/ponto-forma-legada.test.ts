import { describe, expect, expectTypeOf, it } from 'vitest';
import type { BancoPonto, Ponto, PontoBase, PontoSigef, PopupAcaoCAD } from '../gerencigeo-canvas/types';

/** Cópia congelada da forma de `Ponto` ANTES do Lote 4. O app depende dela: o `tsc` quebra se `Ponto` divergir. */
interface PontoLegado {
  id: number | string;
  lat?: number;
  lon?: number;
  tipo_ponto?: string;
  tipo?: string;
  nome_vertice?: string;
  ignorar_poligono?: number;
  ordem_caminhamento?: number;
  confrontante_id?: number;
  nome_confrontante?: string;
  nome_propriedade?: string;
  matricula_id?: number;
  planilha_origem?: string;
  este?: number;
  norte?: number;
  altitude?: number;
  acoes?: PopupAcaoCAD[];
}

/** Cópia congelada de `BancoPonto` antes do Lote 4. */
interface BancoPontoLegado extends PontoLegado {
  codigo_completo?: string;
  este?: number;
  norte?: number;
  altitude?: number;
  metodo_posicionamento?: string;
  tipo_limite?: string;
  confrontante_descritivo?: string;
  matricula_id?: number;
  planilha_origem?: string;
}

describe('Lote 4: Ponto/BancoPonto mantêm exatamente a forma anterior', () => {
  it('Ponto = PontoLegado e BancoPonto = BancoPontoLegado (checado pelo tsc)', () => {
    expectTypeOf<Ponto>().toEqualTypeOf<PontoLegado>();
    expectTypeOf<BancoPonto>().toEqualTypeOf<BancoPontoLegado>();
    expect(true).toBe(true);
  });
  it('PontoBase e PontoSigef são partes de Ponto', () => {
    expectTypeOf<Ponto>().toMatchTypeOf<PontoBase>();
    expectTypeOf<Ponto>().toMatchTypeOf<PontoSigef>();
    expectTypeOf<PontoBase>().not.toHaveProperty('matricula_id');
    expect(true).toBe(true);
  });
  it('literais antigos continuam atribuíveis', () => {
    const p: Ponto = { id: '1', lat: 0, lon: 0, este: 1, norte: 2, tipo_ponto: 'M' };
    const b: BancoPonto = { id: 2, codigo_completo: 'X-M-1', tipo_limite: 'LA1' };
    expect([p.id, b.id]).toEqual(['1', 2]);
  });
});
