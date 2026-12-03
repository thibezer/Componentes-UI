import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import L from 'leaflet';
import { GerenciadorFeicoes } from '../src/components/ui-canvas-cad/cad-feicoes';
import { CanvasLayerManager } from '../src/gerencigeo-canvas/layer_manager';
import { RegraVersoes } from '../src/gerencigeo-canvas/feature_versoes';
import { resolverCliqueCentral } from '../src/gerencigeo-canvas/layer_hit_test';
import { CanvasFormas } from '../src/gerencigeo-canvas/renderers/canvas_formas_leaflet';
import { agendaFormas } from '../src/gerencigeo-canvas/renderers/agenda_fatias';
import type { CanvasLayerDef } from '../src/gerencigeo-canvas/types';

/*
 * Regressão da troca de zoom com o renderizador canvas (camada C): o zoom não pinta na hora. O bitmap atual é escalado
 * como prévia e o redesenho nítido vem pela agenda, em fatias e cancelável (zoom seguido não acumula redesenhos). O
 * hit-test usa a geometria original o tempo todo, mesmo com o redesenho a caminho.
 */

const mLat = 1 / 111320;
const mLon = 1 / (111320 * Math.cos((23.5 * Math.PI) / 180));

type Chamada = [string, ...unknown[]];

/** Contexto 2D que grava as chamadas por canvas (instalado antes de qualquer canvas, inclusive o buffer). */
function gravarCanvas() {
  const original = HTMLCanvasElement.prototype.getContext;
  const porCanvas = new WeakMap<HTMLCanvasElement, Chamada[]>();
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    let reg = porCanvas.get(this);
    if (!reg) { reg = []; porCanvas.set(this, reg); }
    const r = reg;
    const estado: Record<string, unknown> = {};
    return new Proxy({ canvas: this }, {
      get(alvo, k: string) {
        if (k in estado) return estado[k];
        if (k === 'canvas') return alvo.canvas;
        return (...a: unknown[]) => { r.push([k, ...a]); };
      },
      set(_, k: string, v) { estado[k] = v; r.push([`set:${k}`, v]); return true; }
    });
  } as never;
  return {
    doCanvas: (c: HTMLCanvasElement) => porCanvas.get(c) ?? [],
    restaurar: () => { HTMLCanvasElement.prototype.getContext = original; }
  };
}

/** Relógio de mentira para a agenda: quadros só rodam quando o teste manda; cada consulta ao relógio avança 1 ms. */
function relogioFalso() {
  let t = 0;
  const quadros: Array<() => void> = [];
  return {
    relogio: { agora: () => (t += 1), quadro: (cb: () => void) => { quadros.push(cb); }, ocioso: () => { /* sem ocioso */ } },
    quadro: (): boolean => { const cb = quadros.shift(); cb?.(); return !!cb; }
  };
}

function novo(zoom = 16) {
  const el = document.createElement('div');
  Object.defineProperty(el, 'clientWidth', { value: 800 });
  Object.defineProperty(el, 'clientHeight', { value: 600 });
  document.body.appendChild(el);
  const map = L.map(el, { preferCanvas: true, center: [-23.5, -46.6], zoom, zoomAnimation: false });
  const lm = new CanvasLayerManager([]);
  const regra = new RegraVersoes();
  const g = new GerenciadorFeicoes({ obterLayerManager: () => lm, obterMapa: () => map, regra, emitir: () => undefined });
  lm.attachMap(map, {
    config: {}, graphicScale: {}, regraVersoes: regra, renderizador: () => 'canvas',
    onLayerAction: (a: string, d: unknown) => { g.tratarAcaoCamada(a, d as never); }
  } as never);
  const defs = (): CanvasLayerDef[] => lm.getLayers();
  const clicar = (ll: L.LatLng) => {
    const cp = map.latLngToContainerPoint(ll);
    return resolverCliqueCentral(map, defs(), new MouseEvent('click', { clientX: cp.x, clientY: cp.y }));
  };
  const canvasBase = () => map.getPane('pane-c')!.querySelector('canvas') as HTMLCanvasElement;
  return { g, map, clicar, canvasBase };
}

const quad = (id: string, lat: number, lon: number, lado: number) => ({
  id, geometria: { tipo: 'Polygon', aneis: [[[lat, lon], [lat, lon + lado * mLon], [lat + lado * mLat, lon + lado * mLon], [lat + lado * mLat, lon]]] }
});

/** Grade de `n` quadrados de 40 m em volta do centro. */
const grade = (n: number) => Array.from({ length: n }, (_, i) =>
  quad(`q${i}`, -23.5 + ((i % 50) - 25) * 1e-4, -46.6 + (Math.floor(i / 50) - 25) * 1e-4, 40));

const pinta = (c: Chamada[]) => c.some(([k]) => k === 'fill' || k === 'stroke' || k === 'fillRect' || k === 'moveTo');

let rec: ReturnType<typeof gravarCanvas>;
let relogio: ReturnType<typeof relogioFalso>;
const fatiaOriginal = agendaFormas.fatiaMs;
const limiteOriginal = CanvasFormas.limiteFatiar;

beforeEach(() => {
  rec = gravarCanvas();
  relogio = relogioFalso();
  agendaFormas.usarRelogio(relogio.relogio);
});

afterEach(() => {
  agendaFormas.esvaziar();
  agendaFormas.usarRelogio(null);
  agendaFormas.fatiaMs = fatiaOriginal;
  CanvasFormas.limiteFatiar = limiteOriginal;
  rec.restaurar();
  document.body.innerHTML = '';
});

describe('troca de zoom: bitmap escalado e redesenho adiado', () => {
  it('o zoom escala o bitmap atual (drawImage ×2 sobre si mesmo), sem apagar nem pintar de forma síncrona', () => {
    const { g, map, canvasBase } = novo(16);
    g.definirFeicoes('c', grade(200));
    agendaFormas.esvaziar();
    const c = canvasBase();
    const reg = rec.doCanvas(c);
    expect(pinta(reg)).toBe(true); // o quadro inicial foi pintado
    const n = reg.length;

    map.setZoom(17, { animate: false });
    const naHora = reg.slice(n);
    const escala = naHora.find(([k, alvo]) => k === 'drawImage' && alvo === c);
    expect(escala).toBeDefined();
    expect(escala![4]).toBe(c.width * 2); // [nome, imagem, dx, dy, largura, altura]
    expect(escala![5]).toBe(c.height * 2);
    expect(naHora.some(([k, v]) => k === 'set:globalCompositeOperation' && v === 'copy')).toBe(true);
    expect(naHora.some(([k]) => k === 'clearRect')).toBe(false);
    expect(pinta(naHora)).toBe(false);
    expect(CanvasFormas.redesenhosPendentes()).toBeGreaterThan(0);

    agendaFormas.esvaziar(); // o redesenho nítido
    expect(pinta(reg.slice(n))).toBe(true);
    expect(CanvasFormas.redesenhosPendentes()).toBe(0);
  });

  it('zoom para fora escala por ½ e um zoom inválido (NaN) não lança', () => {
    const { g, map, canvasBase } = novo(16);
    g.definirFeicoes('c', grade(50));
    agendaFormas.esvaziar();
    const c = canvasBase();
    const reg = rec.doCanvas(c);
    const n = reg.length;
    map.setZoom(15, { animate: false });
    const escala = reg.slice(n).find(([k, alvo]) => k === 'drawImage' && alvo === c);
    expect(escala![4]).toBe(c.width / 2);
    expect(() => map.setZoom(Number.NaN, { animate: false })).not.toThrow();
    expect(() => agendaFormas.esvaziar()).not.toThrow();
  });
});

describe('redesenho cancelável: zoom seguido não acumula', () => {
  it('três zooms sem quadro no meio: um redesenho só conclui', () => {
    const { g, map } = novo(16);
    g.definirFeicoes('c', grade(200));
    agendaFormas.esvaziar();
    const antes = CanvasFormas.redesenhosConcluidos;
    map.setZoom(17, { animate: false });
    map.setZoom(18, { animate: false });
    map.setZoom(17, { animate: false });
    expect(CanvasFormas.redesenhosPendentes()).toBe(1);
    agendaFormas.esvaziar();
    expect(CanvasFormas.redesenhosConcluidos - antes).toBe(1);
  });

  it('o redesenho em andamento (fatiado) é cancelado pelo zoom seguinte e o último pinta a vista final', () => {
    const { g, map, canvasBase } = novo(16);
    g.definirFeicoes('c', grade(2500));
    agendaFormas.esvaziar();
    agendaFormas.fatiaMs = 2; // poucas consultas ao relógio por quadro: o redesenho leva vários quadros
    const antes = CanvasFormas.redesenhosConcluidos;
    // zoom frio: o 17 e o 15 já foram aquecidos no ocioso da carga (`esvaziar` roda a fila ociosa) e ficariam prontos num quadro
    map.setZoom(19, { animate: false });
    relogio.quadro();
    expect(CanvasFormas.redesenhosPendentes()).toBe(1); // começou e não terminou
    map.setZoom(20, { animate: false });
    let quadros = 0;
    while (relogio.quadro()) quadros++;
    expect(quadros).toBeGreaterThan(1);
    expect(CanvasFormas.redesenhosConcluidos - antes).toBe(1);
    expect(CanvasFormas.redesenhosPendentes()).toBe(0);
    expect(map.getZoom()).toBe(20);
    expect(canvasBase()).toBeTruthy();
  });

  it('lista grande: pinta em fatias no buffer; o canvas visível só recebe a prévia e, no fim, a troca pelo buffer', () => {
    CanvasFormas.limiteFatiar = 0;
    const { g, map, canvasBase } = novo(16);
    g.definirFeicoes('c', grade(1500));
    agendaFormas.esvaziar();
    agendaFormas.fatiaMs = 2;
    const c = canvasBase();
    const reg = rec.doCanvas(c);
    const n = reg.length;
    map.setZoom(17, { animate: false });
    let quadros = 0;
    while (CanvasFormas.redesenhosPendentes() > 0 && relogio.quadro()) {
      quadros++;
      if (CanvasFormas.redesenhosPendentes() > 0) expect(pinta(reg.slice(n))).toBe(false); // nunca meio quadro na tela
    }
    expect(quadros).toBeGreaterThan(2);
    const depois = reg.slice(n);
    expect(pinta(depois)).toBe(false); // o desenho foi todo no buffer
    const troca = depois.filter(([k]) => k === 'drawImage').pop()!;
    expect(troca[1]).not.toBe(c); // veio do buffer
    expect(troca[1]).toBeInstanceOf(HTMLCanvasElement);
    expect(pinta(rec.doCanvas(troca[1] as HTMLCanvasElement))).toBe(true);
  });

  it('pan durante o redesenho recomeça o redesenho com o quadro novo (o anterior é descartado)', () => {
    const { g, map } = novo(16);
    g.definirFeicoes('c', grade(2500));
    agendaFormas.esvaziar();
    agendaFormas.fatiaMs = 2;
    const antes = CanvasFormas.redesenhosConcluidos;
    map.setZoom(19, { animate: false }); // zoom frio (ver acima)
    relogio.quadro();
    map.panBy([300, 0], { animate: false });
    expect(CanvasFormas.redesenhosPendentes()).toBe(1);
    while (relogio.quadro());
    expect(CanvasFormas.redesenhosConcluidos - antes).toBe(1);
  });

  it('hit-test e seleção usam a geometria original enquanto o redesenho está a caminho', () => {
    const { g, map, clicar } = novo(16);
    g.definirFeicoes('c', [quad('a', -23.5, -46.6, 100), ...grade(100).map((f) => ({ ...f, id: `o${f.id}` }))]);
    agendaFormas.esvaziar();
    map.setZoom(18, { animate: false });
    expect(CanvasFormas.redesenhosPendentes()).toBe(1);
    expect(clicar(L.latLng(-23.5 + 50 * mLat, -46.6 + 50 * mLon))).toBe(true);
    expect(g.obterFeicoesSelecionadas().map((f) => f.id)).toEqual(['a']);
  });
});
