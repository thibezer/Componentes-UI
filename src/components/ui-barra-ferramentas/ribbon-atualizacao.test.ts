import { describe, it, expect } from 'vitest';
import { chavesAlteradas, iguaisPorValor, soMudouEstado } from './ribbon-atualizacao';

describe('ribbon-atualizacao — diff do parcial de atualizarItem', () => {
  it('compara filhos e ícone por valor, não por referência', () => {
    const item = { id: 'a', rotulo: 'A', icone: 'x', filhos: [{ id: 'f', rotulo: 'F' }] };
    expect(chavesAlteradas(item, { rotulo: 'A', icone: 'x', filhos: [{ id: 'f', rotulo: 'F' }] })).toEqual([]);
    expect(chavesAlteradas(item, { filhos: [{ id: 'f', rotulo: 'G' }] })).toEqual(['filhos']);
    expect(chavesAlteradas(item, { disabled: true, rotulo: 'A' })).toEqual(['disabled']);
  });

  it('ausente e undefined são iguais; NaN é igual a NaN', () => {
    expect(chavesAlteradas({ id: 'a' }, { disabled: undefined })).toEqual([]);
    expect(iguaisPorValor({ a: 1 }, { a: 1, b: undefined })).toBe(true);
    expect(iguaisPorValor(NaN, NaN)).toBe(true);
    expect(iguaisPorValor([1], { 0: 1 })).toBe(false);
  });

  it('entradas hostis não quebram (null, ciclos, profundidade)', () => {
    expect(chavesAlteradas({ id: 'a' }, null)).toEqual([]);
    expect(chavesAlteradas({ id: 'a' }, 'x' as unknown as object)).toEqual([]);
    const ciclo: Record<string, unknown> = {};
    ciclo.eu = ciclo;
    const outro: Record<string, unknown> = {};
    outro.eu = outro;
    expect(() => iguaisPorValor(ciclo, outro)).not.toThrow();
  });

  it('soMudouEstado só aceita ativo/disabled', () => {
    expect(soMudouEstado(['ativo', 'disabled'])).toBe(true);
    expect(soMudouEstado([])).toBe(true);
    expect(soMudouEstado(['disabled', 'rotulo'])).toBe(false);
  });
});
