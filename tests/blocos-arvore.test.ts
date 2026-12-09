import { describe, it, expect } from 'vitest';
import { agruparPorBlocos, type LeitorFeicao } from '../src/gerencigeo-canvas/blocos/arvore';

interface F { id: string; camadaId: string; propriedades?: Record<string, unknown> }
const leitor: LeitorFeicao<F> = { id: (f) => f.id, camada: (f) => f.camadaId, propriedades: (f) => f.propriedades };

const marca = (grupo: string, tipo: string, papel: string): Record<string, unknown> => ({ grupo_id: grupo, grupo_tipo: tipo, grupo_papel: papel, grupo_versao: 1 });
const mestre = (id: string, camada: string, grupo: string, tipo = 'arvore'): F => ({ id, camadaId: camada, propriedades: marca(grupo, tipo, 'mestre') });
const membro = (id: string, camada: string, grupo: string, tipo = 'arvore'): F => ({ id, camadaId: camada, propriedades: marca(grupo, tipo, 'copa') });
const comum = (id: string, camada: string): F => ({ id, camadaId: camada });
const registrados = (...t: string[]) => (tipo: string) => t.includes(tipo);

describe('agruparPorBlocos (L2)', () => {
  it('agrupa mestre e membros da mesma camada em UM item, preservando a ordem', () => {
    const fs = [comum('a', 'veg'), mestre('m', 'veg', 'g1'), membro('c', 'veg', 'g1'), membro('g', 'veg', 'g1'), comum('b', 'veg')];
    const r = agruparPorBlocos(fs, leitor, registrados('arvore'));
    const itens = r.porCamada.get('veg')!;
    expect(itens.map((i) => (i.tipo === 'bloco' ? `bloco:${i.bloco.mestre.id}` : i.feicao.id))).toEqual(['a', 'bloco:m', 'b']);
    const bloco = itens[1];
    expect(bloco.tipo === 'bloco' && bloco.membros.map((x) => x.id)).toEqual(['c', 'g']);
    expect(r.totalBlocos).toBe(1);
    expect(r.resumoPorCamada.get('veg')).toEqual({ itens: 3, blocos: 1, feicoes: 5 });
  });

  it('membro em outra camada continua na camada dele, marcado, e conta em foraDaCamada', () => {
    const fs = [mestre('m', 'veg', 'g1'), membro('c', 'veg', 'g1'), membro('s', 'sombras', 'g1')];
    const r = agruparPorBlocos(fs, leitor, registrados('arvore'));
    expect(r.blocos.get('g1')!.foraDaCamada).toBe(1);
    expect(r.blocos.get('g1')!.membros).toHaveLength(2);
    const sombras = r.porCamada.get('sombras')!;
    expect(sombras).toHaveLength(1);
    expect(sombras[0]).toMatchObject({ tipo: 'feicao', blocoId: 'g1' });
    expect(r.porCamada.get('veg')).toHaveLength(1);
    expect(r.grupoDe.get('s')).toBe('g1');
  });

  it('tipo não registrado, grupo sem mestre e mestre repetido viram feições comuns', () => {
    const fs = [
      mestre('m1', 'c', 'g1', 'legado'), membro('x1', 'c', 'g1', 'legado'),
      membro('o1', 'c', 'g2'),
      mestre('m3', 'c', 'g3'), mestre('m3b', 'c', 'g3'), membro('x3', 'c', 'g3')
    ];
    const r = agruparPorBlocos(fs, leitor, registrados('arvore'));
    const ids = r.porCamada.get('c')!.map((i) => (i.tipo === 'bloco' ? `bloco:${i.bloco.mestre.id}` : i.feicao.id));
    expect(ids).toEqual(['m1', 'x1', 'o1', 'bloco:m3', 'm3b']);
    expect(r.totalBlocos).toBe(1);
  });

  it('sem registros não agrupa nada', () => {
    const r = agruparPorBlocos([mestre('m', 'c', 'g'), membro('x', 'c', 'g')], leitor, registrados());
    expect(r.totalBlocos).toBe(0);
    expect(r.porCamada.get('c')).toHaveLength(2);
  });

  it('entradas hostis (null, sem id, propriedades inválidas, marcas malformadas) nunca lançam', () => {
    const hostis = [
      null, undefined, { id: '', camadaId: 'c' }, { id: 'p', camadaId: 'c', propriedades: 'texto' as never },
      { id: 'q', camadaId: 'c', propriedades: { grupo_id: 5, grupo_tipo: null, grupo_papel: {} } }, comum('ok', 'c'),
      { id: 'r', camadaId: undefined as never, propriedades: marca('gz', 'arvore', 'mestre') }
    ] as unknown as F[];
    expect(() => agruparPorBlocos(hostis, leitor, registrados('arvore'))).not.toThrow();
    const r = agruparPorBlocos(hostis, leitor, registrados('arvore'));
    expect(r.porCamada.get('c')!.some((i) => i.tipo === 'feicao' && i.feicao.id === 'ok')).toBe(true);
    expect(r.blocos.get('gz')?.camadaId).toBe('');
  });

  it('leitor que lança não derruba o agrupamento', () => {
    const ruim: LeitorFeicao<F> = { ...leitor, id: (f) => { if (f.id === 'boom') throw new Error('x'); return f.id; } };
    expect(() => agruparPorBlocos([comum('a', 'c'), comum('boom', 'c')], ruim, registrados('arvore'))).not.toThrow();
  });

  it('volume: 5000 membros em O(F)', () => {
    const fs: F[] = [mestre('m', 'c', 'g'), ...Array.from({ length: 5000 }, (_, i) => membro(`x${i}`, 'c', 'g'))];
    const t = performance.now();
    const r = agruparPorBlocos(fs, leitor, registrados('arvore'));
    expect(performance.now() - t).toBeLessThan(500);
    expect(r.porCamada.get('c')).toHaveLength(1);
  });
});
