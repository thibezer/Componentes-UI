import { describe, it, expect } from 'vitest';
import type { FeicaoItem } from './tipos';
import { projetarBlocos, semMembrosAgrupados, propagarSelecaoDeBlocos, expandirIdsDeBlocos, contarItensSelecionados } from './camadas-blocos';

const mk = (id: string, layerId: string, grupo?: string, papel?: string, tipo = 'arvore', extra: Partial<FeicaoItem> = {}): FeicaoItem => ({
  id, name: `F ${id}`, layerId, type: 'Polygon',
  ...(grupo ? { properties: { grupo_id: grupo, grupo_tipo: tipo, grupo_papel: papel ?? 'copa', grupo_versao: 1 } } : {}),
  ...extra
});
const cfg = (expandidos: string[] = [], buscaAtiva = false, tipos: string[] = ['arvore']) => ({ tipos: new Set(tipos), expandidos: new Set(expandidos), buscaAtiva });
const arvore = () => [mk('a', 'veg'), mk('m', 'veg', 'g1', 'mestre'), mk('c', 'veg', 'g1'), mk('g', 'veg', 'g1'), mk('s', 'sombras', 'g1'), mk('z', 'veg')];

describe('projetarBlocos', () => {
  it('sem tipos, sem bloco ou lista vazia devolve null (o painel segue como sempre)', () => {
    expect(projetarBlocos(arvore(), cfg([], false, []))).toBeNull();
    expect(projetarBlocos(arvore(), { tipos: null, expandidos: new Set(), buscaAtiva: false })).toBeNull();
    expect(projetarBlocos([mk('a', 'x'), mk('b', 'x')], cfg())).toBeNull();
    expect(projetarBlocos([], cfg())).toBeNull();
    expect(projetarBlocos(arvore(), cfg([], false, ['outro']))).toBeNull();
    expect(projetarBlocos(null as never, cfg())).toBeNull();
  });

  it('recolhido: o bloco é UMA linha (o mestre); membros da mesma camada saem; o de outra camada fica', () => {
    const p = projetarBlocos(arvore(), cfg())!;
    expect(p.feicoes.map((f) => f.id)).toEqual(['a', 'm', 's', 'z']);
    expect(p.info.get('m')).toMatchObject({ papel: 'bloco', membros: 3, foraDaCamada: 1, expandido: false, mestreNome: 'F m' });
    expect(p.info.get('c')).toMatchObject({ papel: 'membro', agrupado: true, mestreId: 'm' });
    expect(p.info.get('s')).toMatchObject({ papel: 'membro', agrupado: false });
    expect(p.info.get('m')!.ids).toEqual(['m', 'c', 'g', 's']);
    expect(p.porCamada.get('veg')).toEqual({ itens: 3, blocos: 1, feicoes: 5 });
  });

  it('expandido: membros da mesma camada entram logo após o mestre', () => {
    const p = projetarBlocos(arvore(), cfg(['g1']))!;
    expect(p.feicoes.map((f) => f.id)).toEqual(['a', 'm', 'c', 'g', 's', 'z']);
    expect(p.info.get('m')!.expandido).toBe(true);
  });

  it('busca ativa não esconde nada', () => {
    const p = projetarBlocos(arvore(), cfg([], true))!;
    expect(p.feicoes.map((f) => f.id)).toEqual(['a', 'm', 'c', 'g', 's', 'z']);
    expect(p.info.get('c')!.agrupado).toBe(false);
  });

  it('semMembrosAgrupados tira só as linhas de membro sob o bloco (itens = blocos + feições avulsas)', () => {
    const p = projetarBlocos(arvore(), cfg(['g1']))!;
    const porCamada = new Map([['veg', p.feicoes.filter((f) => f.layerId === 'veg')], ['sombras', p.feicoes.filter((f) => f.layerId === 'sombras')]]);
    const itens = semMembrosAgrupados(porCamada, p.info);
    expect(itens.get('veg')!.map((f) => f.id)).toEqual(['a', 'm', 'z']);
    expect(itens.get('sombras')!.map((f) => f.id)).toEqual(['s']);
    expect(itens.get('sombras')).toBe(porCamada.get('sombras')); // sem cópia quando nada sai
  });

  it('feições com propriedades hostis ou id repetido não quebram', () => {
    const hostis = [mk('m', 'v', 'g', 'mestre'), { id: 'x', name: 'x', layerId: 'v', properties: 5 as never }, mk('c', 'v', 'g'), mk('c', 'v', 'g'), null as never] as FeicaoItem[];
    expect(() => projetarBlocos(hostis, cfg())).not.toThrow();
  });
});

describe('seleção, arraste e contagem do bloco', () => {
  const p = projetarBlocos(arvore(), cfg())!;
  it('propagarSelecaoDeBlocos: marcar um membro ou o mestre marca o grupo; desmarcar desmarca o grupo', () => {
    expect([...propagarSelecaoDeBlocos(new Set(), new Set(['m']), p.info)].sort()).toEqual(['c', 'g', 'm', 's']);
    expect([...propagarSelecaoDeBlocos(new Set(), new Set(['c']), p.info)].sort()).toEqual(['c', 'g', 'm', 's']);
    expect(propagarSelecaoDeBlocos(new Set(['m', 'c', 'g', 's', 'a']), new Set(['m', 'c', 'g', 's', 'a'].filter((x) => x !== 'm')), p.info)).toEqual(new Set(['a']));
    expect(propagarSelecaoDeBlocos(new Set(), new Set(['a']), p.info)).toEqual(new Set(['a']));
  });
  it('expandirIdsDeBlocos leva o grupo todo sem repetir; sem info devolve cópia', () => {
    expect(expandirIdsDeBlocos(['m', 'c'], p.info)).toEqual(['m', 'c', 'g', 's']);
    expect(expandirIdsDeBlocos(['a'], p.info)).toEqual(['a']);
    expect(expandirIdsDeBlocos(['a'], null)).toEqual(['a']);
  });
  it('contarItensSelecionados: bloco inteiro conta 1', () => {
    const f = arvore();
    expect(contarItensSelecionados(new Set(['m', 'c', 'g', 's', 'a']), f, p.info)).toBe(2);
    expect(contarItensSelecionados(new Set(['a']), f, null)).toBe(1);
    expect(contarItensSelecionados(new Set(), f, p.info)).toBe(0);
  });
});
