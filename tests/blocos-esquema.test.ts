import { describe, it, expect } from 'vitest';
import {
  validarDefinicao, sanearParametros, avaliarExpr, substituirVariaveis, hashDe, canonico, assinaturaGeometria,
  lerMarcasDeBloco, escreverMarcas, semMarcasDeBloco, sanearXf, RegistroBlocos, type DefinicaoBloco
} from '../src/gerencigeo-canvas/blocos';

/** Definição mínima válida, ajustável por teste. */
function def(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    nome: 'teste',
    guia: 'linha',
    parametros: [{ tipo: 'linear', id: 'largura', padrao: 6, min: 1, max: 20 }],
    elementos: [{ id: 'borda', geometria: '@acao', estilo: { corTraco: '#333' } }],
    acoes: [{ tipo: 'deslocar-paralelo', de: '@guia', distancia: 'largura / 2', lados: ['esquerda', 'direita'], gera: 'borda' }],
    ...extra
  };
}

describe('fórmulas', () => {
  it('troca nomes por valores e preserva funções, números e notação científica', () => {
    expect(substituirVariaveis('largura * 2', { largura: 3 })).toBe('(3) * 2');
    expect(substituirVariaveis('sqrt(largura) + 1e5', { largura: 4, e5: 9 })).toBe('sqrt((4)) + 1e5');
    expect(substituirVariaveis('max(a; b)', { max: 7, a: 1, b: 2 })).toBe('max((1); (2))');
  });

  it('avalia com variáveis, em graus e com vírgula decimal', () => {
    expect(avaliarExpr('=largura / 2 + 1,5', { largura: 6 })).toBe(4.5);
    expect(avaliarExpr('sin(angulo)', { angulo: 30 })).toBeCloseTo(0.5, 10);
    expect(avaliarExpr(7)).toBe(7);
  });

  it('valor negativo entra entre parênteses (sem virar subtração)', () => {
    expect(avaliarExpr('a - b', { a: 5, b: -2 })).toBe(7);
    expect(avaliarExpr('2 ^ a', { a: -1 })).toBeCloseTo(0.5, 10);
  });

  it('nome desconhecido, texto, NaN, Infinity e entradas hostis dão null e nunca lançam', () => {
    for (const x of ['', '   ', 'desconhecida * 2', '1 / 0', '((', 'abc(', null, undefined, NaN, Infinity, {}, []]) {
      expect(avaliarExpr(x as never, { largura: 1 })).toBeNull();
    }
    expect(avaliarExpr('x'.repeat(5000), {})).toBeNull();
  });
});

describe('hash e assinatura', () => {
  it('é estável com a ordem das chaves e ignora ruído de ponto flutuante', () => {
    expect(hashDe({ a: 1, b: 2 })).toBe(hashDe({ b: 2, a: 1 }));
    expect(hashDe(0.1 + 0.2)).toBe(hashDe(0.3));
    expect(hashDe({ a: undefined, b: 1 })).toBe(hashDe({ b: 1 }));
  });

  it('distingue undefined de null, número de texto e valores diferentes', () => {
    expect(hashDe(undefined)).not.toBe(hashDe(null));
    expect(hashDe(1)).not.toBe(hashDe('1'));
    expect(hashDe([1, 2])).not.toBe(hashDe([2, 1]));
  });

  it('não lança com ciclos, NaN e profundidade', () => {
    const c: Record<string, unknown> = {};
    c.eu = c;
    expect(() => hashDe(c)).not.toThrow();
    expect(() => canonico(NaN)).not.toThrow();
    expect(() => hashDe(Symbol('x'))).not.toThrow();
  });

  it('a assinatura da geometria ignora diferença menor que ~1 cm e vê a maior', () => {
    const a = assinaturaGeometria({ tipo: 'Point', coordenada: [-23.5, -46.6] });
    expect(assinaturaGeometria({ tipo: 'Point', coordenada: [-23.5 + 1e-9, -46.6] })).toBe(a);
    expect(assinaturaGeometria({ tipo: 'Point', coordenada: [-23.5 + 1e-5, -46.6] })).not.toBe(a);
  });
});

describe('validarDefinicao', () => {
  it('aceita a definição mínima e aplica os padrões', () => {
    const r = validarDefinicao(def());
    expect(r.ok).toBe(true);
    expect(r.definicao).toMatchObject({
      nome: 'teste', versao: 1, unidade: 'm', pontoBase: [0, 0], guia: 'linha',
      comportamento: { escalaUniforme: false, permitirExplodir: true },
      politicas: { selecao: 'grupo', exclusaoMembro: 'recusar' }
    });
  });

  it('devolve uma cópia: mexer no original depois não afeta o registrado', () => {
    const bruta = def();
    const r = validarDefinicao(bruta);
    ((bruta.parametros as Array<Record<string, unknown>>)[0]).padrao = 999;
    expect((r.definicao as DefinicaoBloco).parametros[0]).toMatchObject({ padrao: 6 });
  });

  it.each([
    ['null', null], ['array', []], ['texto', 'x'], ['número', 3], ['undefined', undefined]
  ])('recusa entrada hostil (%s) sem lançar', (_n, v) => {
    const r = validarDefinicao(v);
    expect(r.ok).toBe(false);
    expect(r.erros.length).toBeGreaterThan(0);
  });

  it('recusa nome vazio ou gigante, versão inválida, unidade e guia desconhecidas', () => {
    expect(validarDefinicao(def({ nome: '' })).ok).toBe(false);
    expect(validarDefinicao(def({ nome: 'x'.repeat(121) })).ok).toBe(false);
    expect(validarDefinicao(def({ versao: 0 })).ok).toBe(false);
    expect(validarDefinicao(def({ versao: 1.5 })).ok).toBe(false);
    expect(validarDefinicao(def({ unidade: 'jardas' })).ok).toBe(false);
    expect(validarDefinicao(def({ guia: 'circulo' })).ok).toBe(false);
  });

  it('recusa ids repetidos, inválidos e reservados (parâmetro, elemento, "mestre")', () => {
    const p = (id: unknown): unknown => ({ tipo: 'linear', id, padrao: 1 });
    expect(validarDefinicao(def({ parametros: [p('a'), p('a')] })).ok).toBe(false);
    expect(validarDefinicao(def({ parametros: [p('1a')] })).ok).toBe(false);
    expect(validarDefinicao(def({ parametros: [p('com espaco')] })).ok).toBe(false);
    expect(validarDefinicao(def({ parametros: [p('pi')] })).ok).toBe(false);
    expect(validarDefinicao(def({ parametros: [p('SIN')] })).ok).toBe(false);
    expect(validarDefinicao(def({ parametros: [p(42)] })).ok).toBe(false);
    expect(validarDefinicao(def({ elementos: [{ id: 'mestre', geometria: '@guia' }], acoes: [] })).ok).toBe(false);
    expect(validarDefinicao(def({ elementos: [{ id: 'a', geometria: '@guia' }, { id: 'a', geometria: '@guia' }], acoes: [] })).ok).toBe(false);
  });

  it('valida parâmetros: padrão dentro de min/max, passo positivo, fórmula, visibilidade e consulta', () => {
    const ok = (p: unknown) => validarDefinicao(def({ parametros: [p], acoes: [], elementos: [] })).ok;
    expect(ok({ tipo: 'linear', id: 'a', padrao: 5, min: 10 })).toBe(false);
    expect(ok({ tipo: 'linear', id: 'a', padrao: 5, min: 6, max: 3 })).toBe(false);
    expect(ok({ tipo: 'linear', id: 'a', padrao: NaN })).toBe(false);
    expect(ok({ tipo: 'linear', id: 'a', padrao: 1, passo: 0 })).toBe(false);
    expect(ok({ tipo: 'linear', id: 'a', padrao: 1, formula: '' })).toBe(false);
    expect(ok({ tipo: 'linear', id: 'a', padrao: 1, formula: '2*3' })).toBe(true);
    expect(ok({ tipo: 'rotacao', id: 'a', padrao: 90, min: 0, max: 360 })).toBe(true);
    expect(ok({ tipo: 'inverter', id: 'a', padrao: 'sim' })).toBe(false);
    expect(ok({ tipo: 'visibilidade', id: 'a', estados: [], padrao: 'x' })).toBe(false);
    expect(ok({ tipo: 'visibilidade', id: 'a', estados: ['x', 'x'], padrao: 'x' })).toBe(false);
    expect(ok({ tipo: 'visibilidade', id: 'a', estados: ['x', 'y'], padrao: 'z' })).toBe(false);
    expect(ok({ tipo: 'visibilidade', id: 'a', estados: ['x', 'y'], padrao: 'y' })).toBe(true);
    expect(ok({ tipo: 'consulta', id: 'a', padrao: 'x' })).toBe(false); // sem tabela
    expect(ok({ tipo: 'tipo-novo', id: 'a', padrao: 1 })).toBe(false);
  });

  it('valida a tabela: parâmetros existentes, tipos dos valores, ids únicos, consulta com linha existente', () => {
    const base = (tabela: unknown, parametros: unknown[] = [
      { tipo: 'linear', id: 'largura', padrao: 6 },
      { tipo: 'consulta', id: 'modelo', padrao: 'a' }
    ]) => validarDefinicao(def({ parametros, tabela, acoes: [], elementos: [] }));
    expect(base([{ id: 'a', valores: { largura: 3 } }, { id: 'b', valores: { largura: 9 } }]).ok).toBe(true);
    expect(base([{ id: 'a', valores: { largura: 3 } }, { id: 'a', valores: { largura: 9 } }]).ok).toBe(false);
    expect(base([{ id: 'a', valores: { inexistente: 3 } }]).ok).toBe(false);
    expect(base([{ id: 'a', valores: { largura: 'grande' } }]).ok).toBe(false);
    expect(base([{ id: 'a', valores: { modelo: 'a' } }]).ok).toBe(false); // consulta não é sobrescrita
    expect(base([{ id: 'b', valores: {} }]).ok).toBe(false); // padrão 'a' não existe
    expect(base('texto').ok).toBe(false);
  });

  it('valida elementos: geometria local ((0, 0) vale), estados e referências', () => {
    const el = (e: unknown, extra: Record<string, unknown> = {}) => validarDefinicao(def({ elementos: [e], acoes: [], ...extra })).ok;
    expect(el({ id: 'a', geometria: { tipo: 'Point', coordenada: [0, 0] } })).toBe(true);
    expect(el({ id: 'a', geometria: { tipo: 'Polygon', aneis: [[[0, 0], [1, 0], [1, 1]]] } })).toBe(true);
    expect(el({ id: 'a', geometria: { tipo: 'Polygon', aneis: [[[0, 0], [1, 0]]] } })).toBe(false);
    expect(el({ id: 'a', geometria: { tipo: 'Point', coordenada: [NaN, 0] } })).toBe(false);
    expect(el({ id: 'a', geometria: { tipo: 'Circle', centro: [0, 0], raioMetros: 0 } })).toBe(false);
    expect(el({ id: 'a', geometria: { tipo: 'Triangulo' } })).toBe(false);
    expect(el({ id: 'a', geometria: '@guia', estado: ['x'] })).toBe(false); // sem parâmetro de visibilidade
    expect(el({ id: 'a', geometria: '@guia', estilo: 'vermelho' })).toBe(false);
    expect(el({ id: 'a', geometria: '@acao' })).toBe(false); // ninguém o gera
  });

  it('valida ações: referências, tipo de parâmetro, guia compatível e geradores únicos', () => {
    const els = [{ id: 'a', geometria: '@guia' }, { id: 'g', geometria: '@acao' }];
    const ps = [{ tipo: 'linear', id: 'l', padrao: 1 }, { tipo: 'rotacao', id: 'r', padrao: 0 }, { tipo: 'inverter', id: 'i', padrao: false }];
    // 'g' só existe quando a ação o gera (todo elemento @acao precisa de um gerador)
    const ac = (a: unknown, extra: Record<string, unknown> = {}) =>
      validarDefinicao(def({
        parametros: ps,
        elementos: (a as { gera?: string }).gera === 'g' ? els : els.slice(0, 1),
        acoes: [a],
        ...extra
      })).ok;
    expect(ac({ tipo: 'mover', elementos: ['a'], parametro: 'l', direcao: [1, 0] })).toBe(true);
    expect(ac({ tipo: 'mover', elementos: ['a'], parametro: 'r', direcao: [1, 0] })).toBe(false); // tipo errado
    expect(ac({ tipo: 'mover', elementos: ['nao-existe'], parametro: 'l', direcao: [1, 0] })).toBe(false);
    expect(ac({ tipo: 'mover', elementos: [], parametro: 'l', direcao: [1, 0] })).toBe(false);
    expect(ac({ tipo: 'girar', elementos: ['a'], parametro: 'r' })).toBe(true);
    expect(ac({ tipo: 'inverter', elementos: ['a'], parametro: 'i', eixo: 'diagonal' })).toBe(false);
    expect(ac({ tipo: 'escalar', elementos: ['a'], parametro: 'l', base: [0, 'x'] })).toBe(false);
    expect(ac({ tipo: 'voar', elementos: ['a'] })).toBe(false);
    expect(ac({ tipo: 'matriz', elemento: 'a', modo: 'ao-longo-da-guia', passo: 2 })).toBe(true);
    expect(ac({ tipo: 'matriz', elemento: 'a', modo: 'ao-longo-da-guia', passo: 2 }, { guia: 'ponto' })).toBe(false);
    expect(ac({ tipo: 'matriz', elemento: 'a', modo: 'retangular', passo: 2 })).toBe(false); // sem contagem
    expect(ac({ tipo: 'deslocar-paralelo', de: '@guia', distancia: 1, lados: ['esquerda'], gera: 'g' })).toBe(true);
    expect(ac({ tipo: 'deslocar-paralelo', de: '@guia', distancia: 1, lados: ['esquerda'], gera: 'g' }, { guia: 'ponto' })).toBe(false);
    expect(ac({ tipo: 'deslocar-paralelo', de: '@guia', distancia: 1, lados: ['esquerda', 'esquerda'], gera: 'g' })).toBe(false);
    expect(ac({ tipo: 'deslocar-paralelo', de: '@guia', distancia: 1, lados: ['esquerda'], gera: 'a' })).toBe(false); // 'a' não é @acao
    expect(ac({ tipo: 'dividir', de: '@guia', partes: 3, gera: 'g' }, { guia: 'poligono' })).toBe(true);
    expect(ac({ tipo: 'dividir', de: '@guia', partes: 3, gera: 'g' })).toBe(false); // guia linha
    expect(ac({ tipo: 'dividir', de: '@guia', gera: 'g' }, { guia: 'poligono' })).toBe(false); // sem partes nem comprimento
    // dois geradores para o mesmo elemento
    const dupla = validarDefinicao(def({
      guia: 'linha', parametros: ps, elementos: els,
      acoes: [
        { tipo: 'deslocar-paralelo', de: '@guia', distancia: 1, lados: ['esquerda'], gera: 'g' },
        { tipo: 'deslocar-paralelo', de: '@guia', distancia: 2, lados: ['direita'], gera: 'g' }
      ]
    }));
    expect(dupla.ok).toBe(false);
  });

  it('respeita os limites de tamanho', () => {
    const muitos = Array.from({ length: 201 }, (_, i) => ({ id: `e${i}`, geometria: '@guia' }));
    expect(validarDefinicao(def({ elementos: muitos, acoes: [] })).ok).toBe(false);
  });

  it('chaves perigosas nos valores da tabela não contaminam nada', () => {
    const r = validarDefinicao(def({
      parametros: [{ tipo: 'linear', id: 'l', padrao: 1 }, { tipo: 'consulta', id: 'c', padrao: 'a' }],
      tabela: [{ id: 'a', valores: JSON.parse('{"__proto__": {"x": 1}, "l": 2}') }], acoes: [], elementos: []
    }));
    expect(r.ok).toBe(true);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
});

describe('sanearParametros', () => {
  const D = validarDefinicao({
    nome: 'p', guia: 'ponto',
    parametros: [
      { tipo: 'linear', id: 'largura', padrao: 6, min: 1, max: 20 },
      { tipo: 'linear', id: 'meia', padrao: 3, formula: 'largura / 2', min: 0.5 },
      { tipo: 'rotacao', id: 'giro', padrao: 0, min: -90, max: 90 },
      { tipo: 'inverter', id: 'inv', padrao: false },
      { tipo: 'visibilidade', id: 'vis', estados: ['a', 'b'], padrao: 'a' },
      { tipo: 'consulta', id: 'modelo', padrao: 'pequeno' }
    ],
    tabela: [
      { id: 'pequeno', valores: { largura: 4, vis: 'a' } },
      { id: 'grande', valores: { largura: 12, vis: 'b', inv: true } }
    ]
  }).definicao as DefinicaoBloco;

  it('aplica padrões e calcula a fórmula', () => {
    const r = sanearParametros(D, undefined);
    expect(r.valores).toMatchObject({ largura: 4, meia: 2, giro: 0, inv: false, vis: 'a', modelo: 'pequeno' }); // a tabela já escolhe 4
    expect(r.numeros).toMatchObject({ largura: 4, meia: 2, inv: 0 });
  });

  it('a linha escolhida da tabela sobrescreve o que o usuário mandou', () => {
    const r = sanearParametros(D, { modelo: 'grande', largura: 5 });
    expect(r.valores).toMatchObject({ largura: 12, vis: 'b', inv: true, meia: 6 });
    expect(r.numeros.inv).toBe(1);
  });

  it('limita à faixa (min/max) e à faixa da fórmula', () => {
    expect(sanearParametros(D, { modelo: 'inexistente', giro: 500 }).valores.giro).toBe(90);
    const r = sanearParametros({ ...D, tabela: undefined, parametros: D.parametros.filter((p) => p.tipo !== 'consulta') }, { largura: 1 });
    expect(r.valores.meia).toBe(0.5); // 1/2 = 0,5 (min da fórmula)
    expect(sanearParametros({ ...D, tabela: undefined, parametros: D.parametros.filter((p) => p.tipo !== 'consulta') }, { largura: 999 }).valores.largura).toBe(20);
  });

  it('valor de fórmula não é editável (o calculado vence)', () => {
    const r = sanearParametros({ ...D, tabela: undefined, parametros: D.parametros.filter((p) => p.tipo !== 'consulta') }, { meia: 50, largura: 10 });
    expect(r.valores.meia).toBe(5);
  });

  it('valor inválido vira o padrão, com aviso, e nunca lança', () => {
    for (const bruto of [null, 'texto', 42, [], { largura: NaN }, { largura: Infinity }, { largura: 'abc' }, { vis: 'zzz' }, { inv: 'sim' }, { giro: {} }]) {
      expect(() => sanearParametros(D, bruto)).not.toThrow();
    }
    const r = sanearParametros({ ...D, tabela: undefined, parametros: D.parametros.filter((p) => p.tipo !== 'consulta') }, { largura: 'abc', vis: 'zzz', inv: 'sim' });
    expect(r.valores).toMatchObject({ largura: 6, vis: 'a', inv: false });
    expect(r.avisos.length).toBe(3);
  });

  it('aceita expressão em texto num parâmetro numérico', () => {
    const r = sanearParametros({ ...D, tabela: undefined, parametros: D.parametros.filter((p) => p.tipo !== 'consulta') }, { largura: '=2*5' });
    expect(r.valores.largura).toBe(10);
  });

  it('ignora chaves perigosas', () => {
    const r = sanearParametros(D, JSON.parse('{"__proto__": {"largura": 99}, "constructor": 1}'));
    expect(r.valores.largura).toBe(4);
  });
});

describe('marcas', () => {
  it('lê o formato legado (params em texto JSON, sem versão) e marca como legado', () => {
    const m = lerMarcasDeBloco({ propriedades: {
      grupo_id: 'g1', grupo_tipo: 'rua', grupo_papel: 'mestre', grupo_params: '{"largura":8,"nome":"A"}', grupo_geo: 'x', nome_auto: true
    } });
    expect(m).toMatchObject({ grupoId: 'g1', tipo: 'rua', papel: 'mestre', params: { largura: 8, nome: 'A' }, legado: true });
  });

  it('lê o formato novo', () => {
    const m = lerMarcasDeBloco({ propriedades: {
      grupo_id: 'g1', grupo_tipo: 'rua', grupo_papel: 'calcada', grupo_chave: 'esquerda', grupo_versao: 3,
      grupo_gerado: { nome: 'abc' }, grupo_sig: 'zz', grupo_xf: { rotacao: 90, escalaX: 2 }
    } });
    expect(m).toMatchObject({ papel: 'calcada', chave: 'esquerda', versao: 3, gerado: { nome: 'abc' }, sig: 'zz', xf: { rotacao: 90, escalaX: 2 }, legado: false });
  });

  it('é tolerante: id numérico, JSON quebrado, tipos trocados e feição sem marcas', () => {
    const quebrado = lerMarcasDeBloco({ propriedades: { grupo_id: 7, grupo_tipo: 'rua', grupo_papel: 'mestre', grupo_params: '{quebrado' } });
    expect(quebrado?.grupoId).toBe('7');
    expect(quebrado?.params).toBeUndefined();
    expect(lerMarcasDeBloco({ propriedades: { grupo_id: 'g', grupo_tipo: 'rua' } })).toBeNull(); // sem papel
    expect(lerMarcasDeBloco({ propriedades: {} })).toBeNull();
    expect(lerMarcasDeBloco(null)).toBeNull();
    expect(lerMarcasDeBloco(undefined)).toBeNull();
    expect(lerMarcasDeBloco({ propriedades: null as never })).toBeNull();
    const m = lerMarcasDeBloco({ propriedades: { grupo_id: 'g', grupo_tipo: 't', grupo_papel: 'p', grupo_params: { a: 1, b: { x: 1 }, c: NaN, d: 'ok', e: true }, grupo_versao: -2, grupo_gerado: 'xx' } });
    expect(m?.params).toEqual({ a: 1, d: 'ok', e: true });
    expect(m?.versao).toBeUndefined();
    expect(m?.gerado).toBeUndefined();
  });

  it('grava as marcas, preserva a forma de grupo_params (texto continua texto) e não toca no grupo_geo', () => {
    const base = { grupo_params: '{"a":1}', grupo_geo: 'legado', nome: 'X', grupo_chave: 'velha' };
    const p = escreverMarcas(base, { grupoId: 'g', tipo: 't', papel: 'mestre', versao: 2, params: { a: 5 }, sig: 's' });
    expect(p.grupo_params).toBe('{"a":5}');
    expect(p.grupo_geo).toBe('legado');
    expect(p.nome).toBe('X');
    expect(p.grupo_chave).toBeUndefined();
    expect(p).toMatchObject({ grupo_id: 'g', grupo_tipo: 't', grupo_papel: 'mestre', grupo_versao: 2, grupo_sig: 's' });
    expect(escreverMarcas({}, { grupoId: 'g', tipo: 't', papel: 'm', params: { a: 1 } }).grupo_params).toEqual({ a: 1 });
    expect(base.grupo_params).toBe('{"a":1}'); // original intacto
  });

  it('semMarcasDeBloco tira grupo_* e nome_auto e mantém o resto', () => {
    expect(semMarcasDeBloco({ grupo_id: 'g', grupo_geo: 'x', nome_auto: true, nome: 'A', dono: 'Maria' })).toEqual({ nome: 'A', dono: 'Maria' });
    expect(semMarcasDeBloco(undefined)).toEqual({});
  });

  it('sanearXf limita escalas, ignora lixo e devolve undefined na identidade', () => {
    expect(sanearXf({ rotacao: 0, escalaX: 1 })).toBeUndefined();
    expect(sanearXf({ rotacao: 45, escalaX: 99999, escalaY: -3, espelhoX: true, espelhoY: 'sim' })).toEqual({ rotacao: 45, escalaX: 1000, espelhoX: true });
    expect(sanearXf('x')).toBeUndefined();
    expect(sanearXf({ rotacao: NaN })).toBeUndefined();
  });
});

describe('RegistroBlocos', () => {
  it('registra, lista, troca por versão igual ou nova e recusa a mais antiga', () => {
    const r = new RegistroBlocos();
    expect(r.registrar(def({ versao: 2 })).ok).toBe(true);
    expect(r.tem('teste')).toBe(true);
    expect(r.tamanho).toBe(1);
    expect(r.registrar(def({ versao: 1 })).ok).toBe(false);
    expect(r.obter('teste')?.versao).toBe(2);
    const t = r.registrar(def({ versao: 3 }));
    expect(t).toMatchObject({ ok: true, substituiu: true });
    expect(r.obter('teste')?.versao).toBe(3);
    expect(r.listar()).toHaveLength(1);
    expect(r.remover('teste')).toBe(true);
    expect(r.remover('teste')).toBe(false);
  });

  it('não registra definição inválida e tolera consultas com tipo errado', () => {
    const r = new RegistroBlocos();
    const x = r.registrar({ nome: 'ruim', acoes: [{ tipo: 'voar' }] });
    expect(x.ok).toBe(false);
    expect(x.erros.length).toBeGreaterThan(0);
    expect(r.tamanho).toBe(0);
    expect(r.obter(undefined as never)).toBeUndefined();
    expect(r.tem(42 as never)).toBe(false);
  });
});
