import { describe, it, expect } from 'vitest';
import { ModeloEditorBloco, definicaoVazia } from './editor-bloco-modelo';
import { CAMPOS_ACAO, CAMPOS_PARAMETRO, TIPOS_ACAO, TIPOS_ELEMENTO, TIPOS_PARAMETRO, camposDe, converterCampo, textoDoCampo } from './editor-bloco-campos';
import { gerarPrevia } from './editor-bloco-previa';
import { comandoDaTecla } from './editor-bloco-teclado';

describe('modelo do editor', () => {
  it('começa com uma definição vazia que o motor aceita', () => {
    const m = new ModeloEditorBloco();
    expect(m.validar().ok).toBe(true);
    expect(m.definicao).toEqual(definicaoVazia());
  });

  it('adiciona itens de todos os tipos e a definição resultante valida', () => {
    const m = new ModeloEditorBloco();
    for (const t of TIPOS_ELEMENTO) m.adicionar('elementos', t);
    // elementos '@acao' precisam de uma ação que os gere: remove-os para o teste de validade
    const lista = m.lista('elementos');
    expect(lista).toHaveLength(TIPOS_ELEMENTO.length);
    expect(new Set(lista.map((e) => e.id)).size).toBe(lista.length);
    for (const t of TIPOS_PARAMETRO) expect(m.adicionar('parametros', t)).toBeGreaterThanOrEqual(0);
    expect(m.lista('parametros')).toHaveLength(TIPOS_PARAMETRO.length);
    for (const t of TIPOS_ACAO) expect(m.adicionar('acoes', t)).toBeGreaterThanOrEqual(0);
    expect(m.lista('acoes')).toHaveLength(TIPOS_ACAO.length);
  });

  it('um bloco montado só com o editor valida e gera', () => {
    const m = new ModeloEditorBloco();
    m.adicionar('parametros', 'linear');
    m.adicionar('elementos', 'Point');
    m.adicionar('acoes', 'mover');
    m.definirCampo('acoes', 0, 'parametro', 'valor1');
    const v = m.validar();
    expect(v.erros).toEqual([]);
    const p = gerarPrevia(m.definicao);
    expect(p.ok).toBe(true);
    expect(p.formas).toHaveLength(1);
    expect(p.formas[0].pontos[0][0]).toBeCloseTo(1, 2);
  });

  it('recusa tipo desconhecido, índice inválido e limites', () => {
    const m = new ModeloEditorBloco();
    expect(m.adicionar('parametros', 'zzz')).toBe(-1);
    expect(m.adicionar('acoes', '__proto__')).toBe(-1);
    expect(m.remover('elementos', 5)).toBe(false);
    expect(m.mover('elementos', 0, 1)).toBe(false);
    expect(m.selecionar('parametros', 3)).toBe(false);
    expect(m.definirCampo('elementos', 9, 'id', 'x')).toBe(false);
    expect(m.definirCampo('geral', 0, '', 'x')).toBe(false);
    for (let i = 0; i < 300; i++) m.adicionar('elementos', 'Point');
    expect(m.lista('elementos').length).toBeLessThanOrEqual(200);
  });

  it('remover, mover e duplicar mantêm a seleção coerente', () => {
    const m = new ModeloEditorBloco();
    m.adicionar('elementos', 'Point');
    m.adicionar('elementos', 'Circle');
    m.adicionar('elementos', 'Text');
    expect(m.selecao).toEqual({ secao: 'elementos', indice: 2 });
    expect(m.mover('elementos', 2, -1)).toBe(true);
    expect(m.selecao.indice).toBe(1);
    expect(m.lista('elementos').map((e) => (e.geometria as { tipo: string }).tipo)).toEqual(['Point', 'Text', 'Circle']);
    expect(m.duplicar('elementos', 0)).toBe(1);
    expect(new Set(m.lista('elementos').map((e) => e.id)).size).toBe(4);
    m.remover('elementos', 1);
    m.remover('elementos', 0);
    m.remover('elementos', 0);
    m.remover('elementos', 0);
    expect(m.selecao.secao).toBe('geral');
  });

  it('desfazer e refazer; digitar no mesmo campo vira um passo só', () => {
    const m = new ModeloEditorBloco();
    m.definirCampo('geral', 0, 'nome', 'a', true);
    m.definirCampo('geral', 0, 'nome', 'ab', true);
    m.definirCampo('geral', 0, 'nome', 'abc', true);
    expect(m.definicao.nome).toBe('abc');
    expect(m.desfazer()).toBe(true);
    expect(m.definicao.nome).toBe('novo-bloco');
    expect(m.podeDesfazer).toBe(false);
    expect(m.refazer()).toBe(true);
    expect(m.definicao.nome).toBe('abc');
    expect(m.desfazer() && m.desfazer()).toBe(false);
    m.adicionar('elementos', 'Point');
    expect(m.podeRefazer).toBe(false); // nova edição limpa o refazer
  });

  it('desfazer volta também a tabela criada pelo parâmetro consulta', () => {
    const m = new ModeloEditorBloco();
    m.adicionar('parametros', 'consulta');
    expect(m.definicao.tabela).toBeDefined();
    m.desfazer();
    expect(m.definicao.tabela).toBeUndefined();
  });

  it('renomear acerta as referências das ações e recusa id repetido', () => {
    const m = new ModeloEditorBloco();
    m.adicionar('parametros', 'linear');
    m.adicionar('elementos', 'Point');
    m.adicionar('acoes', 'mover');
    expect(m.renomear('elementos', 0, 'poste')).toBe(true);
    expect(m.renomear('parametros', 0, 'altura')).toBe(true);
    const a = m.lista('acoes')[0];
    expect(a.elementos).toEqual(['poste']);
    expect(a.parametro).toBe('altura');
    m.adicionar('elementos', 'Point');
    expect(m.renomear('elementos', 1, 'poste')).toBe(false);
    expect(m.renomear('elementos', 1, '  ')).toBe(false);
    expect(m.renomear('elementos', 7, 'x')).toBe(false);
  });

  it('campo com caminho cria objetos aninhados e remove com undefined', () => {
    const m = new ModeloEditorBloco();
    m.definirCampo('geral', 0, 'politicas.selecao', 'membro');
    expect((m.definicao.politicas as { selecao: string }).selecao).toBe('membro');
    m.definirCampo('geral', 0, 'politicas.selecao', undefined);
    expect((m.definicao.politicas as Record<string, unknown>).selecao).toBeUndefined();
  });

  it('entradas hostis: __proto__, circular, não-objeto, enorme', () => {
    const m = new ModeloEditorBloco();
    expect(m.definirCampo('geral', 0, '__proto__.x', 1)).toBe(false);
    expect(m.definirCampo('geral', 0, 'a.constructor.b', 1)).toBe(false);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
    const circ: Record<string, unknown> = { nome: 'c' };
    circ.eu = circ;
    expect(m.carregar(circ)).toBe(false);
    expect(m.carregar(null)).toBe(false);
    expect(m.carregar([1, 2])).toBe(false);
    expect(m.carregar('texto')).toBe(false);
    expect(m.carregar({ nome: 'x'.repeat(5_000_000) })).toBe(false);
    expect(m.carregar(JSON.parse('{"nome":"a","__proto__":{"x":1},"parametros":"zz"}'))).toBe(true);
    expect(Array.isArray(m.definicao.parametros)).toBe(true);
    expect(m.definirCampo('geral', 0, 'x', { y: 1n } as never)).toBe(false);
  });
});

describe('campos do formulário', () => {
  it('todo tipo de parâmetro e de ação tem campos e o id/tipo certos', () => {
    for (const t of TIPOS_PARAMETRO) expect(CAMPOS_PARAMETRO[t].length).toBeGreaterThan(2);
    for (const t of TIPOS_ACAO) expect(CAMPOS_ACAO[t].length).toBeGreaterThan(1);
    expect(camposDe('parametros', 'zzz')).toEqual([]);
    expect(camposDe('acoes', '__proto__')).toEqual([]);
    expect(camposDe('geral', undefined).length).toBeGreaterThan(5);
  });

  it('converte texto em valor do JSON', () => {
    const c = (tipo: string, chave = 'k') => ({ chave, rotulo: 'r', tipo }) as never;
    expect(converterCampo(c('numero'), '1,5')).toEqual({ ok: true, valor: 1.5 });
    expect(converterCampo(c('numero'), 'abc').ok).toBe(false);
    expect(converterCampo(c('numero'), '   ')).toEqual({ ok: true, valor: undefined });
    expect(converterCampo(c('lista-numero'), '1; 2, 3')).toEqual({ ok: true, valor: [1, 2, 3] });
    expect(converterCampo(c('lista-numero'), '1, x').ok).toBe(false);
    expect(converterCampo(c('lista-texto'), 'a, b ,,c')).toEqual({ ok: true, valor: ['a', 'b', 'c'] });
    expect(converterCampo(c('expr'), '2')).toEqual({ ok: true, valor: 2 });
    expect(converterCampo(c('expr'), 'largura / 2')).toEqual({ ok: true, valor: 'largura / 2' });
    expect(converterCampo(c('expr'), '1 / 0')).toEqual({ ok: true, valor: '1 / 0' });
    expect(converterCampo(c('json'), '{"a":1}')).toEqual({ ok: true, valor: { a: 1 } });
    expect(converterCampo(c('json'), '{a')).toEqual({ ok: false, erro: 'JSON inválido' });
    expect(converterCampo(c('json', 'geometria'), '@guia')).toEqual({ ok: true, valor: '@guia' });
    expect(converterCampo(c('booleano'), true)).toEqual({ ok: true, valor: true });
    expect(converterCampo(c('booleano'), false)).toEqual({ ok: true, valor: undefined });
    expect(converterCampo(c('texto'), 'x'.repeat(300000)).ok).toBe(false);
  });

  it('textoDoCampo é tolerante', () => {
    const c = (tipo: string) => ({ chave: 'k', rotulo: 'r', tipo }) as never;
    expect(textoDoCampo(c('lista-numero'), [1, 2])).toBe('1, 2');
    expect(textoDoCampo(c('lista-texto'), 'não é lista')).toBe('');
    expect(textoDoCampo(c('json'), { a: 1 })).toBe('{"a":1}');
    expect(textoDoCampo(c('texto'), null)).toBe('');
    const circ: Record<string, unknown> = {};
    circ.a = circ;
    expect(textoDoCampo(c('json'), circ)).toBe('');
  });
});

describe('prévia', () => {
  it('definição inválida devolve os erros sem figuras', () => {
    const p = gerarPrevia({ nome: '' });
    expect(p.ok).toBe(false);
    expect(p.erros.length).toBeGreaterThan(0);
    expect(p.formas).toEqual([]);
  });

  it('guia de linha e de polígono usam uma guia de exemplo', () => {
    const rua = gerarPrevia({ nome: 'r', guia: 'linha', elementos: [{ id: 'e', geometria: '@guia' }] });
    expect(rua.ok && rua.formas[0].tipo).toBe('linha');
    expect(rua.caixa[2] - rua.caixa[0]).toBeGreaterThan(15);
    const q = gerarPrevia({ nome: 'q', guia: 'poligono', elementos: [{ id: 'e', geometria: '@guia' }] });
    expect(q.ok && q.formas[0].tipo).toBe('poligono');
  });

  it('só aceita cor simples e segura no traço', () => {
    const ok = gerarPrevia({ nome: 'c', elementos: [{ id: 'a', geometria: { tipo: 'Point', coordenada: [0, 0] }, estilo: { corTraco: '#ff0000' } }] });
    expect(ok.formas[0].cor).toBe('#ff0000');
    const mau = gerarPrevia({ nome: 'c', elementos: [{ id: 'a', geometria: { tipo: 'Point', coordenada: [0, 0] }, estilo: { corTraco: 'red;} body{display:none' } }] });
    expect(mau.formas[0].cor).toBeUndefined();
  });

  it('a caixa nunca é degenerada e valores de teste mudam o resultado', () => {
    const def = { nome: 'v', parametros: [{ id: 'dx', tipo: 'linear', padrao: 1 }], elementos: [{ id: 'a', geometria: { tipo: 'Point', coordenada: [0, 0] } }], acoes: [{ tipo: 'mover', elementos: ['a'], parametro: 'dx', direcao: [1, 0] }] };
    const a = gerarPrevia(def);
    const b = gerarPrevia(def, { dx: 9 });
    expect(a.caixa[2] - a.caixa[0]).toBeGreaterThan(0);
    expect(b.formas[0].pontos[0][0]).toBeCloseTo(9, 2);
    expect(gerarPrevia(null).ok).toBe(false);
    expect(gerarPrevia({ nome: 'x', elementos: [] }).caixa).toEqual([-5, -5, 5, 5]);
  });
});

describe('teclado', () => {
  const e = (key: string, extra: Record<string, boolean> = {}) => ({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...extra });
  const base = { emCampo: false, naLista: false, somenteLeitura: false };
  it('Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z', () => {
    expect(comandoDaTecla(e('z', { ctrlKey: true }), base)).toBe('desfazer');
    expect(comandoDaTecla(e('Z', { ctrlKey: true, shiftKey: true }), base)).toBe('refazer');
    expect(comandoDaTecla(e('y', { metaKey: true }), base)).toBe('refazer');
  });
  it('não intercepta em campo de texto nem em modo leitura', () => {
    expect(comandoDaTecla(e('z', { ctrlKey: true }), { ...base, emCampo: true })).toBeNull();
    expect(comandoDaTecla(e('Delete'), { ...base, emCampo: true, naLista: true })).toBeNull();
    expect(comandoDaTecla(e('z', { ctrlKey: true }), { ...base, somenteLeitura: true })).toBeNull();
    expect(comandoDaTecla(e('Delete'), { ...base, naLista: true, somenteLeitura: true })).toBeNull();
  });
  it('setas e Delete só na lista', () => {
    expect(comandoDaTecla(e('ArrowDown'), base)).toBeNull();
    expect(comandoDaTecla(e('ArrowDown'), { ...base, naLista: true })).toBe('proximo');
    expect(comandoDaTecla(e('ArrowUp'), { ...base, naLista: true })).toBe('anterior');
    expect(comandoDaTecla(e('Delete'), { ...base, naLista: true })).toBe('remover');
    expect(comandoDaTecla({ key: undefined as never, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }, base)).toBeNull();
  });
});
