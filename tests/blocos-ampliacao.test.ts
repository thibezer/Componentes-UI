import { describe, it, expect } from 'vitest';
import {
  validarDefinicao, avaliarBloco, inserirBloco, regerarBloco, precisaRegerar, mestreComParametros, avaliarExpr,
  variaveisDaGuia, faixaDeLinha, interpolarTexto, itensDoInspetor, type DefinicaoBloco
} from '../src/gerencigeo-canvas/blocos';
import type { GeometriaFeicao, Par } from '../src/gerencigeo-canvas/feature_types';
import { ESPACO_GEOGRAFICO } from '../src/gerencigeo-canvas/espaco/espaco_geografico';

const ORIGEM: Par = [-23.55, -46.63];
const xy = (l: number, n: number): Par => ESPACO_GEOGRAFICO.planoLocal(ORIGEM).deXY([l, n]);
const linha = (...pts: Array<[number, number]>): GeometriaFeicao => ({ tipo: 'LineString', coordenadas: pts.map(([x, y]) => xy(x, y)) });
const poli = (...pts: Array<[number, number]>): GeometriaFeicao => ({ tipo: 'Polygon', aneis: [pts.map(([x, y]) => xy(x, y))] });

function definir(bruta: Record<string, unknown>): DefinicaoBloco {
  const r = validarDefinicao(bruta);
  if (!r.ok || !r.definicao) throw new Error(r.erros.join('; '));
  return r.definicao;
}
const nomeDe = (f: { propriedades?: Record<string, unknown> }): string | undefined => f.propriedades?.nome as string | undefined;
const erros = (bruta: Record<string, unknown>): string => validarDefinicao(bruta).erros.join(' | ');

function areaM2(g: GeometriaFeicao): number {
  if (g.tipo !== 'Polygon') return 0;
  const pl = ESPACO_GEOGRAFICO.planoLocal(g.aneis[0][0]);
  const a = g.aneis[0].map((p) => pl.paraXY(p));
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const [x1, y1] = a[i];
    const [x2, y2] = a[(i + 1) % a.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

describe('fórmulas: se() e comparações', () => {
  it('escolhe o ramo e avalia só ele', () => {
    expect(avaliarExpr('se(2 > 1; 10; 20)')).toBe(10);
    expect(avaliarExpr('se(2 < 1; 10; 20)')).toBe(20);
    expect(avaliarExpr('se(1 / 0 > 1; 1; 2)')).toBeNull(); // condição inválida: nada de chute
    expect(avaliarExpr('se(1 > 0; 5; 1 / 0)')).toBe(5); // o ramo não escolhido nem é avaliado
  });

  it('comparadores, && e ||', () => {
    expect(avaliarExpr('se(3 >= 3; 1; 0)')).toBe(1);
    expect(avaliarExpr('se(3 <= 2; 1; 0)')).toBe(0);
    expect(avaliarExpr('se(3 == 3; 1; 0)')).toBe(1);
    expect(avaliarExpr('se(3 != 3; 1; 0)')).toBe(0);
    expect(avaliarExpr('se(a > 1 && b > 1; 1; 0)', { a: 2, b: 2 })).toBe(1);
    expect(avaliarExpr('se(a > 1 && b > 1; 1; 0)', { a: 2, b: 0 })).toBe(0);
    expect(avaliarExpr('se(a > 1 || b > 1; 1; 0)', { a: 0, b: 2 })).toBe(1);
    expect(avaliarExpr('se((a > 1) && (b < 5); 1; 0)', { a: 2, b: 2 })).toBe(1);
    expect(avaliarExpr('se(a; 7; 8)', { a: 0 })).toBe(8); // sem comparador: diferente de zero
  });

  it('aninhado, com vírgula decimal e dentro de expressão maior', () => {
    expect(avaliarExpr('1 + se(x > 10; se(x > 20; 3; 2); 1,5) * 2', { x: 15 })).toBe(5);
    expect(avaliarExpr('1 + se(x > 10; se(x > 20; 3; 2); 1,5) * 2', { x: 5 })).toBe(4);
    expect(avaliarExpr('SE(1<2;1;0)')).toBe(1);
    expect(avaliarExpr('se(1 < 2; 1; 0) + se(3 < 2; 1; 0)')).toBe(1);
  });

  it('malformado nunca lança: devolve null', () => {
    for (const e of ['se(', 'se(1;2)', 'se(1;2;3;4)', 'se(1 < ; 2; 3)', 'se((1 < 2; 1; 0)', 'se(1 < 2 < 3; 1; 0)', 'se(se(se(se(se(se(se(se(se(1;1;1);1;1);1;1);1;1);1;1);1;1);1;1);1;1);1;1);1;1)']) {
      expect(() => avaliarExpr(e)).not.toThrow();
    }
    expect(avaliarExpr('se(1;2)')).toBeNull();
    expect(avaliarExpr('se(1 < ; 2; 3)')).toBeNull();
  });

  it('não confunde nomes que terminam em "se" com a função', () => {
    expect(avaliarExpr('base + 1', { base: 4 })).toBe(5);
    expect(avaliarExpr('fase * 2', { fase: 3 })).toBe(6);
  });
});

describe('variáveis da guia (@area, @profundidade...)', () => {
  const retangulo = poli([0, 0], [10, 0], [10, 20], [0, 20]);
  it('medem a guia no referencial local', () => {
    const def = definir({ nome: 'x', guia: 'poligono' });
    const g = { tipo: 'Polygon', aneis: [[[0, 0], [10, 0], [10, 20], [0, 20]]] } as GeometriaFeicao;
    const v = variaveisDaGuia(def.guia, g);
    expect(v['@area']).toBeCloseTo(200, 6);
    expect(v['@perimetro']).toBeCloseTo(60, 6);
    expect(v['@frente']).toBeCloseTo(10, 6);
    expect(v['@profundidade']).toBeCloseTo(20, 6);
    expect(v['@vertices']).toBe(4);
    expect(variaveisDaGuia('linha', { tipo: 'LineString', coordenadas: [[0, 0], [3, 4]] })['@comprimento']).toBeCloseTo(5, 9);
  });

  it('furos descontam da área e guia degenerada não quebra', () => {
    const comFuro = { tipo: 'Polygon', aneis: [[[0, 0], [10, 0], [10, 10], [0, 10]], [[2, 2], [4, 2], [4, 4], [2, 4]]] } as GeometriaFeicao;
    expect(variaveisDaGuia('poligono', comFuro)['@area']).toBeCloseTo(96, 6);
    const degenerada = { tipo: 'Polygon', aneis: [[[1, 1], [1, 1], [1, 1]]] } as GeometriaFeicao;
    expect(() => variaveisDaGuia('poligono', degenerada)).not.toThrow();
    expect(variaveisDaGuia('poligono', degenerada)['@frente']).toBeUndefined();
  });

  it('o modo por área e "duas fileiras só se profundidade >= 12" funcionam numa definição', () => {
    const def = definir({
      nome: 'lotes', guia: 'poligono',
      parametros: [{ tipo: 'linear', id: 'areaLote', padrao: 50, min: 10, max: 1000 }],
      elementos: [{ id: 'lote', geometria: '@acao', nome: 'Lote {chave}' }],
      acoes: [{ tipo: 'dividir', de: '@guia', partes: 'max(1; floor(@area / areaLote))', gera: 'lote' }]
    });
    const r = avaliarBloco(def, { guia: retangulo });
    expect(r.ok && r.membros).toHaveLength(4); // 200 / 50

    const duas = definir({
      nome: 'fileiras', guia: 'poligono',
      elementos: [{ id: 'fila', geometria: '@acao' }],
      acoes: [{ tipo: 'dividir', de: '@guia', partes: 'se(@profundidade >= 12; 2; 1)', angulo: 90, gera: 'fila' }]
    });
    const funda = avaliarBloco(duas, { guia: retangulo }); // profundidade 20
    expect(funda.ok && funda.membros).toHaveLength(2);
    const rasa = avaliarBloco(duas, { guia: poli([0, 0], [10, 0], [10, 8], [0, 8]) });
    expect(rasa.ok && rasa.membros).toHaveLength(1);
  });

  it('parâmetro calculado por fórmula usa a guia, e a assinatura não muda por causa dele', () => {
    const def = definir({
      nome: 'f', guia: 'poligono',
      parametros: [{ tipo: 'linear', id: 'dobro', padrao: 1, min: 0, max: 100000, formula: '@area * 2' }],
      elementos: [{ id: 'p', geometria: '@guia', nome: 'Dobro {dobro:0}' }]
    });
    const r = inserirBloco(def, { grupoId: 'g', camadaId: 'c', guia: retangulo });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(nomeDe(r.membros[0])).toMatch(/^Dobro \d+$/);
    expect(Number(nomeDe(r.membros[0])!.replace('Dobro ', ''))).toBeGreaterThan(300); // ~2 x 200 (o espaço geográfico distorce um pouco)
    expect(precisaRegerar(def, r.mestre)).toBe(false); // antes, o valor calculado sem a guia mudava a assinatura
    const g = regerarBloco(def, r.mestre, r.membros);
    expect(g.ok && g.regerou).toBe(false);
    // editar o mestre por fora da guia (parâmetros) não derruba o valor calculado guardado
    const m2 = mestreComParametros(def, r.mestre, {});
    expect(m2).not.toBeNull();
    expect(itensDoInspetor(def, (m2!.propriedades as Record<string, unknown>).grupo_params)[0].valor).not.toBe(1);
  });

  it('variável que a guia não tem é erro de definição', () => {
    expect(erros({ nome: 'x', guia: 'linha', acoes: [{ tipo: 'dividir', de: 'a', partes: '@area', gera: 'b' }], elementos: [{ id: 'a', geometria: '@guia' }, { id: 'b', geometria: '@acao' }] }))
      .toContain('@area');
    expect(erros({ nome: 'x', guia: 'ponto', parametros: [{ tipo: 'linear', id: 'a', padrao: 1, formula: '@comprimento' }] })).toContain('@comprimento');
  });
});

describe('parâmetro de texto e {marcadores}', () => {
  const RUA = definir({
    nome: 'texto', guia: 'linha',
    parametros: [
      { tipo: 'texto', id: 'nomeRua', padrao: 'Sem nome', maxCaracteres: 20 },
      { tipo: 'linear', id: 'largura', padrao: 6 }
    ],
    elementos: [
      { id: 'eixo', geometria: '@guia', nome: 'Rua {nomeRua} ({largura:1} m)', propriedades: { rotulo: 'R. {nomeRua}', detalhe: { texto: '{nomeRua}-{chave}', lista: ['{largura}'] } } },
      { id: 'placa', geometria: { tipo: 'Text', coordenada: [0, 0], texto: 'Placa: {nomeRua}' } }
    ]
  });

  it('entra no nome, nas propriedades (aninhadas) e no texto de um elemento Text', () => {
    const r = avaliarBloco(RUA, { guia: linha([0, 0], [30, 0]), parametros: { nomeRua: 'Av. Paulista', largura: 7.25 } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const eixo = r.membros.find((m) => m.elemento === 'eixo')!;
    expect(eixo.nome).toBe('Rua Av. Paulista (7.3 m)');
    expect(eixo.propriedades).toEqual({ rotulo: 'R. Av. Paulista', detalhe: { texto: 'Av. Paulista-1', lista: ['7.25'] } });
    const placa = r.membros.find((m) => m.elemento === 'placa')!;
    expect(placa.geometria.tipo === 'Text' && placa.geometria.texto).toBe('Placa: Av. Paulista');
  });

  it('usa o padrão sem valor, limita o tamanho e tira caracteres de controle', () => {
    const base = avaliarBloco(RUA, { guia: linha([0, 0], [30, 0]) });
    expect(base.ok && base.valores.nomeRua).toBe('Sem nome');
    const longo = avaliarBloco(RUA, { guia: linha([0, 0], [30, 0]), parametros: { nomeRua: '  ' + 'A'.repeat(50) + '\u0000\n' } });
    expect(longo.ok && String(longo.valores.nomeRua)).toHaveLength(20);
    const invalido = avaliarBloco(RUA, { guia: linha([0, 0], [30, 0]), parametros: { nomeRua: 42 } });
    expect(invalido.ok && invalido.valores.nomeRua).toBe('Sem nome');
    expect(invalido.ok && invalido.avisos.some((a) => a.includes('nomeRua'))).toBe(true);
  });

  it('texto com HTML vai como texto puro (o kit nunca interpreta)', () => {
    const r = avaliarBloco(RUA, { guia: linha([0, 0], [30, 0]), parametros: { nomeRua: '<img src=x onerror=alert(1)>' } });
    expect(r.ok && r.membros[0].nome).toContain('<img');
  });

  it('trocar o texto muda a assinatura e regera; o nome editado à mão é preservado', () => {
    const ins = inserirBloco(RUA, { grupoId: 'g', camadaId: 'c', guia: linha([0, 0], [30, 0]), parametros: { nomeRua: 'A' } });
    expect(ins.ok).toBe(true);
    if (!ins.ok) return;
    const novo = mestreComParametros(RUA, ins.mestre, { nomeRua: 'B' })!;
    expect(precisaRegerar(RUA, novo)).toBe(true);
    const g = regerarBloco(RUA, novo, ins.membros);
    expect(g.ok && g.regerou).toBe(true);
    if (!g.ok) return;
    expect(g.reconciliacao.atualizados.some((f) => nomeDe(f)?.includes('Rua B'))).toBe(true);
  });

  it('aparece no inspetor como texto e a tabela pode definir o valor', () => {
    expect(itensDoInspetor(RUA, { nomeRua: 'X' }).find((i) => i.id.endsWith('nomeRua'))).toMatchObject({ tipo: 'texto', valor: 'X' });
    const comTabela = definir({
      nome: 't', guia: 'ponto',
      parametros: [{ tipo: 'consulta', id: 'v', padrao: 'a' }, { tipo: 'texto', id: 'cod', padrao: '' }],
      tabela: [{ id: 'a', valores: { cod: 'AAA' } }, { id: 'b', valores: { cod: 'BBB' } }],
      elementos: [{ id: 'p', geometria: '@guia', nome: '{cod}' }]
    });
    const r = avaliarBloco(comTabela, { guia: { tipo: 'Point', coordenada: ORIGEM }, parametros: { v: 'b' } });
    expect(r.ok && r.membros[0].nome).toBe('BBB');
  });

  it('marcador desconhecido, id reservado e tipos errados são erros claros', () => {
    expect(erros({ nome: 'x', elementos: [{ id: 'a', geometria: '@guia', nome: 'Rua {semDono}' }] })).toContain('semDono');
    expect(erros({ nome: 'x', elementos: [{ id: 'a', geometria: '@guia', propriedades: { k: { j: '{outro}' } } }] })).toContain('outro');
    expect(erros({ nome: 'x', parametros: [{ tipo: 'texto', id: 'chave', padrao: '' }] })).toContain('reservado');
    expect(erros({ nome: 'x', parametros: [{ tipo: 'texto', id: 'a', padrao: 5 }] })).toContain('padrao');
    expect(erros({ nome: 'x', parametros: [{ tipo: 'texto', id: 'a', padrao: 'abc', maxCaracteres: 2 }] })).toContain('padrao');
    expect(erros({ nome: 'x', parametros: [{ tipo: 'texto', id: 'a', padrao: '', maxCaracteres: 9999 }] })).toContain('maxCaracteres');
    expect(erros({ nome: 'x', parametros: [{ tipo: 'texto', id: 'a', padrao: '' }], tabela: [{ id: 'l', valores: { a: 3 } }] })).toContain('texto');
    // JSON dentro de uma propriedade não é marcador
    expect(validarDefinicao({ nome: 'x', elementos: [{ id: 'a', geometria: '@guia', propriedades: { j: '{"a":1}' } }] }).ok).toBe(true);
  });

  it('interpolarTexto deixa o desconhecido como está e formata números', () => {
    const v = (n: string): number | string | undefined => ({ a: 1.23456789, b: 'x' } as Record<string, number | string>)[n];
    expect(interpolarTexto('{a} {a:2} {b} {z}', v)).toBe('1.234568 1.23 x {z}');
  });
});

describe('elemento auxiliar', () => {
  it('serve de fonte para as ações mas não vira membro', () => {
    const def = definir({
      nome: 'aux', guia: 'poligono',
      elementos: [
        { id: 'miolo', geometria: '@acao', auxiliar: true },
        { id: 'lote', geometria: '@acao', nome: 'Lote {chave}' }
      ],
      acoes: [
        { tipo: 'deslocar-paralelo', de: '@guia', distancia: 2, lados: ['esquerda'], gera: 'miolo' },
        { tipo: 'dividir', de: 'miolo', partes: 3, gera: 'lote' }
      ]
    });
    const r = avaliarBloco(def, { guia: poli([0, 0], [30, 0], [30, 20], [0, 20]) });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.membros.every((m) => m.elemento === 'lote')).toBe(true);
    expect(r.membros).toHaveLength(3);
    const total = r.membros.reduce((s, m) => s + areaM2(m.geometria), 0);
    expect(total).toBeGreaterThan(24 * 16 * 0.97); // o miolo (26 x 16 = 416 m²... recuo de 2 m em cada lado = 26 x 16)
    expect(total).toBeLessThan(26 * 16 * 1.03);
  });

  it('um elemento fixo auxiliar também não aparece, e "auxiliar" precisa ser booleano', () => {
    const def = definir({
      nome: 'aux2', guia: 'ponto',
      elementos: [{ id: 'a', geometria: { tipo: 'Point', coordenada: [0, 0] }, auxiliar: true }, { id: 'b', geometria: '@guia' }]
    });
    const r = avaliarBloco(def, { guia: { tipo: 'Point', coordenada: ORIGEM } });
    expect(r.ok && r.membros.map((m) => m.elemento)).toEqual(['b']);
    expect(erros({ nome: 'x', elementos: [{ id: 'a', geometria: '@guia', auxiliar: 'sim' }] })).toContain('auxiliar');
  });
});

describe('ação corredor (linha → polígono com largura)', () => {
  it('faixaDeLinha: reta, deslocada, quina em mitra e chanfro na ponta aguda', () => {
    const reta = faixaDeLinha([[0, 0], [10, 0]], 0, 4)!;
    expect(reta).toHaveLength(4);
    const area = (a: Par[]): number => Math.abs(a.reduce((s, p, i) => s + p[0] * a[(i + 1) % a.length][1] - a[(i + 1) % a.length][0] * p[1], 0)) / 2;
    expect(area(reta)).toBeCloseTo(40, 9);
    // deslocada 5 m para a esquerda: a faixa fica entre y = 3 e y = 7
    const des = faixaDeLinha([[0, 0], [10, 0]], 5, 4)!;
    expect(Math.min(...des.map((p) => p[1]))).toBeCloseTo(3, 9);
    expect(Math.max(...des.map((p) => p[1]))).toBeCloseTo(7, 9);
    // para a direita (negativo)
    expect(Math.max(...faixaDeLinha([[0, 0], [10, 0]], -5, 4)!.map((p) => p[1]))).toBeCloseTo(-3, 9);
    // quina de 90°: mitra tem 6 pontos (3 por lado, nenhum a mais) e a área é a de duas pernas de 4 m
    const l = faixaDeLinha([[0, 0], [10, 0], [10, 10]], 0, 4)!;
    expect(l).toHaveLength(6);
    expect(area(l)).toBeCloseTo(80, 6); // quina em mitra: área = comprimento do eixo (20) x largura (4)
    // ponta muito aguda: o chanfro evita a ponta quilométrica
    const aguda = faixaDeLinha([[0, 0], [100, 0], [0, 2]], 0, 4, 4)!;
    expect(Math.max(...aguda.map((p) => p[0]))).toBeLessThan(110);
  });

  it('entradas degeneradas devolvem null sem lançar', () => {
    expect(faixaDeLinha([], 0, 4)).toBeNull();
    expect(faixaDeLinha([[0, 0]], 0, 4)).toBeNull();
    expect(faixaDeLinha([[0, 0], [0, 0]], 0, 4)).toBeNull();
    expect(faixaDeLinha([[0, 0], [10, 0]], 0, 0)).toBeNull();
    expect(faixaDeLinha([[0, 0], [10, 0]], 0, -3)).toBeNull();
    expect(faixaDeLinha([[0, 0], [10, 0]], Number.NaN, 3)).toBeNull();
    expect(faixaDeLinha([[0, 0], [Number.POSITIVE_INFINITY, 0]], 0, 3)).toBeNull();
    expect(faixaDeLinha([[0, 0], [10, 0], [0, 0]], 0, 2)).not.toBeUndefined(); // volta sobre si mesma: não pode lançar
  });

  it('gera pista e calçadas de um eixo, tudo por parâmetros (nada de "rua" no kit)', () => {
    const def = definir({
      nome: 'via', guia: 'linha',
      parametros: [{ tipo: 'linear', id: 'pista', padrao: 7 }, { tipo: 'linear', id: 'calcada', padrao: 2 }],
      elementos: [
        { id: 'eixo', geometria: '@guia' },
        { id: 'asfalto', geometria: '@acao' },
        { id: 'calcadaEsq', geometria: '@acao' },
        { id: 'calcadaDir', geometria: '@acao' }
      ],
      acoes: [
        { tipo: 'corredor', de: '@guia', largura: 'pista', gera: 'asfalto' },
        { tipo: 'corredor', de: '@guia', largura: 'calcada', deslocamento: 'pista / 2 + calcada / 2', gera: 'calcadaEsq' },
        { tipo: 'corredor', de: '@guia', largura: 'calcada', deslocamento: '-(pista / 2 + calcada / 2)', gera: 'calcadaDir' }
      ]
    });
    const r = avaliarBloco(def, { guia: linha([0, 0], [100, 0]) });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const por = (e: string) => r.membros.find((m) => m.elemento === e)!;
    expect(areaM2(por('asfalto').geometria)).toBeCloseTo(700, -1);
    expect(areaM2(por('calcadaEsq').geometria)).toBeCloseTo(200, -1);
    // a calçada esquerda fica ao norte (esquerda de quem anda para leste) e a direita, ao sul
    const norte = (g: GeometriaFeicao): number => (g.tipo === 'Polygon' ? g.aneis[0].reduce((s, p) => s + p[0], 0) / g.aneis[0].length : 0);
    expect(norte(por('calcadaEsq').geometria)).toBeGreaterThan(norte(por('asfalto').geometria));
    expect(norte(por('calcadaDir').geometria)).toBeLessThan(norte(por('asfalto').geometria));
    // a largura é paramétrica: editar muda tudo coerentemente
    const larga = avaliarBloco(def, { guia: linha([0, 0], [100, 0]), parametros: { pista: 10 } });
    expect(larga.ok && areaM2(larga.membros.find((m) => m.elemento === 'asfalto')!.geometria)).toBeCloseTo(1000, -1);
  });

  it('ao redor de uma linha com curva continua sendo um polígono válido e sem rebarba', () => {
    const def = definir({
      nome: 'curva', guia: 'linha',
      elementos: [{ id: 'f', geometria: '@acao' }],
      acoes: [{ tipo: 'corredor', de: '@guia', largura: 6, gera: 'f' }]
    });
    const r = avaliarBloco(def, { guia: linha([0, 0], [50, 0], [80, 30], [80, 80]) });
    expect(r.ok && r.membros).toHaveLength(1);
    if (r.ok) {
      const g = r.membros[0].geometria;
      expect(g.tipo).toBe('Polygon');
      expect(areaM2(g)).toBeGreaterThan(6 * 140); // eixo: 50 + 42,4 + 50 m, em mitra: área = eixo x largura
      expect(areaM2(g)).toBeLessThan(6 * 146);
    }
  });

  it('validação: exige guia linha com "@guia", largura e elemento @acao; largura inválida só avisa', () => {
    expect(erros({ nome: 'x', guia: 'poligono', elementos: [{ id: 'f', geometria: '@acao' }], acoes: [{ tipo: 'corredor', de: '@guia', largura: 3, gera: 'f' }] })).toContain('corredor');
    expect(erros({ nome: 'x', guia: 'linha', elementos: [{ id: 'f', geometria: '@acao' }], acoes: [{ tipo: 'corredor', de: '@guia', gera: 'f' }] })).toContain('largura');
    expect(erros({ nome: 'x', guia: 'linha', elementos: [{ id: 'f', geometria: '@guia' }], acoes: [{ tipo: 'corredor', de: '@guia', largura: 3, gera: 'f' }] })).toContain('corredor');
    const def = definir({ nome: 'x', guia: 'linha', parametros: [{ tipo: 'linear', id: 'l', padrao: 0 }], elementos: [{ id: 'f', geometria: '@acao' }], acoes: [{ tipo: 'corredor', de: '@guia', largura: 'l', gera: 'f' }] });
    const r = avaliarBloco(def, { guia: linha([0, 0], [10, 0]) });
    expect(r.ok && r.membros).toHaveLength(0);
    expect(r.ok && r.avisos.some((a) => a.includes('corredor'))).toBe(true);
  });

  it('um corredor pode alimentar um dividir (quadra → lotes) por elemento auxiliar', () => {
    const def = definir({
      nome: 'q', guia: 'linha',
      elementos: [{ id: 'faixa', geometria: '@acao', auxiliar: true }, { id: 'lote', geometria: '@acao', nome: 'L{chave}' }],
      acoes: [
        { tipo: 'corredor', de: '@guia', largura: 20, gera: 'faixa' },
        { tipo: 'dividir', de: 'faixa', comprimento: 10, gera: 'lote' }
      ]
    });
    const r = avaliarBloco(def, { guia: linha([0, 0], [50, 0]) });
    expect(r.ok && r.membros).toHaveLength(5);
  });
});

describe('visibilidade/consulta nas fórmulas', () => {
  it('entram pela posição do estado escolhido', () => {
    const def = definir({
      nome: 'modo', guia: 'poligono',
      parametros: [{ tipo: 'visibilidade', id: 'modo', estados: ['porFrente', 'porArea'], padrao: 'porFrente' }],
      elementos: [{ id: 'p', geometria: '@acao' }],
      acoes: [{ tipo: 'dividir', de: '@guia', partes: 'se(modo == 1; 4; 2)', gera: 'p' }]
    });
    const g = poli([0, 0], [20, 0], [20, 10], [0, 10]);
    const a = avaliarBloco(def, { guia: g });
    const b = avaliarBloco(def, { guia: g, parametros: { modo: 'porArea' } });
    expect(a.ok && a.membros).toHaveLength(2);
    expect(b.ok && b.membros).toHaveLength(4);
  });
});
