// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { feicoesEquivalentes } from '../src/gerencigeo-canvas/feature_adapters';
import { RepositorioFeicoes } from '../src/components/ui-canvas-cad/cad-feicoes-dados';
import { DadosCamada } from '../src/gerencigeo-canvas/motor/dados-camada';
import type { Feicao } from '../src/gerencigeo-canvas/feature_types';

/** Gestor de camadas mínimo: guarda a def por id (o repositório só usa estes métodos ao definir a lista). */
function gestorFalso() {
  const defs = new Map<string, any>();
  const lm = {
    getLayerDef: (id: string) => defs.get(id),
    getOrCreateLayer: (id: string, tipo: string, nome: string) => {
      if (!defs.has(id)) defs.set(id, { id, tipo, nome, estilo: {}, dados: { feicoes: [] } });
      return defs.get(id);
    },
    setLayerData: (id: string, dados: any) => { defs.get(id).dados = dados; },
    setLayerZIndex: () => {},
    setLayerOpacity: () => {},
    ensurePanes: () => {}
  };
  return lm as any;
}

const bruta = (i: number, x = 0) => ({
  id: `f${i}`,
  geometria: { tipo: 'Polygon', aneis: [[[-15, -47 + i * 1e-3 + x], [-15.001, -47 + i * 1e-3], [-15.001, -47.001 + i * 1e-3]]] },
  propriedades: { nome: `lote ${i}`, area: i * 10 }
});

describe('setLayerData com a lista inteira reenviada', () => {
  it('feicoesEquivalentes: conteúdo igual, diferenças e entrada hostil', () => {
    const a = { id: 'a', geometria: { tipo: 'Point', coordenadas: [1, 2] }, propriedades: { n: 1, t: 'x' } } as unknown as Feicao;
    const b = JSON.parse(JSON.stringify(a));
    expect(feicoesEquivalentes(a, b)).toBe(true);
    expect(feicoesEquivalentes(a, { ...b, propriedades: { n: 1 } })).toBe(false);
    expect(feicoesEquivalentes(a, { ...b, propriedades: { n: 1, t: 'x', z: undefined } })).toBe(false);
    expect(feicoesEquivalentes(a, { ...b, geometria: { tipo: 'Point', coordenadas: [1, 2.0000001] } })).toBe(false);
    expect(feicoesEquivalentes(a, { ...b, geometria: { tipo: 'Point', coordenadas: { 0: 1, 1: 2 } } })).toBe(false);
    expect(feicoesEquivalentes(null, a)).toBe(false);
    expect(feicoesEquivalentes(a, undefined)).toBe(false);
    const nan = { ...b, propriedades: { n: NaN } };
    expect(feicoesEquivalentes(nan, JSON.parse(JSON.stringify(nan)))).toBe(false); // seguro: tratada como mudada
    // profundidade excessiva: diferentes (nunca recursão sem fim)
    const fundo = (): any => {
      let o: any = 1;
      for (let i = 0; i < 50; i++) o = { f: o };
      return o;
    };
    expect(feicoesEquivalentes({ ...b, propriedades: fundo() }, { ...b, propriedades: fundo() })).toBe(false);
  });

  it('reenviar a mesma lista mantém os objetos e o motor só vê a feição mudada (incremental)', () => {
    const lm = gestorFalso();
    const repo = new RepositorioFeicoes({ obterLayerManager: () => lm, opcoesNormalizacao: () => ({ aceitarOrigem: false }), aposDados: () => {} });
    const brutas = Array.from({ length: 50 }, (_, i) => bruta(i));
    repo.definirFeicoes('c', brutas);
    const antes = repo.lista('c');
    const dados = new DadosCamada();
    dados.sincronizar(antes);

    brutas[7] = bruta(7, 2e-4);
    repo.definirFeicoes('c', JSON.parse(JSON.stringify(brutas)));
    const depois = repo.lista('c');
    expect(depois).not.toBe(antes);
    expect(depois.filter((f, i) => f !== antes[i]).map((f) => f.id)).toEqual(['f7']);

    const r = dados.sincronizar(depois);
    expect(r.incremental).toBe(true);
    expect(r.mudadas).toEqual(['f7']);
    expect(dados.loja.get('f7')).toBe(depois[7]);
  });

  it('feição removida e nova continuam valendo; a camada vazia não quebra', () => {
    const lm = gestorFalso();
    const repo = new RepositorioFeicoes({ obterLayerManager: () => lm, opcoesNormalizacao: () => ({ aceitarOrigem: false }), aposDados: () => {} });
    repo.definirFeicoes('c', [bruta(1), bruta(2)]);
    const [f1] = repo.lista('c');
    const r = repo.definirFeicoes('c', [bruta(1), bruta(3), null, 'lixo']);
    expect(r.aceitas).toBe(2);
    expect(repo.lista('c')[0]).toBe(f1);
    expect(repo.lista('c').map((f) => f.id)).toEqual(['f1', 'f3']);
    expect(repo.definirFeicoes('c', []).aceitas).toBe(0);
  });
});
