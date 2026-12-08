import { describe, it, expect, afterEach } from 'vitest';
import L from 'leaflet';
import { AlcaEscala, configAlcaEscala, MAX_ALCAS_ESCALA } from '../src/gerencigeo-canvas/alca_escala';
import { distanciaMetros } from '../src/gerencigeo-canvas/feature_metricas';
import type { Feicao } from '../src/gerencigeo-canvas/feature_types';

afterEach(() => { document.body.innerHTML = ''; });

function mapa() {
  const el = document.createElement('div');
  Object.defineProperty(el, 'clientWidth', { value: 800 });
  Object.defineProperty(el, 'clientHeight', { value: 600 });
  document.body.appendChild(el);
  return L.map(el, { center: [-23.5, -46.6], zoom: 19 });
}
const feicao = (id: string, extra: Partial<Feicao> = {}, alca: unknown = { centro: [-23.5, -46.6], raioM: 3 }): Feicao => ({
  id, camadaId: 'c', geometria: { tipo: 'Point', coordenada: [-23.5, -46.6] }, propriedades: {}, estilo: { alcaEscala: alca } as never, ...extra
});

describe('alça de escala', () => {
  it('lê a configuração com limites e ignora lixo', () => {
    expect(configAlcaEscala(feicao('a'))).toMatchObject({ raioM: 3, minM: 0.05 });
    expect(configAlcaEscala(feicao('a', {}, { centro: [NaN, 1], raioM: 3 }))).toBeNull();
    expect(configAlcaEscala(feicao('a', {}, { centro: [0, 0], raioM: -1 }))).toBeNull();
    expect(configAlcaEscala(feicao('a', {}, 'x'))).toBeNull();
    expect(configAlcaEscala(feicao('a', { estilo: undefined }))).toBeNull();
    expect(configAlcaEscala(feicao('a', {}, { centro: [0, 0], raioM: 100, maxM: 10 }))!.raioM).toBe(10);
  });

  it('mostra a alça só para feição selecionada com alcaEscala, livre e visível', () => {
    const m = mapa();
    const a = new AlcaEscala({ obterMapa: () => m, emitir: () => undefined });
    a.atualizar([feicao('1')]);
    expect(a.quantidade).toBe(1);
    a.atualizar([feicao('1', { bloqueada: true })]);
    expect(a.quantidade).toBe(0);
    a.atualizar([feicao('1', { oculta: true }), feicao('2', { excluida: true }), feicao('3', { estilo: undefined })]);
    expect(a.quantidade).toBe(0);
    a.atualizar([]);
    expect(a.quantidade).toBe(0);
  });

  it('seleção em massa não enche a tela de alças', () => {
    const m = mapa();
    const a = new AlcaEscala({ obterMapa: () => m, emitir: () => undefined });
    a.atualizar(Array.from({ length: MAX_ALCAS_ESCALA + 1 }, (_, i) => feicao(`f${i}`)));
    expect(a.quantidade).toBe(0);
  });

  it('ao soltar, avisa o consumidor com o raio novo (limitado) e não altera a feição', () => {
    const m = mapa();
    const eventos: Array<[string, any]> = [];
    const a = new AlcaEscala({ obterMapa: () => m, emitir: (e, d) => eventos.push([e, d]) });
    const f = feicao('1', {}, { centro: [-23.5, -46.6], raioM: 3, minM: 0.5, maxM: 20 });
    a.atualizar([f]);
    expect(a.arrastarAte('c', '1', 8)).toBe(true);
    expect(eventos).toEqual([['cad-feicao-escalada', { camadaId: 'c', id: '1', centro: [-23.5, -46.6], raioM: 8 }]]);
    a.arrastarAte('c', '1', 999);
    expect(eventos[1][1].raioM).toBe(20);
    a.arrastarAte('c', '1', 0.01);
    expect(eventos[2][1].raioM).toBe(0.5);
    expect((f.estilo as any).alcaEscala.raioM).toBe(3);
  });

  it('a alça fica a leste do centro, à distância do raio', () => {
    const m = mapa();
    const a = new AlcaEscala({ obterMapa: () => m, emitir: () => undefined });
    a.atualizar([feicao('1', {}, { centro: [-23.5, -46.6], raioM: 5 })]);
    const marcador = (a as any).grupo.getLayers().find((l: any) => l instanceof L.Marker) as L.Marker;
    const p = marcador.getLatLng();
    expect(distanciaMetros([-23.5, -46.6], [p.lat, p.lng])).toBeCloseTo(5, 1);
    expect(p.lng).toBeGreaterThan(-46.6);
  });

  it('destruir remove tudo e atualizar sem mapa não falha', () => {
    const m = mapa();
    const a = new AlcaEscala({ obterMapa: () => m, emitir: () => undefined });
    a.atualizar([feicao('1')]);
    a.destruir();
    expect(a.quantidade).toBe(0);
    expect(() => new AlcaEscala({ obterMapa: () => null, emitir: () => undefined }).atualizar([feicao('1')])).not.toThrow();
  });
});
