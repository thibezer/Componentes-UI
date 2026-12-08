import { describe, it, expect } from 'vitest';
import {
  ehDescendente, zonaDeDropCamada, moverCamada, reordenarCamada, moverFeicaoParaCamada, reordenarFeicao,
  mesclarFilhosOrdenados, moverCamadaEmRelacaoAFeicao, moverFeicaoEmRelacaoACamada,
  filtrarRaizesCamadasSelecionadas, moverCamadas, moverCamadasEmRelacaoAFeicao,
  moverFeicoesParaCamada, reordenarFeicoes, moverFeicoesEmRelacaoACamada
} from './camadas-drop-ops';
import type { CamadaItem, FeicaoItem } from './tipos';

const cam = (id: string, parentId: string | null = null): CamadaItem => ({ id, name: id, parentId } as CamadaItem);
const fei = (id: string, layerId: string): FeicaoItem => ({ id, name: id, layerId } as FeicaoItem);
const ids = (l: Array<{ id: string }>) => l.map((x) => x.id);

describe('ehDescendente', () => {
  it('detecta descendência direta e indireta', () => {
    const l = [cam('a'), cam('b', 'a'), cam('c', 'b')];
    expect(ehDescendente(l, 'c', 'a')).toBe(true);
    expect(ehDescendente(l, 'b', 'a')).toBe(true);
    expect(ehDescendente(l, 'a', 'c')).toBe(false);
  });

  it('não trava com ciclo já existente nos dados (falhava antes: laço infinito)', () => {
    const l = [cam('a', 'b'), cam('b', 'a'), cam('x')];
    expect(() => ehDescendente(l, 'a', 'x')).not.toThrow();
  });

  it('id inexistente é falso', () => {
    expect(ehDescendente([cam('a')], 'nada', 'a')).toBe(false);
  });
});

describe('zonaDeDropCamada', () => {
  it.each([[0, 'acima'], [0.24, 'acima'], [0.25, 'dentro'], [0.5, 'dentro'], [0.75, 'dentro'], [0.76, 'abaixo'], [1, 'abaixo']])('%s → %s', (y, zona) => {
    expect(zonaDeDropCamada(y as number)).toBe(zona);
  });

  it('NaN/Infinity (linha sem altura) cai em "dentro" sem lançar', () => {
    expect(zonaDeDropCamada(Number.NaN)).toBe('dentro');
    expect(zonaDeDropCamada(Infinity)).toBe('dentro');
  });
});

describe('moverCamada', () => {
  it('abaixo/acima reordena e adota o pai do alvo', () => {
    const l = [cam('a'), cam('b'), cam('c', 'b')];
    const r = moverCamada(l, 'a', 'c', 'abaixo');
    expect(r?.tipo).toBe('ordem');
    expect(ids(l)).toEqual(['b', 'c', 'a']);
    expect(l.find((x) => x.id === 'a')!.parentId).toBe('b');

    const l2 = [cam('a'), cam('b'), cam('c')];
    moverCamada(l2, 'c', 'a', 'acima');
    expect(ids(l2)).toEqual(['c', 'a', 'b']);
  });

  it('dentro aninha e recusa ciclo', () => {
    const l = [cam('a'), cam('b', 'a')];
    expect(moverCamada(l, 'a', 'b', 'dentro')).toBeNull();
    expect(l.find((x) => x.id === 'a')!.parentId).toBeNull();
    const r = moverCamada(l, 'b', 'a', 'dentro');
    expect(r).toMatchObject({ tipo: 'hierarquia', novoParentId: 'a' });
  });

  it('ignora mover para si mesma, ids vazios e inexistentes', () => {
    const l = [cam('a'), cam('b')];
    expect(moverCamada(l, 'a', 'a', 'dentro')).toBeNull();
    expect(moverCamada(l, '', 'b', 'acima')).toBeNull();
    expect(moverCamada(l, 'a', 'zzz', 'acima')).toBeNull();
    expect(moverCamada(l, 'zzz', 'b', 'acima')).toBeNull();
    expect(ids(l)).toEqual(['a', 'b']);
  });
});

describe('reordenarCamada', () => {
  it('move antes ou depois do alvo', () => {
    const l = [cam('a'), cam('b'), cam('c')];
    expect(reordenarCamada(l, 'a', 'c', false)).toBe(true);
    expect(ids(l)).toEqual(['b', 'c', 'a']);
    expect(reordenarCamada(l, 'a', 'b', true)).toBe(true);
    expect(ids(l)).toEqual(['a', 'b', 'c']);
  });

  it('não muda nada com ids inválidos', () => {
    const l = [cam('a'), cam('b')];
    expect(reordenarCamada(l, 'a', 'a', true)).toBe(false);
    expect(reordenarCamada(l, 'x', 'a', true)).toBe(false);
    expect(ids(l)).toEqual(['a', 'b']);
  });

  it('alvo inexistente manda a camada para o fim, sem perdê-la', () => {
    const l = [cam('a'), cam('b')];
    expect(reordenarCamada(l, 'a', 'x', true)).toBe(true);
    expect(ids(l)).toEqual(['b', 'a']);
  });
});

describe('moverFeicaoParaCamada', () => {
  it('troca a camada da feição e informa origem e destino', () => {
    const f = [fei('f1', 'a')];
    const r = moverFeicaoParaCamada(f, [cam('a'), cam('b')], 'f1', 'b');
    expect(r).toMatchObject({ camadaOrigemId: 'a', camadaDestinoId: 'b', mudouDeCamada: true });
    expect(f[0].layerId).toBe('b');
  });

  it('nulo se já está na camada, ou feição/camada não existe', () => {
    const f = [fei('f1', 'a')];
    expect(moverFeicaoParaCamada(f, [cam('a')], 'f1', 'a')).toBeNull();
    expect(moverFeicaoParaCamada(f, [cam('a')], 'f1', 'z')).toBeNull();
    expect(moverFeicaoParaCamada(f, [cam('a')], 'x', 'a')).toBeNull();
  });
});

describe('reordenarFeicao', () => {
  it('reordena dentro da camada sem sinalizar troca', () => {
    const f = [fei('1', 'a'), fei('2', 'a'), fei('3', 'a')];
    const r = reordenarFeicao(f, '1', '3', false);
    expect(r?.mudouDeCamada).toBe(false);
    expect(ids(f)).toEqual(['2', '3', '1']);
  });

  it('adota a camada do alvo e sinaliza a troca', () => {
    const f = [fei('1', 'a'), fei('2', 'b')];
    const r = reordenarFeicao(f, '1', '2', true);
    expect(r).toMatchObject({ mudouDeCamada: true, camadaOrigemId: 'a', camadaDestinoId: 'b' });
    expect(f.find((x) => x.id === '1')!.layerId).toBe('b');
    expect(ids(f)).toEqual(['1', '2']);
  });

  it('nulo com ids inválidos e a lista fica intacta', () => {
    const f = [fei('1', 'a'), fei('2', 'a')];
    expect(reordenarFeicao(f, '1', '1', true)).toBeNull();
    expect(reordenarFeicao(f, 'x', '1', true)).toBeNull();
    expect(reordenarFeicao(f, '1', 'x', true)).toBeNull();
    expect(ids(f)).toEqual(['1', '2']);
  });
});

describe('revisão: ciclos de hierarquia (falhavam antes)', () => {
  it('moverCamada recusa pôr um grupo acima/abaixo do próprio descendente', () => {
    const l = [cam('g'), cam('m', 'g'), cam('c', 'm')];
    expect(moverCamada(l, 'g', 'c', 'acima')).toBeNull();
    expect(moverCamada(l, 'g', 'm', 'abaixo')).toBeNull();
    expect(l.find((x) => x.id === 'g')!.parentId).toBeNull();
  });

  it('camadas num ciclo de parentId continuam na árvore, sem recursão infinita', async () => {
    const { construirHierarquiaCamadas } = await import('./camadas-hierarquia');
    const arvore = construirHierarquiaCamadas([cam('a', 'b'), cam('b', 'a'), cam('x')]);
    const todos: string[] = [];
    const andar = (n: { camada: CamadaItem; subcamadas: any[] }) => { todos.push(n.camada.id); n.subcamadas.forEach(andar); };
    arvore.forEach(andar);
    expect(todos.sort()).toEqual(['a', 'b', 'x']);
  });

  it('children que contém a si mesmo não recursa sem fim', async () => {
    const { construirHierarquiaCamadas } = await import('./camadas-hierarquia');
    const g = cam('g');
    g.children = [g];
    expect(() => construirHierarquiaCamadas([g])).not.toThrow();
  });
});

describe('revisão: área geodésica (superestimava ~64%)', () => {
  it('quadrado de 0,01° em −23,5° tem ≈ 1,1312 km² no GRS80, aberto ou fechado', async () => {
    const { calcularAreaPoligono } = await import('./camadas-metricas');
    const sq = [[-23.5, -46.6], [-23.51, -46.6], [-23.51, -46.61], [-23.5, -46.61], [-23.5, -46.6]];
    // 1.136.380 m² era o valor da esfera de raio equatorial (+0,46%); no elipsoide é 1.131.181 m²
    expect(calcularAreaPoligono(sq) / 1_131_181).toBeCloseTo(1, 5);
    expect(calcularAreaPoligono(sq.slice(0, 4)) / 1_131_181).toBeCloseTo(1, 5);
  });

  it('vértice inválido é ignorado em vez de zerar ou gerar NaN', async () => {
    const { calcularAreaPoligono } = await import('./camadas-metricas');
    const r = calcularAreaPoligono([[-23.5, -46.6], [NaN, 'x'], [-23.51, -46.6], [-23.51, -46.61], [-23.5, -46.61]]);
    expect(r).toBeGreaterThan(1_000_000);
    expect(Number.isFinite(r)).toBe(true);
  });
});

describe('revisão: achatarCamadas com entrada hostil', () => {
  it('children que referencia a si mesmo ou repete id não recursa sem fim; itens sem id saem', async () => {
    const { achatarCamadas } = await import('./camadas-colecao');
    const g = cam('g');
    g.children = [g, cam('s'), cam('s'), null as unknown as CamadaItem, { name: 'sem id' } as CamadaItem];
    const plano = achatarCamadas([g]);
    expect(ids(plano)).toEqual(['g', 's']);
    expect(plano[1].parentId).toBeNull();
  });
});

describe('ordenação mista de subcamadas e feições dentro de uma camada', () => {
  it('mesclarFilhosOrdenados mantém subcamadas antes quando não há ordem salva e intercala quando há', () => {
    const subs = [{ camada: cam('s1', 'p') }, { camada: cam('s2', 'p') }];
    const feats = [fei('f1', 'p'), fei('f2', 'p')];

    const padrao = mesclarFilhosOrdenados(subs, feats);
    expect(padrao.map((x) => (x.tipo === 'layer' ? `L:${x.nodo.camada.id}` : `F:${x.feicao.id}`))).toEqual([
      'L:s1', 'L:s2', 'F:f1', 'F:f2'
    ]);

    const intercalado = mesclarFilhosOrdenados(subs, feats, ['F:f1', 'L:s2', 'F:f2', 'L:s1']);
    expect(intercalado.map((x) => (x.tipo === 'layer' ? `L:${x.nodo.camada.id}` : `F:${x.feicao.id}`))).toEqual([
      'F:f1', 'L:s2', 'F:f2', 'L:s1'
    ]);
  });

  it('moverCamadaEmRelacaoAFeicao posiciona subcamada abaixo/acima de uma feição e recusa ciclos', () => {
    const c = [cam('p'), cam('s1', 'p'), cam('s2', 's1')];
    const f = [fei('f1', 'p'), fei('f2', 'p')];
    const ordem = new Map<string, string[]>();

    const r = moverCamadaEmRelacaoAFeicao(c, f, ordem, 's1', 'f1', false);
    expect(r?.novoParentId).toBe('p');
    expect(ordem.get('p')).toEqual(['F:f1', 'L:s1', 'F:f2']);

    // Não pode mover camada pai 'p' para dentro de si mesma via feição filha
    expect(moverCamadaEmRelacaoAFeicao(c, f, ordem, 'p', 'f1', true)).toBeNull();
  });

  it('moverFeicaoEmRelacaoACamada move feição para acima/abaixo de subcamada e recusa camada raiz', () => {
    const c = [cam('raiz'), cam('p'), cam('s1', 'p')];
    const f = [fei('f1', 'raiz'), fei('f2', 'p')];
    const ordem = new Map<string, string[]>();

    expect(moverFeicaoEmRelacaoACamada(c, f, ordem, 'f1', 'raiz', true)).toBeNull();

    const r = moverFeicaoEmRelacaoACamada(c, f, ordem, 'f1', 's1', true);
    expect(r).toMatchObject({ mudouDeCamada: true, camadaOrigemId: 'raiz', camadaDestinoId: 'p' });
    expect(f.find((x) => x.id === 'f1')!.layerId).toBe('p');
    expect(ordem.get('p')).toEqual(['F:f1', 'L:s1', 'F:f2']);
  });
});

describe('movimentação em lote de camadas', () => {
  it('filtrarRaizesCamadasSelecionadas preserva ordem da árvore e remove descendentes de outra selecionada', () => {
    const c = [cam('a'), cam('a1', 'a'), cam('b'), cam('c')];
    expect(filtrarRaizesCamadasSelecionadas(c, ['c', 'a1', 'a', 'inexistente'])).toEqual(['a', 'c']);
  });

  it('moverCamadas reordena várias camadas juntas mantendo a ordem relativa entre elas', () => {
    const c = [cam('a'), cam('b'), cam('c'), cam('d')];
    // Selecionadas em ordem inversa ('c', 'a'), movidas para depois de 'd'
    const res = moverCamadas(c, ['c', 'a'], 'd', 'abaixo');
    expect(res).toHaveLength(2);
    expect(ids(c)).toEqual(['b', 'd', 'a', 'c']);
  });

  it('moverCamadas aninha várias camadas dentro de um grupo e recusa se alvo for uma delas ou descendente', () => {
    const c = [cam('a'), cam('a1', 'a'), cam('b'), cam('g')];
    expect(moverCamadas(c, ['a', 'b'], 'a1', 'dentro')).toEqual([]);
    expect(moverCamadas(c, ['a', 'b'], 'b', 'acima')).toEqual([]);

    const res = moverCamadas(c, ['a', 'b'], 'g', 'dentro');
    expect(res).toHaveLength(2);
    expect(c.find((x) => x.id === 'a')!.parentId).toBe('g');
    expect(c.find((x) => x.id === 'b')!.parentId).toBe('g');
    expect(c.find((x) => x.id === 'a1')!.parentId).toBe('a');
  });

  it('moverCamadasEmRelacaoAFeicao move várias camadas juntas para acima/abaixo de uma feição', () => {
    const c = [cam('p'), cam('a'), cam('b')];
    const f = [fei('f1', 'p'), fei('f2', 'p')];
    const ordem = new Map<string, string[]>();

    const res = moverCamadasEmRelacaoAFeicao(c, f, ordem, ['b', 'a'], 'f1', false);
    expect(res).toHaveLength(2);
    expect(c.find((x) => x.id === 'a')!.parentId).toBe('p');
    expect(c.find((x) => x.id === 'b')!.parentId).toBe('p');
    expect(ordem.get('p')).toEqual(['F:f1', 'L:a', 'L:b', 'F:f2']);
  });
});

describe('movimentação em lote de feições', () => {
  it('moverFeicoesParaCamada move várias feições selecionadas mantendo a ordem', () => {
    const c = [cam('c1'), cam('c2')];
    const f = [fei('f1', 'c1'), fei('f2', 'c1'), fei('f3', 'c2')];

    const res = moverFeicoesParaCamada(f, c, ['f2', 'f1'], 'c2');
    expect(res).toHaveLength(2);
    expect(f.find((x) => x.id === 'f1')!.layerId).toBe('c2');
    expect(f.find((x) => x.id === 'f2')!.layerId).toBe('c2');
  });

  it('reordenarFeicoes reordena várias feições em bloco mantendo a ordem relativa', () => {
    const f = [fei('f1', 'c1'), fei('f2', 'c1'), fei('f3', 'c1'), fei('f4', 'c1')];
    const res = reordenarFeicoes(f, ['f3', 'f1'], 'f4', false);
    expect(res).toHaveLength(2);
    expect(ids(f)).toEqual(['f2', 'f4', 'f1', 'f3']);
  });

  it('moverFeicoesEmRelacaoACamada move várias feições juntas para acima/abaixo de subcamada', () => {
    const c = [cam('raiz'), cam('p'), cam('s1', 'p')];
    const f = [fei('f1', 'raiz'), fei('f2', 'raiz'), fei('f3', 'p')];
    const ordem = new Map<string, string[]>();

    const res = moverFeicoesEmRelacaoACamada(c, f, ordem, ['f2', 'f1'], 's1', true);
    expect(res).toHaveLength(2);
    expect(f.find((x) => x.id === 'f1')!.layerId).toBe('p');
    expect(f.find((x) => x.id === 'f2')!.layerId).toBe('p');
    expect(ordem.get('p')).toEqual(['F:f1', 'F:f2', 'L:s1', 'F:f3']);
  });
});
