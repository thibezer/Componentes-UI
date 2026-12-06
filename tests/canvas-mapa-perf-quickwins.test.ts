import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import L from 'leaflet';
import { PonteiroFeicoes } from '../src/components/ui-canvas-cad/cad-feicoes-ponteiro';
import { ControleDesenho } from '../src/gerencigeo-canvas/feature_desenho_controle';
import { SelecaoPorRegiao } from '../src/components/ui-canvas-cad/cad-feicoes-selecao-regiao';
import type { CanvasLayerManager } from '../src/gerencigeo-canvas/layer_manager';
import type { Feicao } from '../src/gerencigeo-canvas/feature_types';

describe('Canvas/Mapa — performance e cancelamento de timers/rAF', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('PonteiroFeicoes.limpar()', () => {
    it('cancela rAF e timer pendentes ao limpar, evitando callbacks após destruição', () => {
      const filaRaf = new Map<number, FrameRequestCallback>();
      let proximoRaf = 1;
      const rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
        const id = proximoRaf++;
        filaRaf.set(id, cb);
        return id;
      });
      const cancelRafSpy = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((id) => {
        filaRaf.delete(id);
      });
      const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

      const emitir = vi.fn();
      const feicaoSob = vi.fn().mockReturnValue({
        feicao: { id: 'f1', camadaId: 'c1', geometria: { tipo: 'Point', coordenada: [0, 0] } },
        coordenada: [0, 0]
      });

      const ponteiro = new PonteiroFeicoes({
        emitir,
        feicaoSob,
        interacaoAtiva: () => false,
        botaoDireitoDaFerramenta: () => false
      });

      ponteiro.aoMoverMouse(new MouseEvent('mousemove', { clientX: 10, clientY: 20, buttons: 0 }));
      expect(rafSpy).toHaveBeenCalledTimes(1);

      ponteiro.limpar();

      expect(cancelRafSpy).toHaveBeenCalledWith(1);
      expect(clearTimeoutSpy).toHaveBeenCalled();

      // Avança timers e tenta executar rAF mesmo se o host não tivesse removido o callback
      vi.advanceTimersByTime(500);
      for (const cb of filaRaf.values()) cb(performance.now());

      expect(feicaoSob).not.toHaveBeenCalled();
      expect(emitir).not.toHaveBeenCalled();

      // Reconexão/reuso após limpar() continua funcionando normalmente
      ponteiro.aoMoverMouse(new MouseEvent('mousemove', { clientX: 30, clientY: 40, buttons: 0 }));
      expect(rafSpy).toHaveBeenCalledTimes(2);
      for (const cb of filaRaf.values()) cb(performance.now());
      expect(feicaoSob).toHaveBeenCalledTimes(1);
      expect(emitir).toHaveBeenCalledWith('cad-feicao-hover', expect.objectContaining({ feicao: expect.objectContaining({ id: 'f1' }) }));
    });
  });

  describe('ControleDesenho — rAF no mousemove e cancelamento no desligar()', () => {
    function criarMapaMock() {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const ouvintes = new Map<string, Set<(e: unknown) => void>>();
      const panes = new Map<string, HTMLElement>();

      const mapa = {
        getContainer: () => container,
        getPane: (nome: string) => panes.get(nome),
        createPane: (nome: string) => {
          const el = document.createElement('div');
          panes.set(nome, el);
          return el;
        },
        on: (ev: string, fn: (e: unknown) => void) => {
          if (!ouvintes.has(ev)) ouvintes.set(ev, new Set());
          ouvintes.get(ev)!.add(fn);
        },
        off: (ev: string, fn: (e: unknown) => void) => {
          ouvintes.get(ev)?.delete(fn);
        },
        addLayer: vi.fn(),
        removeLayer: vi.fn(),
        latLngToContainerPoint: (ll: [number, number] | { lat: number; lng: number }) => {
          const lat = Array.isArray(ll) ? ll[0] : ll.lat;
          const lng = Array.isArray(ll) ? ll[1] : ll.lng;
          return L.point(lng * 100, -lat * 100);
        }
      } as unknown as L.Map;

      const disparar = (ev: string, payload: unknown) => {
        for (const fn of ouvintes.get(ev) ?? []) fn(payload);
      };

      return { mapa, container, disparar };
    }

    it('coalesce múltiplos mousemove em um único requestAnimationFrame e cancela no desativar()', () => {
      const filaRaf = new Map<number, FrameRequestCallback>();
      let proximoRaf = 1;
      const rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
        const id = proximoRaf++;
        filaRaf.set(id, cb);
        return id;
      });
      const cancelRafSpy = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((id) => {
        filaRaf.delete(id);
      });

      const { mapa, container, disparar } = criarMapaMock();
      const aoEntradaValores = vi.fn();

      const controle = new ControleDesenho({
        map: mapa,
        buscarSnap: () => null,
        snapAtivo: () => false,
        aoGeometria: vi.fn(),
        aoMedir: vi.fn(),
        aoAmostrar: vi.fn(),
        aoDesativar: vi.fn(),
        aoEntradaValores
      });

      controle.ativar('poligono');
      controle.clicarEm([0, 0]);
      aoEntradaValores.mockClear();

      // Vários mousemove no mesmo quadro agendam apenas 1 rAF
      disparar('mousemove', { latlng: L.latLng(1, 1), containerPoint: L.point(10, 10) });
      disparar('mousemove', { latlng: L.latLng(2, 2), containerPoint: L.point(20, 20) });
      disparar('mousemove', { latlng: L.latLng(3, 3), containerPoint: L.point(30, 30) });

      expect(rafSpy).toHaveBeenCalledTimes(1);
      expect(aoEntradaValores).not.toHaveBeenCalled();

      // Quando o quadro executa, atualiza uma vez com a última posição
      const cb1 = filaRaf.get(1)!;
      filaRaf.delete(1);
      cb1(performance.now());
      expect(aoEntradaValores).toHaveBeenCalledTimes(1);
      expect(aoEntradaValores.mock.calls[0][0].cursor).toEqual([3, 3]);

      // Novo mousemove seguido de desativar() cancela o rAF pendente
      aoEntradaValores.mockClear();
      disparar('mousemove', { latlng: L.latLng(4, 4), containerPoint: L.point(40, 40) });
      expect(rafSpy).toHaveBeenCalledTimes(2);
      const cb2 = filaRaf.get(2)!;

      controle.desativar();
      expect(cancelRafSpy).toHaveBeenCalledWith(2);

      // Mesmo se o callback fosse invocado após desligar, não atualiza nada
      cb2(performance.now());
      expect(aoEntradaValores).not.toHaveBeenCalled();

      container.remove();
    });

    it('cancela rAF pendente antes de atualização síncrona (ex.: desfazerVertice)', () => {
      const filaRaf = new Map<number, FrameRequestCallback>();
      let proximoRaf = 1;
      vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
        const id = proximoRaf++;
        filaRaf.set(id, cb);
        return id;
      });
      const cancelRafSpy = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((id) => {
        filaRaf.delete(id);
      });

      const { mapa, container, disparar } = criarMapaMock();
      const controle = new ControleDesenho({
        map: mapa,
        buscarSnap: () => null,
        snapAtivo: () => false,
        aoGeometria: vi.fn(),
        aoMedir: vi.fn(),
        aoAmostrar: vi.fn(),
        aoDesativar: vi.fn()
      });

      controle.ativar('linha');
      controle.clicarEm([0, 0]);
      controle.clicarEm([1, 1]);

      disparar('mousemove', { latlng: L.latLng(2, 2), containerPoint: L.point(20, 20) });
      expect(filaRaf.size).toBe(1);

      expect(controle.desfazerVertice()).toBe(true);
      expect(cancelRafSpy).toHaveBeenCalledWith(1);
      expect(filaRaf.size).toBe(0);

      controle.desativar();
      container.remove();
    });
  });

  describe('SelecaoPorRegiao.selecionarNaCaixa() — pré-filtro AABB', () => {
    it('evita projetar vértices de polígonos fora da caixa envolvente', () => {
      const latLngToContainerPoint = vi.fn((p: [number, number]) => L.point(p[1] * 100, -p[0] * 100));
      const containerPointToLatLng = vi.fn((p: [number, number]) => L.latLng(-p[1] / 100, p[0] / 100));

      const dentro: Feicao = {
        id: 'dentro',
        camadaId: 'c1',
        geometria: { tipo: 'Polygon', aneis: [[[0, 0], [0, 1], [1, 1], [1, 0]]] },
        propriedades: {}
      };
      const longe: Feicao = {
        id: 'longe',
        camadaId: 'c1',
        geometria: {
          tipo: 'Polygon',
          aneis: [[[50, 50], [50, 51], [51, 51], [51, 50], [50.5, 50.5]]]
        },
        propriedades: {}
      };

      const selecionar = vi.fn();
      const sel = new SelecaoPorRegiao({
        obterMapa: () => ({ latLngToContainerPoint, containerPointToLatLng } as unknown as L.Map),
        obterLayerManager: () => ({
          getActiveSelectableLayers: () => [{ id: 'c1', tipo: 'feicoes' }]
        } as unknown as CanvasLayerManager),
        lista: () => [dentro, longe],
        desenhada: () => true,
        desativarFerramenta: vi.fn(),
        selecionar,
        alternarVarias: vi.fn()
      });

      sel.selecionarNaCaixa({ x1: -10, y1: -110, x2: 110, y2: 10 }, 'window', 'substituir');

      expect(selecionar).toHaveBeenCalledWith([{ camadaId: 'c1', id: 'dentro' }]);
      // Apenas os 4 vértices de `dentro` foram projetados; os 5 de `longe` foram pulados pelo AABB
      expect(latLngToContainerPoint).toHaveBeenCalledTimes(4);
    });
  });
});
