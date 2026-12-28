import { describe, it, expect } from 'vitest';
import L from 'leaflet';
import { GestoMoverFeicoes } from './cad-mover-gesto';
import type { Feicao } from '../../gerencigeo-canvas/feature_types';
import type { PedidoTransformacao } from './cad-feicoes-operacoes';

const f: Feicao = { id: 'a', camadaId: 'c', geometria: { tipo: 'LineString', coordenadas: [[0, 0.001], [0, 0.002]] }, propriedades: {} };

function montar() {
  const div = document.createElement('div');
  document.body.appendChild(div);
  const mapa = L.map(div).setView([0, 0], 15);
  const pedidos: Array<{ op: PedidoTransformacao; copiar?: boolean }> = [];
  const ajustes: unknown[] = [];
  const g = new GestoMoverFeicoes({
    obterMapa: () => mapa,
    emitir: () => undefined,
    selecionadas: () => [f],
    classificar: () => ({ moviveis: [f], recusadas: [] }),
    emitirRecusas: () => {},
    buscar: () => f,
    buscarSnapEm: () => null,
    snapAtivo: () => false,
    previsualizar: () => {},
    mover: () => ({ ok: false, motivo: 'sem-deslocamento', recusadas: [] }),
    transformar: (_r, op, o) => { pedidos.push({ op, copiar: o.copiar }); return { ok: true, refs: [], inverso: { camadas: {} } }; },
    ajustar: (...a) => { ajustes.push(a); return { ok: false, motivo: 'sem-limite' }; },
    fazerCanto: (...a) => { ajustes.push(a); return { ok: false, motivo: 'paralelas' }; },
    matriz: (...a) => { ajustes.push(a); return { ok: true, refs: [], inverso: { camadas: {} } }; },
    hachurar: () => ({ ok: true, refs: [], inverso: { camadas: {} } }),
    feicaoEm: () => f,
    ocupado: () => false
  });
  const clicar = (lat: number, lng: number, o: Partial<MouseEvent> = {}) =>
    mapa.fire('click', { latlng: L.latLng(lat, lng), originalEvent: { button: 0, clientX: 1, clientY: 1, ...o } });
  return { g, mapa, clicar, pedidos, ajustes };
}

describe('gesto de transformar', () => {
  it('girar: centro, referência e destino', () => {
    const { g, clicar, pedidos } = montar();
    g.iniciar(undefined, 'girar');
    clicar(0, 0); clicar(0, 0.001);
    expect(pedidos).toHaveLength(0);
    clicar(0.001, 0);
    expect(pedidos[0].op).toMatchObject({ tipo: 'girar' });
    expect((pedidos[0].op as { graus: number }).graus).toBeCloseTo(90, 0);
    expect(g.ativo).toBe(false);
  });

  it('espelhar com Ctrl copia; escalar mede o fator', () => {
    const { g, clicar, pedidos } = montar();
    g.iniciar(undefined, 'espelhar');
    clicar(0, 0); clicar(0.001, 0, { ctrlKey: true });
    expect(pedidos[0]).toMatchObject({ op: { tipo: 'espelhar' }, copiar: true });
    g.iniciar(undefined, 'escalar');
    clicar(0, 0); clicar(0, 0.001); clicar(0, 0.003);
    expect((pedidos[1].op as { fator: number }).fator).toBeCloseTo(3, 3);
  });

  it('mostra a instrução do passo e a remove ao encerrar', () => {
    const { g, mapa, clicar } = montar();
    const dica = () => mapa.getContainer().querySelector('#cm-gesto-hud')?.textContent ?? null;
    g.iniciar(undefined, 'girar');
    expect(dica()).toContain('centro');
    clicar(0, 0);
    expect(dica()).toContain('referência');
    clicar(0, 0.001);
    expect(dica()).toContain('ângulo');
    g.cancelar();
    expect(dica()).toBeNull();
    g.iniciar(undefined, 'aparar');
    clicar(0, 0);
    expect(dica()).toContain('Nada cruza');
    g.cancelar();
  });

  it('aparar segue ligada a cada clique', () => {
    const { g, clicar, ajustes } = montar();
    g.iniciar(undefined, 'aparar');
    clicar(0, 0); clicar(0, 0.001);
    expect(ajustes).toHaveLength(2);
    expect(g.modo).toBe('aparar');
    g.cancelar();
    expect(g.modo).toBeNull();
  });
});

describe('gesto de concordar e chanfrar', () => {
  it('junta os dois cliques com as medidas e segue ligada', () => {
    const { g, clicar, ajustes } = montar();
    expect(g.definirMedidas('chanfrar', [2, 3])).toBe(true);
    expect(g.definirMedidas('concordar', [-1])).toBe(false);
    g.iniciar(undefined, 'chanfrar');
    clicar(0, 0);
    expect(ajustes).toHaveLength(0);
    clicar(0, 0.001);
    expect((ajustes[0] as unknown[])[2]).toEqual({ tipo: 'chanfrar', d1: 2, d2: 3 });
    expect(g.modo).toBe('chanfrar');
    g.destruir();
  });
});

describe('gesto de matriz', () => {
  it('cria a grade no clique, com as medidas, e encerra', () => {
    const { g, clicar, ajustes } = montar();
    expect(g.definirMedidas('matriz', [3, 4, 10, -5])).toBe(true);
    expect(g.definirMedidas('matriz', [1.5])).toBe(false);
    g.iniciar(undefined, 'matriz');
    clicar(0, 0);
    expect((ajustes[0] as unknown[])[1]).toEqual({ tipo: 'retangular', linhas: 3, colunas: 4, dx: 10, dy: -5 });
    expect(g.ativo).toBe(false);
  });
});
