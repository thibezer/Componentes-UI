import { describe, it, expect, afterEach } from 'vitest';
import L from 'leaflet';
import { GerenciadorFeicoes } from '../src/components/ui-canvas-cad/cad-feicoes';
import { CanvasLayerManager } from '../src/gerencigeo-canvas/layer_manager';
import { RegraVersoes } from '../src/gerencigeo-canvas/feature_versoes';
import { ESPACO_GEOGRAFICO } from '../src/gerencigeo-canvas/espaco/espaco_geografico';
import type { Feicao, Par } from '../src/gerencigeo-canvas/feature_types';

afterEach(() => { document.body.innerHTML = ''; });

function novo() {
  const el = document.createElement('div');
  Object.defineProperty(el, 'clientWidth', { value: 800 });
  Object.defineProperty(el, 'clientHeight', { value: 600 });
  document.body.appendChild(el);
  const map = L.map(el, { preferCanvas: true, center: [-23.5, -46.6], zoom: 16 });
  const lm = new CanvasLayerManager([]);
  const eventos: Array<[string, any]> = [];
  const regra = new RegraVersoes();
  const g = new GerenciadorFeicoes({ obterLayerManager: () => lm, obterMapa: () => map, regra, emitir: (e, d) => eventos.push([e, d]) });
  lm.attachMap(map, { config: {}, graphicScale: {}, onLayerAction: () => undefined, regraVersoes: regra } as never);
  g.definirSnap(false);
  const ev = (nome: string) => eventos.filter(([e]) => e === nome).map(([, d]) => d);
  return { g, map, lm, eventos, ev };
}

const ORIGEM: Par = [-23.5, -46.6];
const pl = ESPACO_GEOGRAFICO.planoLocal(ORIGEM);
const xy = (x: number, y: number): Par => pl.deXY([x, y]);
const local = (p: Par): Par => pl.paraXY(p);
const clicar = (map: L.Map, p: Par, shift = false) => map.fire('click', { latlng: L.latLng(p[0], p[1]), originalEvent: { shiftKey: shift, button: 0 } as MouseEvent });
const mexer = (map: L.Map, p: Par) => map.fire('mousemove', { latlng: L.latLng(p[0], p[1]), originalEvent: {} as MouseEvent });
const tecla = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

const ponto = (id: string, x: number, y: number) => ({ id, geometria: { tipo: 'Point', coordenada: xy(x, y) } });
const linha = (id: string, a: [number, number], b: [number, number]) => ({ id, geometria: { tipo: 'LineString', coordenadas: [xy(...a), xy(...b)] } });
const triangulo = (id: string) => ({ id, geometria: { tipo: 'Polygon', aneis: [[xy(0, 0), xy(10, 0), xy(0, 10)]] } });

/** Primeiro vértice/ponto da feição, em metros locais. */
function origem(f: Feicao | undefined): Par {
  const g = f!.geometria;
  const p = g.tipo === 'Point' ? g.coordenada : g.tipo === 'LineString' ? g.coordenadas[0] : g.tipo === 'Polygon' ? g.aneis[0][0] : [NaN, NaN];
  return local(p as Par);
}
const feicao = (g: GerenciadorFeicoes, c: string, id: string) => g.obterFeicoes(c).find((f) => f.id === id);

function comFeicoes() {
  const t = novo();
  t.g.definirFeicoes('a', [ponto('p1', 0, 0), linha('l1', [0, 10], [20, 10]), triangulo('t1')]);
  t.g.definirFeicoes('b', [ponto('q1', 5, 5)]);
  t.eventos.length = 0;
  return t;
}

describe('moverFeicoes (API numérica)', () => {
  it('move uma feição em metros e emite cad-feicao-movida com camada, ids e deslocamento', () => {
    const t = comFeicoes();
    const r = t.g.moverFeicoes([{ camadaId: 'a', id: 'p1' }], 12, -7);
    expect(r.ok).toBe(true);
    const [x, y] = origem(feicao(t.g, 'a', 'p1'));
    expect(x).toBeCloseTo(12, 1);
    expect(y).toBeCloseTo(-7, 1);
    const e = t.ev('cad-feicao-movida');
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ camadaId: 'a', ids: ['p1'], lesteM: 12, norteM: -7 });
  });

  it('move várias feições (linha, polígono e ponto) de duas camadas num só evento', () => {
    const t = comFeicoes();
    const r = t.g.moverFeicoes([{ camadaId: 'a', id: 'l1' }, { camadaId: 'a', id: 't1' }, { camadaId: 'b', id: 'q1' }], 100, 0);
    expect(r.ok && r.movidas).toHaveLength(3);
    expect(origem(feicao(t.g, 'a', 'l1'))[0]).toBeCloseTo(100, 1);
    expect(origem(feicao(t.g, 'a', 't1'))[0]).toBeCloseTo(100, 1);
    expect(origem(feicao(t.g, 'b', 'q1'))[0]).toBeCloseTo(105, 1);
    expect(origem(feicao(t.g, 'a', 'p1'))[0]).toBeCloseTo(0, 1); // fora da lista: intacta
    const e = t.ev('cad-feicao-movida');
    expect(e).toHaveLength(1);
    expect(e[0].camadaId).toBeNull(); // várias camadas
    expect(e[0].ids.sort()).toEqual(['l1', 'q1', 't1']);
  });

  it('camada bloqueada: não move, emite cad-movimento-recusado e devolve o motivo', () => {
    const t = comFeicoes();
    t.lm.getLayerDef('a')!.bloqueada = true;
    const r = t.g.moverFeicoes([{ camadaId: 'a', id: 'p1' }], 10, 10);
    expect(r).toMatchObject({ ok: false, motivo: 'camada-bloqueada' });
    expect(origem(feicao(t.g, 'a', 'p1'))[0]).toBeCloseTo(0, 1);
    expect(t.ev('cad-feicao-movida')).toHaveLength(0);
    expect(t.ev('cad-movimento-recusado')).toEqual([{ camadaId: 'a', motivo: 'camada-bloqueada', ids: ['p1'] }]);
  });

  it('seleção mista: a camada bloqueada é pulada e o resto se move', () => {
    const t = comFeicoes();
    t.lm.getLayerDef('a')!.bloqueada = true;
    const r = t.g.moverFeicoes([{ camadaId: 'a', id: 'p1' }, { camadaId: 'b', id: 'q1' }], 10, 0);
    expect(r.ok && r.movidas).toEqual([{ camadaId: 'b', id: 'q1' }]);
    expect(r.ok && r.recusadas).toEqual([{ camadaId: 'a', id: 'p1', motivo: 'camada-bloqueada' }]);
    expect(origem(feicao(t.g, 'b', 'q1'))[0]).toBeCloseTo(15, 1);
    expect(t.ev('cad-movimento-recusado')).toHaveLength(1);
  });

  it('desfazer é um passo só: o inverso restaura todas as camadas e o inverso do inverso refaz', () => {
    const t = comFeicoes();
    const r = t.g.moverFeicoes([{ camadaId: 'a', id: 'p1' }, { camadaId: 'a', id: 'l1' }, { camadaId: 'b', id: 'q1' }], 30, 40);
    if (!r.ok) throw new Error('falhou');
    expect(t.ev('cad-feicao-movida')).toHaveLength(1);
    const refazer = t.g.desfazerBloco(r.inverso)!;
    expect(origem(feicao(t.g, 'a', 'p1'))[0]).toBeCloseTo(0, 1);
    expect(origem(feicao(t.g, 'a', 'l1'))[1]).toBeCloseTo(10, 1);
    expect(origem(feicao(t.g, 'b', 'q1'))[0]).toBeCloseTo(5, 1);
    t.g.desfazerBloco(refazer);
    expect(origem(feicao(t.g, 'a', 'p1'))[0]).toBeCloseTo(30, 1);
    expect(origem(feicao(t.g, 'b', 'q1'))[1]).toBeCloseTo(45, 1);
  });

  it('entradas hostis não lançam nem gravam', () => {
    const t = comFeicoes();
    expect(t.g.moverFeicoes(null as never, 1, 1)).toMatchObject({ ok: false, motivo: 'sem-feicoes' });
    expect(t.g.moverFeicoes([null, 3, { camadaId: 'a' }] as never, 1, 1).ok).toBe(false);
    expect(t.g.moverFeicoes([{ camadaId: 'zzz', id: 'x' }], 1, 1)).toMatchObject({ ok: false, motivo: 'inexistente' });
    expect(t.g.moverFeicoes([{ camadaId: 'a', id: 'p1' }], NaN, 1)).toMatchObject({ ok: false, motivo: 'deslocamento-invalido' });
    expect(t.g.moverFeicoes([{ camadaId: 'a', id: 'p1' }], Infinity, 0)).toMatchObject({ ok: false, motivo: 'deslocamento-invalido' });
    expect(t.g.moverFeicoes([{ camadaId: 'a', id: 'p1' }], 0, 0)).toMatchObject({ ok: false, motivo: 'sem-deslocamento' });
    expect(t.ev('cad-feicao-movida')).toHaveLength(0);
    expect(origem(feicao(t.g, 'a', 'p1'))[0]).toBeCloseTo(0, 1);
  });

  it('refs repetidas movem a feição uma vez só', () => {
    const t = comFeicoes();
    t.g.moverFeicoes([{ camadaId: 'a', id: 'p1' }, { camadaId: 'a', id: 'p1' }], 10, 0);
    expect(origem(feicao(t.g, 'a', 'p1'))[0]).toBeCloseTo(10, 1);
  });
});

describe('ferramenta mover pelo mouse', () => {
  it('move a seleção: clique de referência, prévia (nada gravado) e clique de destino', () => {
    const t = comFeicoes();
    t.g.selecionarFeicoes([{ camadaId: 'a', id: 'p1' }, { camadaId: 'a', id: 'l1' }]);
    expect(t.g.ativarFerramenta('mover')).toEqual({ ok: true });
    expect(t.g.ferramentaAtiva).toBe('mover');
    expect(t.g.moverFeicoesAtivo).toBe(true);
    clicar(t.map, xy(0, 0));
    mexer(t.map, xy(15, 5));
    expect(t.ev('cad-feicao-movida')).toHaveLength(0); // prévia não grava
    expect(origem(feicao(t.g, 'a', 'p1'))[0]).toBeCloseTo(0, 1);
    clicar(t.map, xy(30, 40));
    expect(t.g.moverFeicoesAtivo).toBe(false);
    expect(t.g.ferramentaAtiva).toBeNull();
    const [x, y] = origem(feicao(t.g, 'a', 'p1'));
    expect(x).toBeCloseTo(30, 1);
    expect(y).toBeCloseTo(40, 1);
    expect(origem(feicao(t.g, 'a', 'l1'))[1]).toBeCloseTo(50, 1);
    expect(origem(feicao(t.g, 'a', 't1'))[0]).toBeCloseTo(0, 1); // não estava selecionada
    const e = t.ev('cad-feicao-movida');
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ camadaId: 'a', lesteM: expect.closeTo(30, 1), norteM: expect.closeTo(40, 1) });
    expect(e[0].ids.sort()).toEqual(['l1', 'p1']);
    expect(t.ev('cad-ferramenta').map((d) => d.ferramenta)).toEqual(['mover', null]);
    expect(t.ev('cad-mover-gesto-encerrado')[0]).toMatchObject({ motivo: 'concluido' });
  });

  it('um passo de desfazer para várias feições', () => {
    const t = comFeicoes();
    t.g.selecionarFeicoes([{ camadaId: 'a', id: 'p1' }, { camadaId: 'a', id: 't1' }, { camadaId: 'b', id: 'q1' }]);
    t.g.moverFeicoesPorMouse();
    clicar(t.map, xy(0, 0));
    clicar(t.map, xy(20, 20));
    const e = t.ev('cad-feicao-movida');
    expect(e).toHaveLength(1);
    t.g.desfazerBloco(e[0].inverso);
    expect(origem(feicao(t.g, 'a', 'p1'))).toEqual([expect.closeTo(0, 1), expect.closeTo(0, 1)]);
    expect(origem(feicao(t.g, 'b', 'q1'))).toEqual([expect.closeTo(5, 1), expect.closeTo(5, 1)]);
  });

  it('Shift trava a direção em múltiplos de 45° (ortogonal)', () => {
    const t = comFeicoes();
    t.g.selecionarFeicoes([{ camadaId: 'a', id: 'p1' }]);
    t.g.moverFeicoesPorMouse();
    clicar(t.map, xy(0, 0));
    clicar(t.map, xy(30, 2), true); // ~3,8° → 0°
    const [x, y] = origem(feicao(t.g, 'a', 'p1'));
    expect(x).toBeGreaterThan(29);
    expect(Math.abs(y)).toBeLessThan(0.01);
  });

  it('respeita o snap: o destino gruda no vértice próximo', () => {
    const t = novo();
    t.g.definirFeicoes('a', [ponto('p1', 0, 0)]);
    t.g.definirFeicoes('b', [ponto('alvo', 50, 0)]);
    t.g.definirSnap(true);
    t.g.selecionarFeicoes([{ camadaId: 'a', id: 'p1' }]);
    t.g.moverFeicoesPorMouse();
    clicar(t.map, xy(0, 0));
    clicar(t.map, xy(50.4, 0.3)); // a menos de 1 px do ponto
    expect(origem(feicao(t.g, 'a', 'p1'))[0]).toBeCloseTo(50, 3);
  });

  it('Esc cancela: nada é gravado, a prévia volta e os ouvintes saem do mapa', () => {
    const t = comFeicoes();
    t.g.selecionarFeicoes([{ camadaId: 'a', id: 'p1' }]);
    t.g.moverFeicoesPorMouse();
    expect(t.map.listens('click')).toBe(true);
    clicar(t.map, xy(0, 0));
    mexer(t.map, xy(25, 25));
    tecla('Escape');
    expect(t.g.moverFeicoesAtivo).toBe(false);
    expect(t.map.listens('click')).toBe(false);
    expect(t.map.listens('mousemove')).toBe(false);
    expect(t.ev('cad-feicao-movida')).toHaveLength(0);
    expect(origem(feicao(t.g, 'a', 'p1'))[0]).toBeCloseTo(0, 1);
    expect(t.ev('cad-mover-gesto-encerrado')[0]).toMatchObject({ motivo: 'cancelado' });
    expect(t.ev('cad-ferramenta').map((d) => d.ferramenta)).toEqual(['mover', null]);
    // Esc de novo não faz nada (idempotente)
    tecla('Escape');
    expect(t.ev('cad-mover-gesto-encerrado')).toHaveLength(1);
  });

  it('botão direito também cancela', () => {
    const t = comFeicoes();
    t.g.selecionarFeicoes([{ camadaId: 'a', id: 'p1' }]);
    t.g.moverFeicoesPorMouse();
    clicar(t.map, xy(0, 0));
    t.map.fire('contextmenu', { latlng: L.latLng(...xy(1, 1)), originalEvent: {} as MouseEvent });
    expect(t.g.moverFeicoesAtivo).toBe(false);
    expect(t.ev('cad-feicao-movida')).toHaveLength(0);
  });

  it('camada bloqueada: a ferramenta não liga e emite a recusa', () => {
    const t = comFeicoes();
    t.lm.getLayerDef('a')!.bloqueada = true;
    t.g.selecionarFeicoes([{ camadaId: 'a', id: 'p1' }]);
    expect(t.g.ativarFerramenta('mover')).toEqual({ ok: false, motivo: 'camada-bloqueada' });
    expect(t.g.moverFeicoesAtivo).toBe(false);
    expect(t.ev('cad-movimento-recusado')).toEqual([{ camadaId: 'a', motivo: 'camada-bloqueada', ids: ['p1'] }]);
    expect(t.map.listens('click')).toBe(false);
  });

  it('camada bloqueada depois de ligar: o destino é recusado e nada muda', () => {
    const t = comFeicoes();
    t.g.selecionarFeicoes([{ camadaId: 'a', id: 'p1' }]);
    t.g.moverFeicoesPorMouse();
    clicar(t.map, xy(0, 0));
    t.lm.getLayerDef('a')!.bloqueada = true;
    clicar(t.map, xy(10, 0));
    expect(t.g.moverFeicoesAtivo).toBe(false);
    expect(t.ev('cad-feicao-movida')).toHaveLength(0);
    expect(t.ev('cad-movimento-recusado')).toHaveLength(1);
    expect(t.ev('cad-mover-gesto-encerrado')[0]).toMatchObject({ motivo: 'erro' });
    expect(origem(feicao(t.g, 'a', 'p1'))[0]).toBeCloseTo(0, 1);
  });

  it('sem seleção é recusado; refs explícitas dispensam a seleção', () => {
    const t = comFeicoes();
    expect(t.g.ativarFerramenta('mover')).toEqual({ ok: false, motivo: 'sem-selecao' });
    expect(t.g.moverFeicoesPorMouse([])).toEqual({ ok: false, motivo: 'sem-selecao' });
    expect(t.g.moverFeicoesPorMouse([{ camadaId: 'b', id: 'q1' }])).toEqual({ ok: true });
    clicar(t.map, xy(0, 0));
    clicar(t.map, xy(1, 0));
    expect(origem(feicao(t.g, 'b', 'q1'))[0]).toBeCloseTo(6, 1);
  });

  it('destino igual à referência é ignorado e o gesto continua', () => {
    const t = comFeicoes();
    t.g.selecionarFeicoes([{ camadaId: 'a', id: 'p1' }]);
    t.g.moverFeicoesPorMouse();
    clicar(t.map, xy(3, 3));
    clicar(t.map, xy(3, 3));
    expect(t.g.moverFeicoesAtivo).toBe(true);
    expect(t.ev('cad-feicao-movida')).toHaveLength(0);
    t.g.cancelarMoverFeicoes();
  });

  it('com o gesto ativo o clique em feição não seleciona', () => {
    const t = comFeicoes();
    t.g.selecionarFeicoes([{ camadaId: 'a', id: 'p1' }]);
    t.g.moverFeicoesPorMouse();
    expect(t.g.tratarAcaoCamada('feicao-clique', { camadaId: 'a', feicao: feicao(t.g, 'a', 'l1')! })).toBeNull();
    t.g.cancelarMoverFeicoes();
    expect(t.g.tratarAcaoCamada('feicao-clique', { camadaId: 'a', feicao: feicao(t.g, 'a', 'l1')! })).toBe('cad-feicao-clique');
  });

  it('alternar pela barra liga e desliga; outra ferramenta e desativar cancelam', () => {
    const t = comFeicoes();
    t.g.definirCamadaDesenho('a');
    t.g.selecionarFeicoes([{ camadaId: 'a', id: 'p1' }]);
    expect(t.g.alternarFerramenta('mover').ok).toBe(true);
    expect(t.g.moverFeicoesAtivo).toBe(true);
    expect(t.g.alternarFerramenta('mover').ok).toBe(true);
    expect(t.g.moverFeicoesAtivo).toBe(false);
    t.g.ativarFerramenta('mover');
    t.g.ativarFerramenta('linha');
    expect(t.g.moverFeicoesAtivo).toBe(false);
    expect(t.g.ferramentaAtiva).toBe('linha');
    t.g.ativarFerramenta('mover'); // troca a linha pelo mover
    expect(t.g.ferramentaAtiva).toBe('mover');
    t.g.desativarFerramenta();
    expect(t.g.moverFeicoesAtivo).toBe(false);
    expect(t.g.ferramentaAtiva).toBeNull();
  });

  it('iniciar de novo substitui o gesto sem duplicar ouvintes; destruir solta tudo', () => {
    const t = comFeicoes();
    t.g.selecionarFeicoes([{ camadaId: 'a', id: 'p1' }]);
    t.g.moverFeicoesPorMouse();
    t.g.moverFeicoesPorMouse();
    clicar(t.map, xy(0, 0));
    clicar(t.map, xy(10, 0));
    expect(t.ev('cad-feicao-movida')).toHaveLength(1);
    expect(origem(feicao(t.g, 'a', 'p1'))[0]).toBeCloseTo(10, 1);
    t.g.moverFeicoesPorMouse();
    t.g.destruir();
    expect(t.map.listens('click')).toBe(false);
    expect(t.ev('cad-mover-gesto-encerrado').map((d) => d.motivo).pop()).toBe('desconectado');
  });
});

describe('mover com bloco selecionado', () => {
  const POSTE = {
    nome: 'poste', guia: 'ponto',
    elementos: [{ id: 'haste', geometria: { tipo: 'LineString', coordenadas: [[0, 0], [0, 5]] } }],
    acoes: []
  };

  it('usa o gesto de blocos (e não o de feições comuns)', () => {
    const t = comFeicoes();
    expect(t.g.registrarBloco(POSTE).ok).toBe(true);
    const r = t.g.inserirBloco('poste', { camadaId: 'a', guia: { tipo: 'Point', coordenada: xy(0, 0) }, grupoId: 'p9' });
    if (!r.ok) throw new Error(r.detalhe);
    t.g.selecionarFeicoes([{ camadaId: 'a', id: 'p9' }]);
    expect(t.g.ativarFerramenta('mover')).toEqual({ ok: true });
    expect(t.g.gestoBlocoAtivo).toBe(true);
    expect(t.g.moverFeicoesAtivo).toBe(false);
    expect(t.g.ferramentaAtiva).toBe('mover');
    clicar(t.map, xy(0, 0));
    clicar(t.map, xy(10, 0));
    expect(t.ev('cad-bloco-regerado')).toHaveLength(1);
    expect(t.ev('cad-feicao-movida')).toHaveLength(0);
  });

  it('moverFeicoes recusa feições de bloco (o bloco se move por moverBloco)', () => {
    const t = comFeicoes();
    t.g.registrarBloco(POSTE);
    t.g.inserirBloco('poste', { camadaId: 'a', guia: { tipo: 'Point', coordenada: xy(0, 0) }, grupoId: 'p9' });
    const r = t.g.moverFeicoes([{ camadaId: 'a', id: 'p9' }], 5, 5);
    expect(r).toMatchObject({ ok: false, motivo: 'bloco' });
  });
});
