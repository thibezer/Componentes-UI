import { describe, expect, it } from 'vitest';
import { ESTILO_COTA_PX, resolverEstiloCota, sanearCota, sanearEstiloCota, textoDaCota } from './estilo';
import { tracarAngular, tracarLinear } from './geometria';

const e = ESTILO_COTA_PX;

describe('traçado das cotas', () => {
  it('alinhada: linha na distância do clique, texto acima e chamadas com folga e sobra', () => {
    const t = tracarLinear('alinhada', { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: -30 }, e)!;
    expect(t.linhas[0]).toEqual([{ x: 0, y: -4 }, { x: 0, y: -36 }]);
    expect(t.linhas[t.linhas.length - 1]).toEqual([{ x: 0, y: -30 }, { x: 100, y: -30 }]);
    expect(t.texto.y).toBeCloseTo(-30 - 3 - 6);
    expect(t.texto.anguloGraus).toBe(0);
    expect(t.setas).toHaveLength(2);
  });

  it('distância fixa conta a partir do ponto mais afastado do objeto', () => {
    const t = tracarLinear('horizontal', { x: 0, y: 0 }, { x: 100, y: 40 }, { x: 50, y: 90 }, { ...e, distancia: 20 })!;
    expect(t.linhas[t.linhas.length - 1]).toEqual([{ x: 0, y: 60 }, { x: 100, y: 60 }]);
  });

  it('vertical lê de baixo para cima e texto no centro abre a linha', () => {
    const t = tracarLinear('vertical', { x: 0, y: 0 }, { x: 0, y: 200 }, { x: 30, y: 100 }, { ...e, posicaoTexto: 'centro' }, 40)!;
    expect(t.texto).toEqual({ x: 30, y: 100, anguloGraus: -90 });
    expect(t.linhas.filter((l) => l[0].x === 30 && l[1].x === 30)).toHaveLength(2);
  });

  it('angular mede o setor onde o arco é posto', () => {
    const v = { x: 0, y: 0 };
    const dentro = tracarAngular(v, { x: 100, y: 0 }, { x: 0, y: -100 }, { x: 30, y: -30 }, e)!;
    expect(dentro.graus).toBeCloseTo(90);
    expect(tracarAngular(v, { x: 100, y: 0 }, { x: 0, y: -100 }, { x: -30, y: 30 }, e)!.graus).toBeCloseTo(270);
  });

  it('degenerada não desenha', () => {
    expect(tracarLinear('alinhada', { x: 1, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 0 }, e)).toBeNull();
    expect(tracarLinear('horizontal', { x: 0, y: 0 }, { x: 0, y: 9 }, { x: 5, y: 5 }, e)).toBeNull();
    expect(tracarAngular({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 2 }, e)).toBeNull();
  });
});

describe('dados e estilo das cotas', () => {
  it('descarta entradas hostis', () => {
    expect(sanearCota({ tipo: 'alinhada', pontos: [[0, 0]], posicao: [0, 0] }, 'x')).toBeNull();
    expect(sanearCota({ tipo: 'outra', pontos: [[0, 0], [1, 1]], posicao: [0, 0] }, 'x')).toBeNull();
    expect(sanearCota({ tipo: 'alinhada', pontos: [[0, 0], [NaN, 1]], posicao: [0, 0] }, 'x')).toBeNull();
    expect(sanearCota(null, 'x')).toBeNull();
    expect(sanearEstiloCota({ alturaTexto: -1, casas: 99, cor: 7, unidade: 'km', fatorEscala: 0 })).toEqual({ casas: 8 });
  });

  it('formata a medida com fator, casas, sufixo e texto próprio', () => {
    const m = resolverEstiloCota({ casas: 1, fatorEscala: 1000, sufixo: ' mm' });
    expect(textoDaCota({ tipo: 'alinhada' }, 1.2345, m)).toBe('1234,5 mm');
    expect(textoDaCota({ tipo: 'alinhada', texto: 'Frente <>' }, 2, e)).toBe('Frente 2,00 m');
    expect(textoDaCota({ tipo: 'angular' }, 45, e)).toBe('45,0°');
    expect(resolverEstiloCota({ unidade: 'm' }).alturaTexto).toBe(1);
  });
});
