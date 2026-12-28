import { describe, it, expect } from 'vitest';
import { resolverHachura } from './hachura';
import { padraoHachura, passoHachuraPx } from '../renderers/padrao_hachura';
import { estiloVetorDe, InternadorEstilos, corSegura } from './estilo';
import type { Feicao } from '../feature_types';

const feicao = (estilo: unknown, tipo = 'Polygon') =>
  ({ id: 'a', camadaId: 'c', geometria: { tipo }, propriedades: {}, estilo }) as unknown as Feicao;

describe('hachura', () => {
  it('resolve padrões e limita valores', () => {
    expect(resolverHachura({}, '#fff', corSegura)).toEqual({ angulo: 45, espacamento: 8, cor: '#fff', espessura: 1, cruzada: false });
    expect(resolverHachura({ angulo: -45, espacamento: 0, cor: 'url(x)', espessura: 99 }, '#fff', corSegura))
      .toMatchObject({ angulo: 135, espacamento: 3, cor: '#fff', espessura: 20 });
    expect(resolverHachura(null, '#fff', corSegura)).toBeNull();
    expect(resolverHachura('x', '#fff', corSegura)).toBeNull();
  });

  it('espaçamento em metros acompanha o zoom, com limites', () => {
    const h = resolverHachura({ espacamentoMetros: 4 }, '#fff', corSegura)!;
    expect(passoHachuraPx(h, 0.5)).toBe(8);
    expect(passoHachuraPx(h, 0.25)).toBe(16);
    expect(passoHachuraPx(h, 100)).toBe(3);
    expect(passoHachuraPx(h, 0)).toBe(8);
    expect(resolverHachura({ espacamentoMetros: -1 }, '#fff', corSegura)!.espacamentoMetros).toBeUndefined();
  });

  it('vale só para áreas; a feição vence a camada e `null` desliga', () => {
    const camada = { hachura: { angulo: 0 } };
    expect(estiloVetorDe(feicao(undefined), camada).hachura?.angulo).toBe(0);
    expect(estiloVetorDe(feicao({ hachura: { angulo: 90 } }), camada).hachura?.angulo).toBe(90);
    expect(estiloVetorDe(feicao({ hachura: null }), camada).hachura).toBeUndefined();
    expect(estiloVetorDe(feicao({ hachura: {} }, 'LineString'), {}).hachura).toBeUndefined();
  });

  it('não interna junto estilos com hachuras diferentes; sem canvas não lança', () => {
    const i = new InternadorEstilos();
    expect(i.interno(estiloVetorDe(feicao({ hachura: { angulo: 0 } }), {}))).not.toBe(i.interno(estiloVetorDe(feicao({}), {})));
    expect(() => padraoHachura(resolverHachura({}, '#fff', corSegura)!, '#000', 0.2)).not.toThrow();
  });
});
