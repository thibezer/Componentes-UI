import { describe, expect, it } from 'vitest';
import { interpretarComando } from './feature_comando';
import { aplicarTrava, normalizarPasso, passoDaTecla } from './feature_trava';

describe('linha de comando', () => {
  it('reconhece ferramentas, pontos e medidas', () => {
    expect(interpretarComando(' L ')).toEqual({ tipo: 'ferramenta', ferramenta: 'linha' });
    expect(interpretarComando('Polígono')).toEqual({ tipo: 'ferramenta', ferramenta: 'poligono' });
    expect(interpretarComando('12,5')).toEqual({ tipo: 'distancia', valor: 12.5 });
    expect(interpretarComando('20<45')).toEqual({ tipo: 'polar', distancia: 20, angulo: 45 });
    expect(interpretarComando('@10;-5')).toEqual({ tipo: 'relativo', dx: 10, dy: -5 });
    expect(interpretarComando('-51,5 -23')).toEqual({ tipo: 'absoluto', x: -51.5, y: -23 });
    expect(interpretarComando('')).toEqual({ tipo: 'concluir' });
    expect(interpretarComando('polar 30')).toEqual({ tipo: 'trava', familia: 'polar', passo: 30 });
    expect(interpretarComando('orto off')).toEqual({ tipo: 'trava', familia: 'orto', passo: null });
  });

  it('recusa entrada hostil sem lançar', () => {
    for (const t of ['xyz', '-3', '0<10', '@', '1;2;3', 'polar 999', 'orto 30', 'constructor', '<img>', null, 7]) {
      expect(interpretarComando(t).tipo).toBe('invalido');
    }
  });
});

describe('trava de direção', () => {
  it('alterna por F8/F10 e ignora passo inválido', () => {
    expect(passoDaTecla('F8', null)).toBe(90);
    expect(passoDaTecla('F8', 90)).toBeNull();
    expect(passoDaTecla('F10', 90)).toBe(45);
    expect(passoDaTecla('F10', 30)).toBeNull();
    expect(passoDaTecla('a', null)).toBeUndefined();
    expect(normalizarPasso(NaN)).toBeNull();
    expect(normalizarPasso(-1)).toBeNull();
  });

  it('prende o ponto na direção da âncora', () => {
    const p = aplicarTrava([0, 0], [0.0001, 0.001], 90);
    expect(p[0]).toBeCloseTo(0, 9);
    expect(aplicarTrava(null, [1, 2], 90)).toEqual([1, 2]);
  });
});
