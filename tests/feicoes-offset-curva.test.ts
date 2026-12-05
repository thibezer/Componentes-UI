import { describe, it, expect, afterEach } from 'vitest';
import L from 'leaflet';
import { GerenciadorFeicoes } from '../src/components/ui-canvas-cad/cad-feicoes';
import { CanvasLayerManager } from '../src/gerencigeo-canvas/layer_manager';
import { offsetParalelo } from '../src/gerencigeo-canvas/feature_algoritmos';
import { amostrarCurva } from '../src/gerencigeo-canvas/feature_curvas';
import { distanciaMetros } from '../src/gerencigeo-canvas/feature_metricas';
import type { GeometriaFeicao, LatLonPar, NoCurva } from '../src/gerencigeo-canvas/feature_types';

afterEach(() => { document.body.innerHTML = ''; });

const C: LatLonPar = [-23.5, -46.6];
const xy = (x: number, y: number): LatLonPar => [C[0] + y / 111320, C[1] + x / 102200];
const K = 0.5522847498;

/** Círculo de raio r (m) como 4 nós de Bézier, anti-horário. */
function circulo(r: number): NoCurva[] {
  const k = r * K;
  return [
    { ponto: xy(r, 0), entrada: xy(r, -k), saida: xy(r, k) },
    { ponto: xy(0, r), entrada: xy(k, r), saida: xy(-k, r) },
    { ponto: xy(-r, 0), entrada: xy(-r, k), saida: xy(-r, -k) },
    { ponto: xy(0, -r), entrada: xy(-k, -r), saida: xy(k, -r) }
  ];
}

const poligonoCurvo = (r: number): GeometriaFeicao => {
  const nos = circulo(r);
  return { tipo: 'Polygon', aneis: [amostrarCurva(nos, true)], curva: nos };
};

function raios(g: GeometriaFeicao): number[] {
  if (g.tipo !== 'Polygon') throw new Error('tipo');
  return amostrarCurva(g.curva!, true, 16).map((p) => distanciaMetros(C, p));
}

describe('offset de curvas de Bézier', () => {
  it('círculo de Bézier: recuo e avanço continuam curva, com raio constante', () => {
    const dentro = offsetParalelo(poligonoCurvo(100), 10, 'esquerda')!;
    const fora = offsetParalelo(poligonoCurvo(100), 10, 'direita')!;
    expect(dentro.tipo).toBe('Polygon');
    if (dentro.tipo !== 'Polygon' || fora.tipo !== 'Polygon') throw new Error('tipo');
    expect(dentro.curva && dentro.curva.length).toBeGreaterThanOrEqual(4); // continua sendo Bézier
    expect(dentro.curva!.some((n) => n.entrada && n.saida)).toBe(true);
    for (const r of raios(dentro)) expect(r).toBeCloseTo(90, -0.3);
    for (const r of raios(fora)) expect(r).toBeCloseTo(110, -0.3);
    expect(Math.max(...raios(dentro)) - Math.min(...raios(dentro))).toBeLessThan(1);
    expect(Math.max(...raios(fora)) - Math.min(...raios(fora))).toBeLessThan(1.2);
  });

  it('o sentido do anel não importa (horário = anti-horário)', () => {
    const nos = circulo(100);
    const rev: NoCurva[] = [...nos].reverse().map((n) => ({ ponto: n.ponto, entrada: n.saida, saida: n.entrada }));
    const g: GeometriaFeicao = { tipo: 'Polygon', aneis: [amostrarCurva(rev, true)], curva: rev };
    const r = offsetParalelo(g, 10, 'esquerda')!;
    for (const v of raios(r)) expect(v).toBeCloseTo(90, -0.3);
  });

  it('recuo maior que o raio consome a curva: null', () => {
    expect(offsetParalelo(poligonoCurvo(100), 150, 'esquerda')).toBeNull();
    expect(offsetParalelo(poligonoCurvo(100), 120, 'esquerda')).toBeNull();
  });

  it('linha curva: o offset é curva e fica à distância pedida da original', () => {
    const nos: NoCurva[] = [
      { ponto: xy(0, 0), saida: xy(60, 0) },
      { ponto: xy(200, 100), entrada: xy(140, 100) }
    ];
    const g: GeometriaFeicao = { tipo: 'LineString', coordenadas: amostrarCurva(nos), curva: nos };
    const r = offsetParalelo(g, 8, 'esquerda')!;
    if (r.tipo !== 'LineString') throw new Error('tipo');
    expect(r.curva && r.curva.length).toBeGreaterThanOrEqual(2);
    expect(r.curva!.some((n) => n.entrada || n.saida)).toBe(true);
    const orig = amostrarCurva(nos, false, 200);
    for (const p of amostrarCurva(r.curva!, false, 16)) {
      const d = Math.min(...orig.map((q) => distanciaMetros(p, q)));
      expect(d).toBeGreaterThan(7.2);
      expect(d).toBeLessThan(8.8);
    }
    // esquerda de uma curva que sobe para a direita = lado norte/oeste: o início fica ao norte do original
    expect(r.curva![0].ponto[0]).toBeGreaterThan(C[0]);
  });

  it('nó de canto com alças: a junta é em esquadria e o resultado é finito', () => {
    // "D": reta embaixo e arco em cima; os dois nós das pontas são cantos
    const nos: NoCurva[] = [
      { ponto: xy(-100, 0), entrada: xy(-100, 55) },
      { ponto: xy(100, 0), saida: xy(100, 55) },
      { ponto: xy(0, 100), entrada: xy(55, 100), saida: xy(-55, 100) }
    ];
    const g: GeometriaFeicao = { tipo: 'Polygon', aneis: [amostrarCurva(nos, true)], curva: nos };
    const r = offsetParalelo(g, 6, 'esquerda');
    expect(r).not.toBeNull();
    if (!r || r.tipo !== 'Polygon') throw new Error('tipo');
    for (const n of r.curva!) {
      expect(Number.isFinite(n.ponto[0]) && Number.isFinite(n.ponto[1])).toBe(true);
    }
  });

  it('entradas hostis: alça com NaN, nós de menos, distância inválida', () => {
    const ruim: NoCurva[] = [{ ponto: xy(0, 0), saida: [NaN, 0] }, { ponto: xy(10, 10) }];
    expect(offsetParalelo({ tipo: 'LineString', coordenadas: [xy(0, 0), xy(10, 10)], curva: ruim }, 5, 'esquerda')).toBeNull();
    const g = poligonoCurvo(100);
    expect(offsetParalelo(g, 0, 'esquerda')).toBeNull();
    expect(offsetParalelo(g, NaN, 'direita')).toBeNull();
    expect(offsetParalelo(g, -3, 'direita')).toBeNull();
  });
});

function novo() {
  const el = document.createElement('div');
  Object.defineProperty(el, 'clientWidth', { value: 800 });
  Object.defineProperty(el, 'clientHeight', { value: 600 });
  document.body.appendChild(el);
  const map = L.map(el, { preferCanvas: true, center: [-23.5, -46.6], zoom: 16 });
  const lm = new CanvasLayerManager([]);
  const g = new GerenciadorFeicoes({ obterLayerManager: () => lm, obterMapa: () => map, emitir: () => undefined, aoFerramenta: () => undefined });
  lm.attachMap(map, { config: {}, graphicScale: {}, onLayerAction: () => undefined } as never);
  const tecla = (key: string, alvo: EventTarget = window) => alvo.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  return { g, el, tecla };
}

const eixo = { id: 'eixo', geometria: { tipo: 'LineString', coordenadas: [[-23.5, -46.6], [-23.5, -46.595]] } };
const norte = (p: LatLonPar, m: number): LatLonPar => [p[0] + m / 111320, p[1]];

describe('offset interativo: Múltiplo e distância digitada', () => {
  it('Múltiplo: cada clique gera o próximo offset a partir do último, sem escolher de novo', () => {
    const { g } = novo();
    g.definirFeicoes('c', [eixo]);
    g.ativarFerramenta('offset');
    const c = g.desenhoOffset!;
    c.definirDistancia(20);
    c.definirMultiplo(true);
    expect(c.modoMultiplo).toBe(true);
    c.clicarEm([-23.5, -46.5975]); // escolhe
    c.clicarEm(norte([-23.5, -46.5975], 30)); // 1º offset, 20 m ao norte
    expect(c.objeto?.id).not.toBe('eixo');
    c.clicarEm(norte([-23.5, -46.5975], 70)); // 2º, 20 m depois do 1º
    const lista = g.obterFeicoes('c');
    expect(lista).toHaveLength(3);
    const ultima = lista[2].geometria;
    if (ultima.tipo !== 'LineString') throw new Error('tipo');
    expect(distanciaMetros([-23.5, -46.6], ultima.coordenadas[0])).toBeCloseTo(40, 0);
    expect(c.objeto).not.toBeNull();
    c.definirMultiplo(false);
  });

  it('sem Múltiplo o comportamento antigo continua: solta o objeto depois do offset', () => {
    const { g } = novo();
    g.definirFeicoes('c', [eixo]);
    g.ativarFerramenta('offset');
    const c = g.desenhoOffset!;
    c.clicarEm([-23.5, -46.5975]);
    c.clicarEm(norte([-23.5, -46.5975], 30));
    expect(c.objeto).toBeNull();
  });

  it('digitar números com o objeto escolhido preenche a distância e o Enter cria o offset do lado do cursor', () => {
    const { g, el, tecla } = novo();
    g.definirFeicoes('c', [eixo]);
    g.ativarFerramenta('offset');
    const c = g.desenhoOffset!;
    c.clicarEm([-23.5, -46.5975]);
    c.moverPara(norte([-23.5, -46.5975], 50)); // cursor ao norte
    tecla('1');
    tecla('5');
    const campo = el.querySelector<HTMLInputElement>('[data-campo="distancia"]')!;
    campo.value = '15'; // o navegador acrescenta o 2º dígito no campo focado
    campo.dispatchEvent(new Event('input'));
    expect(c.distanciaAtual).toBe(15);
    tecla('Enter', campo);
    const nova = g.obterFeicoes('c').find((f) => f.id !== 'eixo')!;
    if (nova.geometria.tipo !== 'LineString') throw new Error('tipo');
    expect(distanciaMetros([-23.5, -46.6], nova.geometria.coordenadas[0])).toBeCloseTo(15, 0);
    expect(nova.geometria.coordenadas[0][0]).toBeGreaterThan(-23.5);
  });

  it('dígito sem objeto escolhido não mexe no campo', () => {
    const { g, tecla } = novo();
    g.ativarFerramenta('offset');
    const c = g.desenhoOffset!;
    tecla('7');
    expect(c.distanciaAtual).toBe(10);
  });

  it('não multiplica os nós: curva suave de 8 nós, recuo pequeno, fica com poucos nós a mais', () => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 7; i++) { const t = (Math.PI * 1.1 * i) / 7 - 0.3; pts.push([200 * Math.cos(t), 100 * Math.sin(t)]); }
    const nos: NoCurva[] = pts.map((p, i) => {
      const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, pts.length - 1)];
      const tx = (b[0] - a[0]) / 6, ty = (b[1] - a[1]) / 6;
      return { ponto: xy(p[0], p[1]), entrada: xy(p[0] - tx, p[1] - ty), saida: xy(p[0] + tx, p[1] + ty), modo: 'suave' };
    });
    const g: GeometriaFeicao = { tipo: 'LineString', coordenadas: amostrarCurva(nos, false), curva: nos };
    for (const lado of ['esquerda', 'direita'] as const) {
      const r = offsetParalelo(g, 3, lado)!;
      expect(r.tipo === 'LineString' && r.curva!.length).toBeLessThanOrEqual(12);
    }
  });
});
