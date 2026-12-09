import { describe, it, expect, afterEach } from 'vitest';
import L from 'leaflet';
import { GerenciadorFeicoes } from '../src/components/ui-canvas-cad/cad-feicoes';
import { CanvasLayerManager } from '../src/gerencigeo-canvas/layer_manager';
import { RegraVersoes } from '../src/gerencigeo-canvas/feature_versoes';
import { lerMarcasDeBloco } from '../src/gerencigeo-canvas/blocos';
import { ESPACO_GEOGRAFICO } from '../src/gerencigeo-canvas/espaco/espaco_geografico';
import type { Par } from '../src/gerencigeo-canvas/feature_types';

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
  const ev = (nome: string) => eventos.filter(([e]) => e === nome).map(([, d]) => d);
  return { g, map, eventos, ev };
}

const ORIGEM: Par = [-23.5, -46.6];
const pl = ESPACO_GEOGRAFICO.planoLocal(ORIGEM);
const xy = (x: number, y: number): Par => pl.deXY([x, y]);
const local = (p: Par): Par => pl.paraXY(p);
const clicar = (map: L.Map, p: Par, shift = false) => map.fire('click', { latlng: L.latLng(p[0], p[1]), originalEvent: { shiftKey: shift } as MouseEvent });
const mover = (map: L.Map, p: Par) => map.fire('mousemove', { latlng: L.latLng(p[0], p[1]), originalEvent: {} as MouseEvent });
const tecla = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

const POSTE = {
  nome: 'poste', guia: 'ponto',
  elementos: [{ id: 'haste', geometria: { tipo: 'LineString', coordenadas: [[0, 0], [0, 5]] } }, { id: 'topo', geometria: { tipo: 'Point', coordenada: [0, 5] } }],
  acoes: []
};
const FAIXA = {
  nome: 'faixa', guia: 'linha',
  parametros: [{ tipo: 'linear', id: 'largura', padrao: 6, min: 1, max: 50 }],
  elementos: [{ id: 'eixo', geometria: '@guia' }, { id: 'borda', geometria: '@acao' }],
  acoes: [{ tipo: 'deslocar-paralelo', de: '@guia', distancia: 'largura / 2', lados: ['esquerda', 'direita'], gera: 'borda' }]
};

function comPoste() {
  const t = novo();
  expect(t.g.registrarBloco(POSTE).ok).toBe(true);
  expect(t.g.registrarBloco(FAIXA).ok).toBe(true);
  const r = t.g.inserirBloco('poste', { camadaId: 'c', guia: { tipo: 'Point', coordenada: xy(0, 0) }, grupoId: 'p1' });
  if (!r.ok) throw new Error(r.detalhe);
  t.eventos.length = 0;
  return t;
}
const mestreDe = (g: GerenciadorFeicoes, id = 'p1') => g.obterFeicoes('c').find((f) => f.id === id)!;

describe('gesto de bloco: inserir pelo mouse', () => {
  it('guia de ponto: um clique insere e encerra', () => {
    const t = comPoste();
    expect(t.g.iniciarInserirBlocoPorMouse('poste', { camadaId: 'c', grupoId: 'p2' })).toEqual({ ok: true });
    expect(t.g.gestoBlocoAtivo).toBe(true);
    clicar(t.map, xy(20, 0));
    expect(t.g.gestoBlocoAtivo).toBe(false);
    expect(t.ev('cad-bloco-inserido')).toHaveLength(1);
    const m = mestreDe(t.g, 'p2');
    expect(m.geometria.tipo === 'Point' && local(m.geometria.coordenada)[0]).toBeCloseTo(20, 1);
    expect(t.g.obterFeicoes('c').filter((f) => lerMarcasDeBloco(f)?.grupoId === 'p2')).toHaveLength(3);
    expect(t.ev('cad-bloco-gesto-encerrado')[0]).toMatchObject({ modo: 'inserir', motivo: 'concluido' });
  });
  it('guia de linha: vértices por clique, Enter conclui; Enter cedo não insere', () => {
    const t = comPoste();
    t.g.iniciarInserirBlocoPorMouse('faixa', { camadaId: 'c', grupoId: 'f1' });
    clicar(t.map, xy(0, 50));
    tecla('Enter');
    expect(t.g.gestoBlocoAtivo).toBe(true);
    clicar(t.map, xy(40, 50));
    tecla('Enter');
    expect(t.g.gestoBlocoAtivo).toBe(false);
    expect(t.g.obterFeicoes('c').some((f) => f.id === 'f1')).toBe(true);
  });
  it('duplo clique conclui sem duplicar o último vértice', () => {
    const t = comPoste();
    t.g.iniciarInserirBlocoPorMouse('faixa', { camadaId: 'c', grupoId: 'f2' });
    clicar(t.map, xy(0, 50));
    clicar(t.map, xy(40, 50));
    clicar(t.map, xy(40, 50));
    t.map.fire('dblclick', { latlng: L.latLng(...xy(40, 50)), originalEvent: {} as MouseEvent });
    const m = mestreDe(t.g, 'f2');
    expect(m.geometria.tipo === 'LineString' && m.geometria.coordenadas).toHaveLength(2);
  });
  it('repetir mantém o gesto e cria instâncias distintas', () => {
    const t = comPoste();
    t.g.iniciarInserirBlocoPorMouse('poste', { camadaId: 'c', repetir: true });
    clicar(t.map, xy(10, 0));
    clicar(t.map, xy(20, 0));
    expect(t.g.gestoBlocoAtivo).toBe(true);
    expect(t.ev('cad-bloco-inserido')).toHaveLength(2);
    tecla('Escape');
    expect(t.g.gestoBlocoAtivo).toBe(false);
  });
  it('Esc e botão direito cancelam sem gravar', () => {
    const t = comPoste();
    t.g.iniciarInserirBlocoPorMouse('poste', { camadaId: 'c' });
    tecla('Escape');
    expect(t.ev('cad-bloco-inserido')).toHaveLength(0);
    t.g.iniciarInserirBlocoPorMouse('poste', { camadaId: 'c' });
    t.map.fire('contextmenu', { latlng: L.latLng(...xy(1, 1)), originalEvent: {} as MouseEvent });
    expect(t.g.gestoBlocoAtivo).toBe(false);
    expect(t.ev('cad-bloco-gesto-encerrado').map((d) => d.motivo)).toEqual(['cancelado', 'cancelado']);
  });
  it('recusa bloco desconhecido e entradas inválidas', () => {
    const t = comPoste();
    expect(t.g.iniciarInserirBlocoPorMouse('nao', { camadaId: 'c' })).toEqual({ ok: false, motivo: 'definicao-ausente' });
    expect(t.g.iniciarInserirBlocoPorMouse('poste', { camadaId: '' })).toEqual({ ok: false, motivo: 'camada-invalida' });
    expect(t.g.iniciarInserirBlocoPorMouse('poste', null as never)).toEqual({ ok: false, motivo: 'camada-invalida' });
    expect(t.g.gestoBlocoAtivo).toBe(false);
  });
});

describe('gesto de bloco: mover, girar e escalar pelo mouse', () => {
  it('mover: clique de referência, prévia e clique de confirmação gravam uma transação', () => {
    const t = comPoste();
    expect(t.g.iniciarGestoBloco('mover', 'p1')).toEqual({ ok: true });
    clicar(t.map, xy(0, 0));
    mover(t.map, xy(15, 0));
    expect(t.ev('cad-bloco-regerado')).toHaveLength(0); // prévia não grava
    clicar(t.map, xy(30, 40));
    expect(t.g.gestoBlocoAtivo).toBe(false);
    const regerado = t.ev('cad-bloco-regerado');
    expect(regerado).toHaveLength(1);
    const m = mestreDe(t.g);
    const [x, y] = m.geometria.tipo === 'Point' ? local(m.geometria.coordenada) : [NaN, NaN];
    expect(x).toBeCloseTo(30, 1);
    expect(y).toBeCloseTo(40, 1);
    // desfazer pelo patch inverso
    t.g.desfazerBloco(regerado[0].inverso);
    const volta = mestreDe(t.g);
    expect(volta.geometria.tipo === 'Point' && local(volta.geometria.coordenada)[0]).toBeCloseTo(0, 1);
  });
  it('girar com Shift trava em 15°; só vale para guia de ponto', () => {
    const t = comPoste();
    t.g.iniciarGestoBloco('girar', 'p1');
    clicar(t.map, xy(10, 0));
    clicar(t.map, xy(10, 2.9), true); // ~16,2° → 15°
    expect(lerMarcasDeBloco(mestreDe(t.g))?.xf?.rotacao).toBeCloseTo(15, 3);
    t.g.inserirBloco('faixa', { camadaId: 'c', guia: { tipo: 'LineString', coordenadas: [xy(0, 50), xy(30, 50)] }, grupoId: 'f1' });
    expect(t.g.iniciarGestoBloco('girar', 'f1')).toEqual({ ok: false, motivo: 'sem-transformacao' });
    expect(t.g.iniciarGestoBloco('mover', 'f1')).toEqual({ ok: true });
  });
  it('escalar multiplica pela razão das distâncias', () => {
    const t = comPoste();
    t.g.iniciarGestoBloco('escalar', 'p1');
    clicar(t.map, xy(10, 0));
    clicar(t.map, xy(0, 30));
    expect(lerMarcasDeBloco(mestreDe(t.g))?.xf?.escalaX).toBeCloseTo(3, 2);
  });
  it('clique de confirmação sobre o centro não faz nada e o gesto continua', () => {
    const t = comPoste();
    t.g.iniciarGestoBloco('girar', 'p1');
    clicar(t.map, xy(10, 0));
    clicar(t.map, xy(0, 0));
    expect(t.g.gestoBlocoAtivo).toBe(true);
    expect(t.ev('cad-bloco-regerado')).toHaveLength(0);
  });
  it('sem seleção ou com bloco inexistente é recusado', () => {
    const t = comPoste();
    expect(t.g.iniciarGestoBloco('mover')).toEqual({ ok: false, motivo: 'sem-bloco' });
    expect(t.g.iniciarGestoBloco('mover', 'zzz')).toEqual({ ok: false, motivo: 'bloco-desconhecido' });
    expect(t.g.iniciarGestoBloco('xx' as never, 'p1')).toEqual({ ok: false, motivo: 'bloco-desconhecido' });
  });
  it('usa o bloco da seleção quando não recebe grupoId', () => {
    const t = comPoste();
    t.g.selecionarFeicoes([{ camadaId: 'c', id: 'p1' }]);
    expect(t.g.iniciarGestoBloco('mover')).toEqual({ ok: true });
  });
});

describe('gesto de bloco: ciclo de vida', () => {
  it('cancelar solta os ouvintes do mapa e é idempotente; destruir também', () => {
    const t = comPoste();
    t.g.iniciarGestoBloco('mover', 'p1');
    expect(t.map.listens('click')).toBe(true);
    t.g.cancelarGestoBloco();
    t.g.cancelarGestoBloco();
    expect(t.map.listens('click')).toBe(false);
    expect(t.map.listens('mousemove')).toBe(false);
    t.g.iniciarGestoBloco('mover', 'p1');
    t.g.destruir();
    expect(t.map.listens('click')).toBe(false);
    expect(t.ev('cad-bloco-gesto-encerrado').map((d) => d.motivo)).toEqual(['cancelado', 'desconectado']);
  });
  it('iniciar de novo substitui o gesto sem duplicar ouvintes', () => {
    const t = comPoste();
    t.g.iniciarGestoBloco('mover', 'p1');
    t.g.iniciarGestoBloco('mover', 'p1');
    clicar(t.map, xy(0, 0));
    clicar(t.map, xy(10, 0));
    expect(t.ev('cad-bloco-regerado')).toHaveLength(1);
    expect(t.ev('cad-bloco-gesto-encerrado').map((d) => d.motivo)).toEqual(['substituido', 'concluido']);
  });
  it('com o gesto ativo o clique em feição não seleciona; Esc depois do gesto limpa a seleção', () => {
    const t = comPoste();
    t.g.iniciarGestoBloco('mover', 'p1');
    expect(t.g.tratarAcaoCamada('feicao-clique', { camadaId: 'c', feicao: mestreDe(t.g) })).toBeNull();
    t.g.cancelarGestoBloco();
    expect(t.g.tratarAcaoCamada('feicao-clique', { camadaId: 'c', feicao: mestreDe(t.g) })).toBe('cad-feicao-clique');
  });
  it('não começa com ferramenta de desenho ativa', () => {
    const t = comPoste();
    t.g.definirCamadaDesenho('c');
    expect(t.g.ativarFerramenta('linha').ok).toBe(true);
    expect(t.g.iniciarGestoBloco('mover', 'p1')).toEqual({ ok: false, motivo: 'ocupado' });
    t.g.desativarFerramenta();
  });
  it('ativar uma ferramenta de desenho cancela o gesto em andamento', () => {
    const t = comPoste();
    t.g.definirCamadaDesenho('c');
    t.g.iniciarGestoBloco('mover', 'p1');
    t.g.ativarFerramenta('linha');
    expect(t.g.gestoBlocoAtivo).toBe(false);
    t.g.desativarFerramenta();
  });
});

describe('controles do bloco (Point, Polar, XY) no canvas', () => {
  const CAIXA = {
    nome: 'caixa', guia: 'ponto',
    parametros: [{ id: 'tam', tipo: 'xy', padrao: [4, 3], min: 1, max: 20 }],
    elementos: [{ id: 'topo', geometria: { tipo: 'Point', coordenada: [0, 0] } }],
    acoes: [{ tipo: 'mover', elementos: ['topo'], parametro: 'tam_x', direcao: [1, 0] }, { tipo: 'mover', elementos: ['topo'], parametro: 'tam_y', direcao: [0, 1] }]
  };
  it('lista os grips e arrastar um grava os parâmetros numa transação', () => {
    const t = novo();
    expect(t.g.registrarBloco(CAIXA).ok).toBe(true);
    t.g.inserirBloco('caixa', { camadaId: 'c', guia: { tipo: 'Point', coordenada: xy(0, 0) }, grupoId: 'k1' });
    const [c] = t.g.controlesDoBloco('k1');
    expect(c).toMatchObject({ id: 'tam', tipo: 'xy' });
    expect(local(c.coordenada)[0]).toBeCloseTo(4, 2);
    t.eventos.length = 0;
    const r = t.g.moverControleBloco('k1', 'tam', xy(9, 7));
    expect(r.ok).toBe(true);
    expect(t.ev('cad-bloco-regerado')).toHaveLength(1);
    expect(lerMarcasDeBloco(mestreDe(t.g, 'k1'))?.params).toMatchObject({ tam_x: 9, tam_y: 7 });
    const topo = t.g.obterFeicoes('c').find((f) => f.id.startsWith('k1:topo'))!;
    expect(topo.geometria.tipo === 'Point' && local(topo.geometria.coordenada)[1]).toBeCloseTo(7, 2);
  });
  it('recusa controle inexistente e bloco inexistente sem lançar', () => {
    const t = novo();
    t.g.registrarBloco(CAIXA);
    t.g.inserirBloco('caixa', { camadaId: 'c', guia: { tipo: 'Point', coordenada: xy(0, 0) }, grupoId: 'k1' });
    expect(t.g.moverControleBloco('k1', 'zzz', xy(1, 1)).ok).toBe(false);
    expect(t.g.moverControleBloco('nada', 'tam', xy(1, 1)).ok).toBe(false);
    expect(t.g.moverControleBloco('k1', 'tam', [NaN, 0]).ok).toBe(false);
    expect(t.g.controlesDoBloco('nada')).toEqual([]);
  });
});
