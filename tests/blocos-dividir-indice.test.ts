import { describe, it, expect } from 'vitest';
import {
  validarDefinicao, avaliarBloco, inserirBloco, regerarBloco, precisaRegerar, mestreComParametros,
  interpolarTexto, variaveisDaGuia, assinaturaDoBloco, type DefinicaoBloco
} from '../src/gerencigeo-canvas/blocos';
import { CAMPOS_ACAO } from '../src/components/ui-editor-bloco/editor-bloco-campos';
import { ModeloEditorBloco } from '../src/components/ui-editor-bloco/editor-bloco-modelo';
import type { GeometriaFeicao, Par } from '../src/gerencigeo-canvas/feature_types';
import { ESPACO_GEOGRAFICO } from '../src/gerencigeo-canvas/espaco/espaco_geografico';

const ORIGEM: Par = [-23.55, -46.63];

function xy(leste: number, norte: number): Par {
  return ESPACO_GEOGRAFICO.planoLocal(ORIGEM).deXY([leste, norte]);
}

function retanguloGirado(largura: number, altura: number, anguloGraus: number): GeometriaFeicao {
  const rad = (anguloGraus * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const rot = (x: number, y: number): Par => xy(x * c - y * s, x * s + y * c);
  return {
    tipo: 'Polygon',
    aneis: [[rot(0, 0), rot(largura, 0), rot(largura, altura), rot(0, altura)]]
  };
}

function definir(bruta: Record<string, unknown>): DefinicaoBloco {
  const r = validarDefinicao(bruta);
  if (!r.ok || !r.definicao) throw new Error(r.erros.join('; '));
  return r.definicao;
}

describe('Blocos: @angulo relativo em dividir', () => {
  it('dividir com angulo: "@angulo + 90" corta perpendicularmente ao maior lado em qualquer rotação', () => {
    const def = definir({
      nome: 'grade-perpendicular', guia: 'poligono',
      parametros: [{ tipo: 'linear', id: 'qtd', padrao: 3, min: 1, max: 50 }],
      elementos: [{ id: 'faixa', geometria: '@acao', nome: 'Faixa {n}' }],
      acoes: [{ tipo: 'dividir', de: '@guia', partes: 'qtd', angulo: '@angulo + 90', gera: 'faixa' }]
    });

    for (const rot of [0, 37, 125, -45]) {
      const guia = retanguloGirado(40, 20, rot);
      const res = avaliarBloco(def, { guia });
      expect(res.ok).toBe(true);
      if (!res.ok) continue;
      expect(res.membros).toHaveLength(3);

      // Os centros das 3 faixas devem avançar na direção perpendicular ao maior lado (rot + 90°)
      const pl = ESPACO_GEOGRAFICO.planoLocal(ORIGEM);
      const centros = res.membros.map((m) => {
        const pts = (m.geometria as Extract<GeometriaFeicao, { tipo: 'Polygon' }>).aneis[0].map((p) => pl.paraXY(p));
        const sx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
        const sy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
        return [sx, sy] as Par;
      });
      const radPerp = ((rot + 90) * Math.PI) / 180;
      const ux = Math.cos(radPerp);
      const uy = Math.sin(radPerp);
      const proj = centros.map(([x, y]) => x * ux + y * uy);
      const d1 = proj[1] - proj[0];
      const d2 = proj[2] - proj[1];
      expect(Math.abs(d1)).toBeCloseTo(20 / 3, 2);
      expect(d2).toBeCloseTo(d1, 2);
    }
  });

  it('dividir com angulo: "@angulo" coincide com dividir sem angulo', () => {
    const semAngulo = definir({
      nome: 'd1', guia: 'poligono',
      parametros: [],
      elementos: [{ id: 'p', geometria: '@acao' }],
      acoes: [{ tipo: 'dividir', de: '@guia', partes: 4, gera: 'p' }]
    });
    const comAngulo = definir({
      nome: 'd2', guia: 'poligono',
      parametros: [],
      elementos: [{ id: 'p', geometria: '@acao' }],
      acoes: [{ tipo: 'dividir', de: '@guia', partes: 4, angulo: '@angulo', gera: 'p' }]
    });
    const guia = retanguloGirado(40, 15, 28);
    const r1 = avaliarBloco(semAngulo, { guia });
    const r2 = avaliarBloco(comAngulo, { guia });
    expect(r1.ok && r2.ok).toBe(true);
    if (!r1.ok || !r2.ok) return;
    expect(r2.membros.length).toBe(r1.membros.length);
    for (let i = 0; i < r1.membros.length; i++) {
      expect(r2.membros[i].geometria).toEqual(r1.membros[i].geometria);
    }
  });

  it('validarDefinicao aceita @angulo em poligono e recusa em linha e ponto', () => {
    const vPoli = validarDefinicao({
      nome: 'p', guia: 'poligono',
      parametros: [{ tipo: 'linear', id: 'a', padrao: 0, formula: '@angulo + 90' }],
      elementos: [{ id: 'e', geometria: '@guia', nome: 'Dir {@angulo:1}' }],
      acoes: []
    });
    expect(vPoli.ok).toBe(true);

    const vLinha = validarDefinicao({
      nome: 'l', guia: 'linha',
      parametros: [{ tipo: 'linear', id: 'a', padrao: 0, formula: '@angulo' }],
      elementos: [{ id: 'e', geometria: '@guia' }],
      acoes: []
    });
    expect(vLinha.ok).toBe(false);
    expect(vLinha.erros.some((e) => e.includes('@angulo'))).toBe(true);

    const vPonto = validarDefinicao({
      nome: 'pt', guia: 'ponto',
      parametros: [],
      elementos: [{ id: 'e', geometria: '@guia', nome: '{@angulo}' }],
      acoes: []
    });
    expect(vPonto.ok).toBe(false);

    const m = variaveisDaGuia('poligono', { tipo: 'Polygon', aneis: [[[0, 0], [10, 0], [10, 5], [0, 5]]] });
    expect(m['@angulo']).toBeCloseTo(0, 6);
  });
});

describe('Blocos: marcador sequencial {n}', () => {
  it('interpolarTexto formata {n}, {n:3} e deslocamentos {n+inicio}, {n+10}, {n-1}', () => {
    const val = (k: string) => (k === 'n' ? 5 : k === 'inicio' ? 10 : undefined);
    expect(interpolarTexto('Item {n}', val)).toBe('Item 5');
    expect(interpolarTexto('Item {n:3}', val)).toBe('Item 005');
    expect(interpolarTexto('Item {n+inicio}', val)).toBe('Item 15');
    expect(interpolarTexto('Item {n+inicio:3}', val)).toBe('Item 015');
    expect(interpolarTexto('Item {n+10:2}', val)).toBe('Item 15');
    expect(interpolarTexto('Item {n-1}', val)).toBe('Item 4');
  });

  it('{n} numera sequencialmente entre fileiras diferentes e permanece estável após regerarBloco', () => {
    const def = definir({
      nome: 'grade-numerada', guia: 'poligono',
      parametros: [
        { tipo: 'linear', id: 'fileiras', padrao: 2, min: 1, max: 10 },
        { tipo: 'linear', id: 'cols', padrao: 3, min: 1, max: 10 },
        { tipo: 'linear', id: 'inicio', padrao: 100, min: 0, max: 9999 }
      ],
      elementos: [
        { id: 'fila', geometria: '@acao', auxiliar: true },
        {
          id: 'celula',
          geometria: '@acao',
          nome: 'C{n:2}',
          propriedades: { seq: '{n}', codigo: 'P-{n+inicio:3}' }
        }
      ],
      acoes: [
        { tipo: 'dividir', de: '@guia', partes: 'fileiras', angulo: '@angulo + 90', gera: 'fila' },
        { tipo: 'dividir', de: 'fila', partes: 'cols', angulo: '@angulo', gera: 'celula' }
      ]
    });

    const guia = retanguloGirado(30, 20, 0);
    const ins = inserirBloco(def, { grupoId: 'g1', camadaId: 'c1', guia });
    expect(ins.ok).toBe(true);
    if (!ins.ok) return;

    expect(ins.membros).toHaveLength(6);
    expect(ins.membros.map((m) => m.propriedades.grupo_chave)).toEqual(['01.01', '01.02', '01.03', '02.01', '02.02', '02.03']);
    expect(ins.membros.map((m) => m.propriedades.nome)).toEqual(['C01', 'C02', 'C03', 'C04', 'C05', 'C06']);
    expect(ins.membros.map((m) => m.propriedades.seq)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(ins.membros.map((m) => m.propriedades.codigo)).toEqual(['P-101', 'P-102', 'P-103', 'P-104', 'P-105', 'P-106']);

    // Regerar sem alteração não altera nada
    expect(precisaRegerar(def, ins.mestre)).toBe(false);
    const r0 = regerarBloco(def, ins.mestre, ins.membros);
    expect(r0.ok && !r0.regerou).toBe(true);

    // Alterar parâmetro 'inicio' preserva as chaves estáveis e atualiza só os textos derivados
    const m2 = mestreComParametros(def, ins.mestre, { inicio: 200 })!;
    const r1 = regerarBloco(def, m2, ins.membros);
    expect(r1.ok && r1.regerou).toBe(true);
    if (!r1.ok || !r1.regerou) return;
    expect(r1.reconciliacao.criados).toHaveLength(0);
    expect(r1.reconciliacao.removidos).toHaveLength(0);
    expect(r1.reconciliacao.atualizados).toHaveLength(6);
    expect(r1.reconciliacao.atualizados.map((f) => f.propriedades.codigo)).toEqual(['P-201', 'P-202', 'P-203', 'P-204', 'P-205', 'P-206']);
    expect(r1.reconciliacao.atualizados.map((f) => f.propriedades.grupo_chave)).toEqual(['01.01', '01.02', '01.03', '02.01', '02.02', '02.03']);
  });

  it('validarDefinicao recusa deslocamento desconhecido ou não numérico em {n+...}', () => {
    const inv1 = validarDefinicao({
      nome: 'x', guia: 'ponto',
      parametros: [],
      elementos: [{ id: 'e', geometria: '@guia', nome: '{n+naoExiste}' }],
      acoes: []
    });
    expect(inv1.ok).toBe(false);

    const inv2 = validarDefinicao({
      nome: 'x', guia: 'ponto',
      parametros: [{ tipo: 'texto', id: 'prefixo', padrao: 'A' }],
      elementos: [{ id: 'e', geometria: '@guia', nome: '{n+prefixo}' }],
      acoes: []
    });
    expect(inv2.ok).toBe(false);
  });
});

describe('Blocos: teto maximo em dividir', () => {
  it('maximo corta o excedente somando todas as fontes na ordem de geração', () => {
    const def = definir({
      nome: 'grade-limitada', guia: 'poligono',
      parametros: [{ tipo: 'linear', id: 'teto', padrao: 5, min: 1, max: 100 }],
      elementos: [
        { id: 'fila', geometria: '@acao', auxiliar: true },
        { id: 'celula', geometria: '@acao', nome: 'C{n}' }
      ],
      acoes: [
        { tipo: 'dividir', de: '@guia', partes: 2, angulo: '@angulo + 90', gera: 'fila' },
        { tipo: 'dividir', de: 'fila', partes: 4, angulo: '@angulo', maximo: 'teto', gera: 'celula' }
      ]
    });

    const guia = retanguloGirado(40, 20, 0);
    const res = avaliarBloco(def, { guia });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.membros).toHaveLength(5);
    expect(res.membros.map((m) => m.chave)).toEqual(['01.01', '01.02', '01.03', '01.04', '02.01']);
    expect(res.membros.map((m) => m.nome)).toEqual(['C1', 'C2', 'C3', 'C4', 'C5']);
  });

  it('maximo inválido (< 1 ou não finito) gera aviso e é ignorado', () => {
    const def = definir({
      nome: 'teto-invalido', guia: 'poligono',
      parametros: [{ tipo: 'linear', id: 'teto', padrao: 0 }],
      elementos: [{ id: 'p', geometria: '@acao' }],
      acoes: [{ tipo: 'dividir', de: '@guia', partes: 3, maximo: 'teto', gera: 'p' }]
    });
    const guia = retanguloGirado(30, 10, 0);
    const r0 = avaliarBloco(def, { guia, parametros: { teto: 0 } });
    expect(r0.ok).toBe(true);
    if (!r0.ok) return;
    expect(r0.membros).toHaveLength(3);
    expect(r0.avisos.some((a) => a.includes('maximo'))).toBe(true);

    const defDivZero = definir({
      nome: 'teto-inf', guia: 'poligono',
      parametros: [],
      elementos: [{ id: 'p', geometria: '@acao' }],
      acoes: [{ tipo: 'dividir', de: '@guia', partes: 3, maximo: '1 / 0', gera: 'p' }]
    });
    const rInf = avaliarBloco(defDivZero, { guia });
    expect(rInf.ok).toBe(true);
    if (!rInf.ok) return;
    expect(rInf.membros).toHaveLength(3);
    expect(rInf.avisos.some((a) => a.includes('maximo'))).toBe(true);
  });

  it('validarDefinicao recusa variavel de guia incompativel em maximo', () => {
    const r = validarDefinicao({
      nome: 'bad-max', guia: 'poligono',
      parametros: [],
      elementos: [{ id: 'p', geometria: '@acao' }],
      acoes: [{ tipo: 'dividir', de: '@guia', partes: 3, maximo: '@comprimento', gera: 'p' }]
    });
    expect(r.ok).toBe(false);
  });
});

describe('Blocos: retrocompatibilidade e <ui-editor-bloco>', () => {
  it('definição antiga gera exatamente os mesmos membros e mesma assinatura (grupo_sig)', () => {
    const antiga = definir({
      nome: 'legado', versao: 1, guia: 'poligono',
      parametros: [{ tipo: 'linear', id: 'n', padrao: 3, min: 1, max: 50 }],
      elementos: [{ id: 'parte', geometria: '@acao', nome: 'Parte {chave} ({n:1})' }],
      acoes: [{ tipo: 'dividir', de: '@guia', partes: 'n', gera: 'parte' }]
    });
    const guia = retanguloGirado(30, 10, 15);
    const ins = inserirBloco(antiga, { grupoId: 'g-leg', camadaId: 'c1', guia });
    expect(ins.ok).toBe(true);
    if (!ins.ok) return;
    expect(ins.membros).toHaveLength(3);
    // Parâmetro 'n' mantém seu comportamento legado (não é sobrescrito por índice sequencial)
    expect(ins.membros.map((m) => m.propriedades.nome)).toEqual(['Parte 01 (3.0)', 'Parte 02 (3.0)', 'Parte 03 (3.0)']);
    expect(ins.mestre.propriedades.grupo_sig).toBe(assinaturaDoBloco(antiga, guia, { n: 3 }));
  });

  it('<ui-editor-bloco> expõe campo maximo em dividir e valida @angulo e {n}', () => {
    expect(CAMPOS_ACAO.dividir.some((c) => c.chave === 'maximo')).toBe(true);
    const modelo = new ModeloEditorBloco({
      nome: 'ed', versao: 1, unidade: 'm', guia: 'poligono', pontoBase: [0, 0],
      parametros: [{ tipo: 'linear', id: 'inicio', padrao: 10 }],
      elementos: [{ id: 'parte', geometria: '@acao', nome: 'Item {n+inicio:3}' }],
      acoes: [{ tipo: 'dividir', de: '@guia', partes: 4, angulo: '@angulo + 90', maximo: 3, gera: 'parte' }]
    });
    const v = modelo.validar();
    expect(v.ok).toBe(true);
  });
});
