import { describe, it, expect } from 'vitest';
import {
  validarDefinicao, avaliarBloco, inserirBloco, regerarBloco, precisaRegerar, mestreComParametros, reconciliar,
  indexarGrupos, expandirSelecao, expandirExclusao, bloqueioDoGrupo, explodirGrupo, lerMarcasDeBloco,
  mapaParaLocal, localParaMapa, type DefinicaoBloco, type MembroGerado
} from '../src/gerencigeo-canvas/blocos';
import type { Feicao, GeometriaFeicao, Par } from '../src/gerencigeo-canvas/feature_types';
import { ESPACO_GEOGRAFICO } from '../src/gerencigeo-canvas/espaco/espaco_geografico';

const ORIGEM: Par = [-23.55, -46.63];
const M_POR_GRAU_LAT = 111_320;

/** Ponto a (leste, norte) metros da origem, só para montar fixtures. */
function xy(leste: number, norte: number): Par {
  return ESPACO_GEOGRAFICO.planoLocal(ORIGEM).deXY([leste, norte]);
}
const linha = (...pts: Array<[number, number]>): GeometriaFeicao => ({ tipo: 'LineString', coordenadas: pts.map(([x, y]) => xy(x, y)) });
const poli = (...pts: Array<[number, number]>): GeometriaFeicao => ({ tipo: 'Polygon', aneis: [pts.map(([x, y]) => xy(x, y))] });
const ponto = (x: number, y: number): GeometriaFeicao => ({ tipo: 'Point', coordenada: xy(x, y) });

function definir(bruta: Record<string, unknown>): DefinicaoBloco {
  const r = validarDefinicao(bruta);
  if (!r.ok || !r.definicao) throw new Error(r.erros.join('; '));
  return r.definicao;
}

/** Bloco genérico "faixa": linha-guia + duas bordas paralelas (a largura é parâmetro). Nada de rua: é só geometria. */
const FAIXA = definir({
  nome: 'faixa', guia: 'linha',
  parametros: [{ tipo: 'linear', id: 'largura', padrao: 6, min: 1, max: 50 }],
  elementos: [
    { id: 'eixo', geometria: '@guia', nome: 'Eixo' },
    { id: 'borda', geometria: '@acao', nome: 'Borda {chave}', estilo: { corTraco: '#111' } }
  ],
  acoes: [{ tipo: 'deslocar-paralelo', de: '@guia', distancia: 'largura / 2', lados: ['esquerda', 'direita'], gera: 'borda' }]
});

/** Bloco "parcelas": polígono-guia dividido em N partes (a quantidade é parâmetro). */
const PARCELAS = definir({
  nome: 'parcelas', guia: 'poligono',
  parametros: [{ tipo: 'linear', id: 'n', padrao: 4, min: 1, max: 200, passo: 1 }],
  elementos: [{ id: 'parte', geometria: '@acao', nome: 'Parte {chave}' }],
  acoes: [{ tipo: 'dividir', de: '@guia', partes: 'n', gera: 'parte' }]
});

function metros(a: Par, b: Par): number {
  const [x, y] = ESPACO_GEOGRAFICO.planoLocal(a).paraXY(b);
  return Math.hypot(x, y);
}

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

describe('transformação local ↔ mapa', () => {
  it('ida e volta devolve a geometria original', () => {
    const g = poli([0, 0], [30, 0], [30, 20], [0, 20]);
    const orig = (g as { aneis: Par[][] }).aneis[0][0];
    const volta = localParaMapa(mapaParaLocal(g, orig, ESPACO_GEOGRAFICO), orig, ESPACO_GEOGRAFICO) as { aneis: Par[][] };
    volta.aneis[0].forEach((p, i) => {
      expect(p[0]).toBeCloseTo((g as { aneis: Par[][] }).aneis[0][i][0], 9);
      expect(p[1]).toBeCloseTo((g as { aneis: Par[][] }).aneis[0][i][1], 9);
    });
  });
});

describe('avaliarBloco: deslocar-paralelo (faixa)', () => {
  it('gera o eixo e duas bordas a meia largura, com chaves esquerda/direita', () => {
    const guia = linha([0, 0], [100, 0]);
    const r = avaliarBloco(FAIXA, { guia, parametros: { largura: 10 } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.membros.map((m) => `${m.elemento}/${m.chave}`).sort()).toEqual(['borda/direita', 'borda/esquerda', 'eixo/1']);
    const esq = r.membros.find((m) => m.chave === 'esquerda')!.geometria as { coordenadas: Par[] };
    const dir = r.membros.find((m) => m.chave === 'direita')!.geometria as { coordenadas: Par[] };
    // a distância entre as duas bordas é a largura
    expect(metros(esq.coordenadas[0], dir.coordenadas[0])).toBeCloseTo(10, 1);
    // e cada uma está a 5 m do eixo
    expect(metros(esq.coordenadas[0], xy(0, 0))).toBeCloseTo(5, 1);
    expect(r.membros.find((m) => m.chave === 'esquerda')!.nome).toBe('Borda esquerda');
  });

  it('é determinística: duas avaliações dão exatamente o mesmo resultado', () => {
    const guia = linha([0, 0], [50, 10], [90, 40]);
    const a = avaliarBloco(FAIXA, { guia, parametros: { largura: 8 } });
    const b = avaliarBloco(FAIXA, { guia, parametros: { largura: 8 } });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('mudar a largura move as bordas e mantém as chaves', () => {
    const guia = linha([0, 0], [100, 0]);
    const a = avaliarBloco(FAIXA, { guia, parametros: { largura: 4 } });
    const b = avaliarBloco(FAIXA, { guia, parametros: { largura: 20 } });
    if (!a.ok || !b.ok) throw new Error('falhou');
    expect(a.membros.map((m) => m.chave)).toEqual(b.membros.map((m) => m.chave));
    const pa = (a.membros.find((m) => m.chave === 'esquerda')!.geometria as { coordenadas: Par[] }).coordenadas[0];
    const pb = (b.membros.find((m) => m.chave === 'esquerda')!.geometria as { coordenadas: Par[] }).coordenadas[0];
    expect(metros(pa, pb)).toBeCloseTo(8, 1);
  });
});

describe('avaliarBloco: dividir (parcelas)', () => {
  it('divide o retângulo em N partes de mesma área, ordenadas e com chaves estáveis', () => {
    const guia = poli([0, 0], [100, 0], [100, 30], [0, 30]);
    const r = avaliarBloco(PARCELAS, { guia, parametros: { n: 5 } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.membros).toHaveLength(5);
    expect(r.membros.map((m) => m.chave)).toEqual(['01', '02', '03', '04', '05']);
    for (const m of r.membros) expect(areaM2(m.geometria)).toBeCloseTo(600, -1);
    const total = r.membros.reduce((s, m) => s + areaM2(m.geometria), 0);
    expect(total).toBeCloseTo(3000, -1);
  });

  it('por comprimento: 100 m a cada 25 m dá 4 partes', () => {
    const def = definir({
      nome: 'por-comprimento', guia: 'poligono', parametros: [],
      elementos: [{ id: 'p', geometria: '@acao' }],
      acoes: [{ tipo: 'dividir', de: '@guia', comprimento: 25, gera: 'p' }]
    });
    const r = avaliarBloco(def, { guia: poli([0, 0], [100, 0], [100, 30], [0, 30]) });
    expect(r.ok && r.membros.length).toBe(4);
  });

  it('1 parte devolve o próprio polígono; guia de tipo errado é recusada', () => {
    const guia = poli([0, 0], [10, 0], [10, 10], [0, 10]);
    const um = avaliarBloco(PARCELAS, { guia, parametros: { n: 1 } });
    expect(um.ok && um.membros).toHaveLength(1);
    const errada = avaliarBloco(PARCELAS, { guia: linha([0, 0], [1, 1]) });
    expect(errada).toMatchObject({ ok: false, motivo: 'guia-invalida' });
  });
});

describe('avaliarBloco: matriz, mover, escalar, girar, inverter e visibilidade', () => {
  const CERCA = definir({
    nome: 'cerca', guia: 'linha',
    parametros: [{ tipo: 'linear', id: 'vao', padrao: 10, min: 1 }],
    elementos: [{ id: 'poste', geometria: { tipo: 'Circle', centro: [0, 0], raioMetros: 0.2 } }],
    acoes: [{ tipo: 'matriz', elemento: 'poste', modo: 'ao-longo-da-guia', passo: 'vao' }]
  });

  it('matriz ao longo da guia: um poste a cada vão, incluindo a ponta', () => {
    const r = avaliarBloco(CERCA, { guia: linha([0, 0], [50, 0]), parametros: { vao: 10 } });
    expect(r.ok && r.membros).toHaveLength(6);
    if (!r.ok) return;
    const ultimo = r.membros[5].geometria as { centro: Par };
    expect(metros(ultimo.centro, xy(50, 0))).toBeLessThan(0.05);
  });

  it('matriz retangular em grade', () => {
    const def = definir({
      nome: 'grade', guia: 'ponto',
      parametros: [{ tipo: 'linear', id: 'p', padrao: 3 }],
      elementos: [{ id: 'v', geometria: { tipo: 'Point', coordenada: [0, 0] } }],
      acoes: [{ tipo: 'matriz', elemento: 'v', modo: 'retangular', contagem: 4, linhas: 3, passo: 'p', passoLinha: 5 }]
    });
    const r = avaliarBloco(def, { guia: ponto(0, 0) });
    expect(r.ok && r.membros).toHaveLength(12);
    if (!r.ok) return;
    expect(new Set(r.membros.map((m) => m.chave)).size).toBe(12);
  });

  const PLACA = definir({
    nome: 'placa', guia: 'ponto',
    comportamento: { escalaUniforme: true },
    parametros: [
      { tipo: 'linear', id: 'altura', padrao: 2, min: 0, max: 10 },
      { tipo: 'visibilidade', id: 'modo', estados: ['simples', 'dupla'], padrao: 'simples' },
      { tipo: 'inverter', id: 'inv', padrao: false }
    ],
    elementos: [
      { id: 'poste', geometria: { tipo: 'LineString', coordenadas: [[0, 0], [0, 1]] } },
      { id: 'a', geometria: { tipo: 'Point', coordenada: [1, 0] }, estado: ['dupla'] },
      { id: 'b', geometria: { tipo: 'Point', coordenada: [1, 0] }, estado: ['simples', 'dupla'] }
    ],
    acoes: [
      { tipo: 'mover', elementos: ['poste'], parametro: 'altura', direcao: [0, 1] },
      { tipo: 'inverter', elementos: ['b'], parametro: 'inv', eixo: 'horizontal' }
    ]
  });

  it('visibilidade filtra elementos pelo estado', () => {
    const s = avaliarBloco(PLACA, { guia: ponto(0, 0), parametros: { modo: 'simples' } });
    const d = avaliarBloco(PLACA, { guia: ponto(0, 0), parametros: { modo: 'dupla' } });
    expect(s.ok && s.membros.map((m) => m.elemento).sort()).toEqual(['b', 'poste']);
    expect(d.ok && d.membros.map((m) => m.elemento).sort()).toEqual(['a', 'b', 'poste']);
  });

  it('mover desloca pelo valor do parâmetro (em metros, para o norte)', () => {
    const r = avaliarBloco(PLACA, { guia: ponto(0, 0), parametros: { altura: 5 } });
    if (!r.ok) throw new Error('falhou');
    const poste = r.membros.find((m) => m.elemento === 'poste')!.geometria as { coordenadas: Par[] };
    expect(metros(poste.coordenadas[0], xy(0, 5))).toBeLessThan(0.01);
  });

  it('a rotação da instância gira todos os membros em torno do ponto base', () => {
    const r = avaliarBloco(PLACA, { guia: ponto(0, 0), parametros: { altura: 0, modo: 'simples' }, xf: { rotacao: 90 } });
    if (!r.ok) throw new Error('falhou');
    const b = r.membros.find((m) => m.elemento === 'b')!.geometria as { coordenada: Par };
    // (1, 0) girado 90° anti-horário vira (0, 1): 1 m ao norte
    expect(metros(b.coordenada, xy(0, 1))).toBeLessThan(0.01);
  });

  it('escala e espelho da instância valem; escalaUniforme ignora escalaY', () => {
    const r = avaliarBloco(PLACA, { guia: ponto(0, 0), parametros: { altura: 0 }, xf: { escalaX: 3, escalaY: 9, espelhoX: true } });
    if (!r.ok) throw new Error('falhou');
    const b = r.membros.find((m) => m.elemento === 'b')!.geometria as { coordenada: Par };
    expect(metros(b.coordenada, xy(-3, 0))).toBeLessThan(0.01);
  });

  it('inverter espelha o elemento quando o parâmetro está ligado', () => {
    const lig = avaliarBloco(PLACA, { guia: ponto(0, 0), parametros: { altura: 0, inv: true } });
    if (!lig.ok) throw new Error('falhou');
    const b = lig.membros.find((m) => m.elemento === 'b')!.geometria as { coordenada: Par };
    expect(metros(b.coordenada, xy(-1, 0))).toBeLessThan(0.01);
  });
});

describe('avaliarBloco: robustez', () => {
  it('guia inválida (null, NaN, vazia, tipo errado) vira erro estruturado, nunca exceção', () => {
    for (const guia of [null, undefined, {}, { tipo: 'LineString', coordenadas: [] }, { tipo: 'LineString', coordenadas: [[NaN, 0], [1, 1]] }, { tipo: 'Point', coordenada: [0, 0] }]) {
      const r = avaliarBloco(FAIXA, { guia: guia as never });
      expect(r.ok).toBe(false);
    }
    expect(avaliarBloco(FAIXA, null as never)).toMatchObject({ ok: false });
  });

  it('parâmetros hostis caem nos padrões e a avaliação segue', () => {
    const r = avaliarBloco(FAIXA, { guia: linha([0, 0], [10, 0]), parametros: { largura: 'lixo' } });
    expect(r.ok).toBe(true);
    expect(r.ok && r.avisos.length).toBeGreaterThan(0);
  });

  it('respeita o limite de membros', () => {
    const def = definir({
      nome: 'enorme', guia: 'ponto', parametros: [{ tipo: 'linear', id: 'n', padrao: 10, max: 100000 }],
      elementos: [{ id: 'p', geometria: { tipo: 'Point', coordenada: [0, 0] } }],
      acoes: [{ tipo: 'matriz', elemento: 'p', modo: 'retangular', contagem: 'n', linhas: 'n', passo: 1, passoLinha: 1 }]
    });
    const r = avaliarBloco(def, { guia: ponto(0, 0), parametros: { n: 1000 } }, { maxMembros: 500 });
    expect(r).toMatchObject({ ok: false, motivo: 'limite-membros' });
  });

  it('prazo cooperativo estoura com relógio injetado', () => {
    let t = 0;
    const def = definir({
      nome: 'lento', guia: 'ponto', parametros: [],
      elementos: [{ id: 'p', geometria: { tipo: 'Point', coordenada: [0, 0] } }],
      acoes: [{ tipo: 'matriz', elemento: 'p', modo: 'retangular', contagem: 2000, passo: 1 }]
    });
    const r = avaliarBloco(def, { guia: ponto(0, 0) }, { prazoMs: 10, agora: () => (t += 5) });
    expect(r).toMatchObject({ ok: false, motivo: 'prazo-estourado' });
  });

  it('10 000 membros avaliam em tempo razoável', () => {
    const def = definir({
      nome: 'mil', guia: 'ponto', parametros: [],
      elementos: [{ id: 'p', geometria: { tipo: 'Point', coordenada: [0, 0] } }],
      acoes: [{ tipo: 'matriz', elemento: 'p', modo: 'retangular', contagem: 100, linhas: 100, passo: 1, passoLinha: 1 }]
    });
    const t0 = performance.now();
    const r = avaliarBloco(def, { guia: ponto(0, 0) }, { maxMembros: 20000 });
    expect(r.ok && r.membros.length).toBe(10000);
    expect(performance.now() - t0).toBeLessThan(2000);
  });
});

describe('inserir e regerar', () => {
  it('insere mestre e membros com marcas, ids estáveis e assinatura', () => {
    const r = inserirBloco(FAIXA, { grupoId: 'g1', camadaId: 'vias', guia: linha([0, 0], [100, 0]), parametros: { largura: 8 } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.mestre.id).toBe('g1');
    expect(r.membros.map((m) => m.id).sort()).toEqual(['g1:borda:direita', 'g1:borda:esquerda', 'g1:eixo:1']);
    const mm = lerMarcasDeBloco(r.mestre)!;
    expect(mm).toMatchObject({ grupoId: 'g1', tipo: 'faixa', papel: 'mestre', versao: 1, params: { largura: 8 } });
    expect(mm.sig).toBeTruthy();
    expect(precisaRegerar(FAIXA, r.mestre)).toBe(false);
  });

  it('mudar parâmetro ou geometria exige regerar; renomear não', () => {
    const r = inserirBloco(FAIXA, { grupoId: 'g1', camadaId: 'vias', guia: linha([0, 0], [100, 0]), propriedades: { nome: 'Rua A' } });
    if (!r.ok) throw new Error('falhou');
    expect(precisaRegerar(FAIXA, { ...r.mestre, propriedades: { ...r.mestre.propriedades, nome: 'Outro' } })).toBe(false);
    expect(precisaRegerar(FAIXA, { ...r.mestre, geometria: linha([0, 0], [100, 5]) })).toBe(true);
    const m2 = mestreComParametros(FAIXA, r.mestre, { largura: 12 })!;
    expect(precisaRegerar(FAIXA, m2)).toBe(true);
  });

  it('regerar sem mudança não faz nada; com mudança devolve só o diff', () => {
    const r = inserirBloco(FAIXA, { grupoId: 'g1', camadaId: 'vias', guia: linha([0, 0], [100, 0]) });
    if (!r.ok) throw new Error('falhou');
    const parado = regerarBloco(FAIXA, r.mestre, r.membros);
    expect(parado).toMatchObject({ ok: true, regerou: false });
    const m2 = mestreComParametros(FAIXA, r.mestre, { largura: 14 })!;
    const g = regerarBloco(FAIXA, m2, r.membros);
    expect(g.ok && g.regerou).toBe(true);
    if (!g.ok) return;
    expect(g.reconciliacao.criados).toHaveLength(0);
    expect(g.reconciliacao.removidos).toHaveLength(0);
    expect(g.reconciliacao.atualizados.map((f) => f.id).sort()).toEqual(['g1:borda:direita', 'g1:borda:esquerda']); // o eixo não mudou
    expect(lerMarcasDeBloco(g.mestre)!.sig).not.toBe(lerMarcasDeBloco(r.mestre)!.sig);
    expect(precisaRegerar(FAIXA, g.mestre)).toBe(false);
  });

  it('regerar com mestre de outro bloco, ou feição sem marcas, devolve erro', () => {
    expect(regerarBloco(FAIXA, { id: 'x', camadaId: 'c', geometria: ponto(0, 0), propriedades: {} }, [])).toMatchObject({ ok: false });
    expect(inserirBloco(FAIXA, { grupoId: '', camadaId: 'c', guia: linha([0, 0], [1, 1]) })).toMatchObject({ ok: false });
    expect(inserirBloco(FAIXA, null as never)).toMatchObject({ ok: false });
  });
});

describe('reconciliação: chaves estáveis e merge de 3 vias', () => {
  function inserir(def: DefinicaoBloco, guia: GeometriaFeicao, parametros?: unknown): { mestre: Feicao; membros: Feicao[] } {
    const r = inserirBloco(def, { grupoId: 'g', camadaId: 'c', guia, parametros });
    if (!r.ok) throw new Error(r.detalhe);
    return r;
  }
  const retangulo = poli([0, 0], [100, 0], [100, 30], [0, 30]);

  it('mudar a quantidade de partes preserva os atributos dos que continuam (por chave, não por ordem)', () => {
    const { mestre, membros } = inserir(PARCELAS, retangulo, { n: 4 });
    // o usuário preenche atributos próprios da parte 02 e renomeia a 03
    const editados = membros.map((f) => {
      const m = lerMarcasDeBloco(f)!;
      if (m.chave === '02') return { ...f, propriedades: { ...f.propriedades, proprietario: 'Maria' } };
      if (m.chave === '03') return { ...f, propriedades: { ...f.propriedades, nome: 'Casa do João' } };
      return f;
    });
    const m6 = mestreComParametros(PARCELAS, mestre, { n: 6 })!;
    const g = regerarBloco(PARCELAS, m6, editados);
    if (!g.ok) throw new Error(g.detalhe);
    const por = new Map([...editados, ...g.reconciliacao.atualizados, ...g.reconciliacao.criados].map((f) => [f.id, f]));
    expect(g.reconciliacao.criados.length).toBeGreaterThan(0);
    // a chave "02" ainda existe e mantém o dono; o nome editado também fica
    expect(por.get('g:parte:02')!.propriedades.proprietario).toBe('Maria');
    expect(por.get('g:parte:03')!.propriedades.nome).toBe('Casa do João');
    // a que não foi editada recebe o nome novo gerado
    expect(por.get('g:parte:01')!.propriedades.nome).toBe('Parte 01');
  });

  it('diminuir a quantidade remove as chaves que sobraram', () => {
    const { mestre, membros } = inserir(PARCELAS, retangulo, { n: 5 });
    const g = regerarBloco(PARCELAS, mestreComParametros(PARCELAS, mestre, { n: 3 })!, membros);
    if (!g.ok) throw new Error(g.detalhe);
    expect(g.reconciliacao.removidos.map((r) => r.id).sort()).toEqual(['g:parte:04', 'g:parte:05']);
  });

  it('o que o usuário mudou (cor, nome) sobrevive; o que ele não mexeu acompanha o gerador', () => {
    const { mestre, membros } = inserir(FAIXA, linha([0, 0], [100, 0]));
    const editados = membros.map((f) => (f.id === 'g:borda:esquerda' ? { ...f, estilo: { ...f.estilo, corTraco: '#ff0000' } } : f));
    // a definição evolui (v2): bordas agora têm outra cor padrão
    const v2 = definir({
      nome: 'faixa', versao: 2, guia: 'linha',
      parametros: [{ tipo: 'linear', id: 'largura', padrao: 6, min: 1, max: 50 }],
      elementos: [
        { id: 'eixo', geometria: '@guia', nome: 'Eixo' },
        { id: 'borda', geometria: '@acao', nome: 'Borda {chave}', estilo: { corTraco: '#00aa00' } }
      ],
      acoes: [{ tipo: 'deslocar-paralelo', de: '@guia', distancia: 'largura / 2', lados: ['esquerda', 'direita'], gera: 'borda' }]
    });
    const g = regerarBloco(v2, mestre, editados);
    if (!g.ok) throw new Error(g.detalhe);
    expect(g.regerou).toBe(true); // a versão mudou
    const por = new Map(g.reconciliacao.atualizados.map((f) => [f.id, f]));
    expect(por.get('g:borda:esquerda')?.estilo?.corTraco ?? '#ff0000').toBe('#ff0000');
    expect(por.get('g:borda:direita')!.estilo?.corTraco).toBe('#00aa00');
  });

  it('propriedades que o gerador não conhece nunca são tocadas', () => {
    const { mestre, membros } = inserir(FAIXA, linha([0, 0], [100, 0]));
    const editados = membros.map((f) => ({ ...f, propriedades: { ...f.propriedades, dado_do_app: { a: 1 } } }));
    const g = regerarBloco(FAIXA, mestreComParametros(FAIXA, mestre, { largura: 20 })!, editados);
    if (!g.ok) throw new Error(g.detalhe);
    for (const f of g.reconciliacao.atualizados) expect(f.propriedades.dado_do_app).toEqual({ a: 1 });
  });

  it('dados legados (sem chave nem baseline): casa por ordem, mantém o que o usuário tem, nome automático é trocado', () => {
    const def = PARCELAS;
    const guia = retangulo;
    const gerado = avaliarBloco(def, { guia, parametros: { n: 3 } });
    if (!gerado.ok) throw new Error('falhou');
    const legados: Feicao[] = gerado.membros.map((m: MembroGerado, i) => ({
      id: `velho-${i}`, camadaId: 'c', geometria: m.geometria,
      propriedades: {
        grupo_id: 'g', grupo_tipo: 'parcelas', grupo_papel: 'parte',
        nome: i === 0 ? 'Lote 1 (auto)' : 'Nome manual', ...(i === 0 ? { nome_auto: true } : {}), dono: `d${i}`
      }
    }));
    const mestre: Feicao = {
      id: 'g', camadaId: 'c', geometria: guia,
      propriedades: { grupo_id: 'g', grupo_tipo: 'parcelas', grupo_papel: 'mestre', grupo_params: '{"n":3}' }
    };
    expect(precisaRegerar(def, mestre)).toBe(true); // legado sempre migra uma vez
    const g = regerarBloco(def, mestre, legados);
    if (!g.ok) throw new Error(g.detalhe);
    const por = new Map(g.reconciliacao.atualizados.map((f) => [f.id, f]));
    expect(g.reconciliacao.criados).toHaveLength(0);
    expect(por.get('velho-0')!.propriedades.nome).toBe('Parte 01'); // era automático
    expect(por.get('velho-0')!.propriedades.nome_auto).toBeUndefined();
    expect(por.get('velho-1')?.propriedades.nome ?? 'Nome manual').toBe('Nome manual');
    expect(por.get('velho-2')?.propriedades.dono ?? 'd2').toBe('d2');
    // o texto de grupo_params continua texto no mestre
    expect(typeof g.mestre.propriedades.grupo_params).toBe('string');
  });

  it('membro bloqueado órfão fica, marcado; os outros saem', () => {
    const { mestre, membros } = inserir(PARCELAS, retangulo, { n: 4 });
    const travados = membros.map((f) => (f.id === 'g:parte:04' ? { ...f, bloqueada: true } : f));
    const g = regerarBloco(PARCELAS, mestreComParametros(PARCELAS, mestre, { n: 2 })!, travados);
    if (!g.ok) throw new Error(g.detalhe);
    expect(g.reconciliacao.removidos.map((r) => r.id)).toEqual(['g:parte:03']);
    expect(g.reconciliacao.orfaos.map((f) => f.id)).toEqual(['g:parte:04']);
    expect(g.reconciliacao.atualizados.find((f) => f.id === 'g:parte:04')!.propriedades.grupo_orfao).toBe(true);
  });

  it('elemento que muda de camada vira remover + criar', () => {
    const { membros } = inserir(FAIXA, linha([0, 0], [100, 0]));
    const gerados = avaliarBloco(FAIXA, { guia: linha([0, 0], [100, 0]) });
    if (!gerados.ok) throw new Error('falhou');
    const movidos = gerados.membros.map((m) => (m.elemento === 'eixo' ? { ...m, camadaId: 'outra' } : m));
    const r = reconciliar({ grupoId: 'g', tipo: 'faixa', versao: 1, camadaPadrao: 'c', existentes: membros, gerados: movidos });
    expect(r.removidos).toEqual([{ camadaId: 'c', id: 'g:eixo:1' }]);
    expect(r.criados.map((f) => f.camadaId)).toEqual(['outra']);
  });

  it('id ocupado por feição de fora do grupo ganha sufixo e não colide', () => {
    const r = inserirBloco(FAIXA, { grupoId: 'g', camadaId: 'c', guia: linha([0, 0], [10, 0]) }, { idOcupado: (id) => id === 'g:eixo:1' });
    if (!r.ok) throw new Error('falhou');
    expect(r.membros.map((m) => m.id)).toContain('g:eixo:1~2');
  });
});

describe('grupos: seleção, exclusão, bloqueio e explodir', () => {
  const base = inserirBloco(FAIXA, { grupoId: 'g', camadaId: 'c', guia: linha([0, 0], [100, 0]) });
  if (!base.ok) throw new Error('falhou');
  const todos: Feicao[] = [base.mestre, ...base.membros, { id: 'solta', camadaId: 'c', geometria: ponto(1, 1), propriedades: {} }];
  const grupos = indexarGrupos(todos);
  const obter = (r: { camadaId: string; id: string }) => todos.find((f) => f.id === r.id && f.camadaId === r.camadaId);

  it('indexa só feições com marcas, ignorando as excluídas', () => {
    expect(grupos.size).toBe(1);
    expect(grupos.get('g')!.membros).toHaveLength(3);
    expect(indexarGrupos([{ ...base.mestre, excluida: true } as Feicao]).size).toBe(0);
    expect(indexarGrupos([null as never, undefined as never]).size).toBe(0);
  });

  it('selecionar um membro seleciona o bloco inteiro (política grupo) e não repete', () => {
    const sel = expandirSelecao([{ camadaId: 'c', id: 'g:borda:esquerda' }, { camadaId: 'c', id: 'g' }], grupos, obter, () => 'grupo');
    expect(sel.map((r) => r.id).sort()).toEqual(['g', 'g:borda:direita', 'g:borda:esquerda', 'g:eixo:1']);
    expect(expandirSelecao([{ camadaId: 'c', id: 'g:borda:esquerda' }], grupos, obter, () => 'membro')).toHaveLength(1);
    expect(expandirSelecao([{ camadaId: 'c', id: 'solta' }], grupos, obter, () => 'grupo')).toHaveLength(1);
  });

  it('excluir o mestre leva os membros; bloqueado sobra como feição comum', () => {
    const travados = todos.map((f) => (f.id === 'g:eixo:1' ? { ...f, bloqueada: true } : f));
    const gs = indexarGrupos(travados);
    const r = expandirExclusao([{ camadaId: 'c', id: 'g' }], gs, (x) => travados.find((f) => f.id === x.id), () => 'recusar');
    expect(r.remover.map((x) => x.id).sort()).toEqual(['g', 'g:borda:direita', 'g:borda:esquerda']);
    expect(r.liberar.map((f) => f.id)).toEqual(['g:eixo:1']);
    expect(lerMarcasDeBloco(r.liberar[0])).toBeNull();
  });

  it('membro isolado: recusado ou permitido conforme a política; mestre + membro não duplica', () => {
    const rec = expandirExclusao([{ camadaId: 'c', id: 'g:borda:esquerda' }], grupos, obter, () => 'recusar');
    expect(rec.recusadas).toHaveLength(1);
    expect(rec.remover).toHaveLength(0);
    const per = expandirExclusao([{ camadaId: 'c', id: 'g:borda:esquerda' }], grupos, obter, () => 'permitir');
    expect(per.remover).toHaveLength(1);
    const junto = expandirExclusao([{ camadaId: 'c', id: 'g:borda:esquerda' }, { camadaId: 'c', id: 'g' }], grupos, obter, () => 'recusar');
    expect(junto.recusadas).toHaveLength(0);
    expect(new Set(junto.remover.map((x) => x.id)).size).toBe(junto.remover.length);
    const solta = expandirExclusao([{ camadaId: 'c', id: 'solta' }, { camadaId: 'c', id: 'fantasma' }], grupos, obter, () => 'recusar');
    expect(solta.remover).toHaveLength(2);
  });

  it('bloquear o mestre bloqueia os membros; desbloquear desbloqueia', () => {
    const travado = indexarGrupos([{ ...base.mestre, bloqueada: true }, ...base.membros]).get('g')!;
    expect(bloqueioDoGrupo(travado).every((f) => f.bloqueada === true)).toBe(true);
    expect(bloqueioDoGrupo(travado)).toHaveLength(3);
    expect(bloqueioDoGrupo(grupos.get('g')!)).toHaveLength(0);
    expect(bloqueioDoGrupo({ grupoId: 'x', tipo: 't', membros: [] })).toEqual([]);
  });

  it('explodir tira as marcas de todas as feições e mantém geometria e dados do app', () => {
    const exp = explodirGrupo(grupos.get('g')!);
    expect(exp).toHaveLength(4);
    for (const f of exp) expect(lerMarcasDeBloco(f)).toBeNull();
    expect(exp.find((f) => f.id === 'g:borda:esquerda')!.geometria.tipo).toBe('LineString');
  });
});

describe('tipos de geometria da definição (área da parcela e curva)', () => {
  it('um polígono fixo da definição vai para o mapa na orientação certa', () => {
    const def = definir({
      nome: 'quadro', guia: 'ponto', parametros: [],
      elementos: [{ id: 'q', geometria: { tipo: 'Polygon', aneis: [[[0, 0], [10, 0], [10, 10], [0, 10]]] } }]
    });
    const r = avaliarBloco(def, { guia: ponto(0, 0) });
    if (!r.ok) throw new Error('falhou');
    expect(areaM2(r.membros[0].geometria)).toBeCloseTo(100, 0);
    expect(M_POR_GRAU_LAT).toBeGreaterThan(0);
  });
});
