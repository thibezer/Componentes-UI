import { describe, it, expect, afterEach, vi } from 'vitest';
import L from 'leaflet';
import { EditorVertices, type InfoAlcaEditor } from '../src/gerencigeo-canvas/feature_editor_vertices';
import { ControleOffset, type InfoRotuloOffset, type EstadoOffset } from '../src/gerencigeo-canvas/feature_offset_controle';
import { CursoresRemotos } from '../src/gerencigeo-canvas/feature_cursores';
import { AlcaEscala } from '../src/gerencigeo-canvas/alca_escala';
import { CanvasSelecaoBox, type EstadoCaixaSelecao } from '../src/gerencigeo-canvas/canvas_selecao_box';
import { resolverVisual, type OpcaoVisual } from '../src/gerencigeo-canvas/feature_visuais';
import { GerenciadorFeicoes } from '../src/components/ui-canvas-cad/cad-feicoes';
import { CanvasLayerManager } from '../src/gerencigeo-canvas/layer_manager';
import type { Feicao } from '../src/gerencigeo-canvas/feature_types';

afterEach(() => { document.body.innerHTML = ''; });

function criarMapa(zoom = 16): L.Map {
  const el = document.createElement('div');
  Object.defineProperty(el, 'clientWidth', { value: 800 });
  Object.defineProperty(el, 'clientHeight', { value: 600 });
  document.body.appendChild(el);
  return L.map(el, { center: [-23.505, -46.595], zoom });
}

const elemento = (id: string): HTMLElement => {
  const e = document.createElement('i');
  e.dataset.app = id;
  return e;
};

describe('resolverVisual', () => {
  it('padrão, nenhum, função com elemento, texto (vira nó de texto, nunca HTML), vazio, nulo e função que lança', () => {
    expect(resolverVisual(undefined, 1)).toBe('padrao');
    expect(resolverVisual('padrao', 1)).toBe('padrao');
    expect(resolverVisual('nenhum', 1)).toBe('nenhum');
    const el = elemento('x');
    expect(resolverVisual(() => el, 1)).toBe(el);
    const t = resolverVisual(() => '<img src=x onerror=alert(1)>', 1) as HTMLElement;
    expect(t.children.length).toBe(0);
    expect(t.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(resolverVisual(() => '', 1)).toBe('padrao');
    expect(resolverVisual(() => null, 1)).toBe('padrao');
    expect(resolverVisual(() => { throw new Error('x'); }, 1)).toBe('padrao');
    expect(resolverVisual((() => 42) as never, 1)).toBe('padrao');
  });
});

describe('alças da edição de vértices', () => {
  const poligono = (): Feicao => ({
    id: 'p', camadaId: 'c', propriedades: {},
    geometria: { tipo: 'Polygon', aneis: [[[-23.5, -46.6], [-23.5, -46.59], [-23.51, -46.59], [-23.51, -46.6]]] }
  });
  function editar(alcas?: OpcaoVisual<InfoAlcaEditor>) {
    const map = criarMapa();
    const e = new EditorVertices({
      map, buscarSnap: () => null, snapLigado: () => false, alternarSnap: () => undefined,
      previsualizar: () => undefined, aoGesto: () => undefined, aoEncerrar: () => undefined, hud: 'nenhum', alcas
    });
    e.iniciar(poligono());
    return { e, map };
  }
  const contar = (map: L.Map, sel: string): number => map.getContainer().querySelectorAll(sel).length;

  it('padrão: uma alça do kit por nó e um fantasma por segmento', () => {
    const { e, map } = editar();
    expect(contar(map, '.cad-vertex-handle')).toBe(4);
    expect(contar(map, '.cad-vertex-ghost')).toBe(4);
    e.parar();
  });

  it('função: o elemento do app substitui cada alça (nós e pontos médios), com os dados de cada uma', () => {
    const infos: InfoAlcaEditor[] = [];
    const { e, map } = editar((i) => { infos.push(i); return elemento(`${i.tipo}-${i.indice}`); });
    expect(contar(map, '.cad-vertex-handle [data-app^="no-"]')).toBe(4);
    expect(contar(map, '.cad-vertex-ghost [data-app^="ponto-medio-"]')).toBe(4);
    expect(infos.filter((i) => i.tipo === 'no').map((i) => i.indice)).toEqual([0, 1, 2, 3]);
    expect(infos.find((i) => i.tipo === 'no')!.tamanho).toBe(16);
    e.selecionarNo(1);
    expect(infos.some((i) => i.tipo === 'no' && i.indice === 1 && i.selecionado)).toBe(true);
    expect(infos.some((i) => i.tipo === 'bezier')).toBe(true);
    e.parar();
  });

  it('função que devolve null ou lança cai na alça padrão', () => {
    const a = editar(() => null);
    expect(contar(a.map, '.cad-vertex-handle')).toBe(4);
    expect(contar(a.map, '.cad-vertex-handle [data-app]')).toBe(0);
    a.e.parar();
    const b = editar(() => { throw new Error('x'); });
    expect(contar(b.map, '.cad-vertex-handle')).toBe(4);
    b.e.parar();
  });

  it("'nenhum': nada desenhado nem arrastável, mas a edição segue pelo estado e pelos métodos", () => {
    const { e, map } = editar('nenhum');
    expect(contar(map, '.cad-vertex-handle')).toBe(0);
    expect(contar(map, '.cad-vertex-ghost')).toBe(0);
    expect(e.estado.vertices).toHaveLength(4);
    e.selecionarNo(2);
    expect(e.estado.noSelecionado).toBe(2);
    expect(e.estado.alcasBezier.length).toBeGreaterThan(0);
    e.arrastarPara(0, [-23.49, -46.61]);
    expect(e.estado.vertices[0]).toEqual([-23.49, -46.61]);
    expect(e.estado.podeDesfazer).toBe(true);
    e.inserirVerticeApos(0);
    expect(e.estado.nos).toBe(5);
    e.parar();
  });
});

describe('rótulo do offset', () => {
  const linha: Feicao = { id: 'l', camadaId: 'c', propriedades: {}, geometria: { tipo: 'LineString', coordenadas: [[-23.5, -46.6], [-23.51, -46.59]] } };
  function offset(rotulo?: OpcaoVisual<InfoRotuloOffset>, aoEstado?: (s: EstadoOffset) => void) {
    const map = criarMapa();
    const o = new ControleOffset({ map, escolher: () => null, criar: () => null, aoDesativar: () => undefined, hud: 'nenhum', rotulo, aoEstado });
    o.ativar({ feicao: linha });
    return { o, map };
  }
  const rotulos = (map: L.Map): string[] => [...map.getContainer().querySelectorAll('.custom-leaflet-marker')].map((e) => e.textContent ?? '');

  it('padrão: rótulo "10 m · dir." do kit', () => {
    const { o, map } = offset();
    expect(rotulos(map).some((t) => /m · dir\./.test(t))).toBe(true);
    expect(o.estado.rotulo).toMatchObject({ distanciaM: 10, lado: 'direita' });
    o.desativar();
  });

  it('função: o app desenha o rótulo com texto, distância, lado e posição', () => {
    const recebidos: InfoRotuloOffset[] = [];
    const { o, map } = offset((i) => { recebidos.push(i); return elemento('meu-rotulo'); });
    expect(map.getContainer().querySelector('[data-app="meu-rotulo"]')).toBeTruthy();
    expect(recebidos[0]).toMatchObject({ distanciaM: 10, lado: 'direita' });
    expect(recebidos[0].texto).toMatch(/dir\./);
    expect(Number.isFinite(recebidos[0].coord[0])).toBe(true);
    o.desativar();
    expect(map.getContainer().querySelector('[data-app="meu-rotulo"]')).toBeNull();
  });

  it("'nenhum': sem rótulo do kit; o app lê o estado (também por aoEstado)", () => {
    const estados: EstadoOffset[] = [];
    const { o, map } = offset('nenhum', (s) => estados.push(s));
    expect(rotulos(map).some((t) => /m · /.test(t))).toBe(false);
    o.definirDistancia(25);
    expect(o.estado.rotulo!.distanciaM).toBe(25);
    expect(estados[estados.length - 1].rotulo!.distanciaM).toBe(25);
    o.desativar();
    expect(o.estado.rotulo).toBeNull();
  });
});

describe('cursores remotos', () => {
  const total = (map: L.Map): number => map.getContainer().querySelectorAll('.cad-cursor-remoto').length;

  it('padrão: seta com nome; aoMudar avisa entrada, movimento e saída', () => {
    const map = criarMapa();
    const aoMudar = vi.fn();
    const c = new CursoresRemotos(() => map, { aoMudar });
    c.atualizar({ id: 'a', nome: 'Ana' }, [-23.5, -46.6]);
    expect(total(map)).toBe(1);
    expect(map.getContainer().textContent).toContain('Ana');
    c.atualizar({ id: 'a', nome: 'Ana' }, [-23.51, -46.6]);
    c.remover('a');
    expect(aoMudar.mock.calls.map((x) => x[1])).toEqual([[-23.5, -46.6], [-23.51, -46.6], null]);
  });

  it("'nenhum': nenhum marcador do kit, mas a lista e o aoMudar permitem ao app desenhar", () => {
    const map = criarMapa();
    const aoMudar = vi.fn();
    const c = new CursoresRemotos(() => map, { visual: () => 'nenhum', aoMudar });
    expect(c.atualizar({ id: 'a', nome: 'Ana', cor: '#ff0000' }, [-23.5, -46.6])).toBe(true);
    expect(total(map)).toBe(0);
    expect(c.quantidade).toBe(1);
    expect(c.lista()).toEqual([{ usuario: { id: 'a', nome: 'Ana', cor: '#ff0000' }, coord: [-23.5, -46.6] }]);
    expect(aoMudar).toHaveBeenCalledTimes(1);
    c.limpar();
    expect(aoMudar).toHaveBeenLastCalledWith({ id: 'a', nome: 'Ana', cor: '#ff0000' }, null);
  });

  it('função: elemento do app; mudar o visual refaz os cursores já na tela', () => {
    const map = criarMapa();
    let visual: OpcaoVisual<{ id: string }> | undefined = (u) => elemento(`cursor-${u.id}`);
    const c = new CursoresRemotos(() => map, { visual: () => visual });
    c.atualizar({ id: 'a' }, [-23.5, -46.6]);
    expect(map.getContainer().querySelector('[data-app="cursor-a"]')).toBeTruthy();
    visual = undefined;
    c.redesenhar();
    expect(map.getContainer().querySelector('[data-app="cursor-a"]')).toBeNull();
    expect(total(map)).toBe(1);
    visual = 'nenhum';
    c.redesenhar();
    expect(total(map)).toBe(0);
    expect(c.quantidade).toBe(1);
  });

  it('callback do app que lança não derruba o cursor', () => {
    const map = criarMapa();
    const c = new CursoresRemotos(() => map, { aoMudar: () => { throw new Error('x'); } });
    expect(() => { c.atualizar({ id: 'a' }, [-23.5, -46.6]); c.remover('a'); }).not.toThrow();
  });
});

describe('alça de escala', () => {
  const feicao = (id: string): Feicao => ({
    id, camadaId: 'c', geometria: { tipo: 'Point', coordenada: [-23.5, -46.6] }, propriedades: {},
    estilo: { alcaEscala: { centro: [-23.5, -46.6], raioM: 3, minM: 0.5, maxM: 20 } } as never
  });

  it("'nenhum': sem alça do kit, mas o app lê `escalaveis` e escala por `escalarPara` (limitado a min/max)", () => {
    const m = criarMapa(19);
    const eventos: Array<[string, unknown]> = [];
    const a = new AlcaEscala({ obterMapa: () => m, emitir: (e, d) => eventos.push([e, d]), visual: () => 'nenhum' });
    a.atualizar([feicao('1')]);
    expect(a.quantidade).toBe(0);
    expect(a.escalaveis).toEqual([{ camadaId: 'c', id: '1', centro: [-23.5, -46.6], raioM: 3 }]);
    expect(a.escalarPara('c', '1', 8)).toBe(true);
    expect(a.escalarPara('c', '1', 999)).toBe(true);
    expect(eventos.map((e) => (e[1] as { raioM: number }).raioM)).toEqual([8, 20]);
    expect(a.escalarPara('c', '1', 3)).toBe(false); // mesmo raio
    expect(a.escalarPara('c', '1', NaN)).toBe(false);
    expect(a.escalarPara('c', 'outra', 5)).toBe(false);
  });

  it('função: o elemento do app vira a alça; mudar o visual refaz', () => {
    const m = criarMapa(19);
    let visual: OpcaoVisual<unknown> | undefined = () => elemento('minha-alca');
    const a = new AlcaEscala({ obterMapa: () => m, emitir: () => undefined, visual: () => visual });
    a.atualizar([feicao('1')]);
    expect(a.quantidade).toBe(1);
    expect(m.getContainer().querySelector('.cad-alca-escala [data-app="minha-alca"]')).toBeTruthy();
    visual = undefined;
    a.redesenhar();
    expect(m.getContainer().querySelector('[data-app="minha-alca"]')).toBeNull();
    expect(a.quantidade).toBe(1);
    visual = 'nenhum';
    a.redesenhar();
    expect(a.quantidade).toBe(0);
    expect(a.escalaveis).toHaveLength(1);
  });
});

describe('caixa de seleção', () => {
  function caixa(visual?: 'padrao' | 'nenhum') {
    const map = criarMapa();
    const estados: EstadoCaixaSelecao[] = [];
    const ctx = { selectedPontoIds: [], selectedVizinhoPontoIds: [], lastSelectedPontoId: null, caixaSelecao: visual, aoCaixaSelecao: (e: EstadoCaixaSelecao) => estados.push(e) };
    const box = new CanvasSelecaoBox(map, map.getContainer(), ctx as never);
    const div = map.getContainer().querySelector('.cad-selection-box') as HTMLElement;
    const mouse = (x: number, y: number, init: MouseEventInit = {}): MouseEvent => new MouseEvent('mousemove', { clientX: x, clientY: y, ...init });
    return { box, div, estados, mouse };
  }

  it('padrão: a caixa do kit aparece e muda de estilo conforme a direção', () => {
    const { box, div, mouse } = caixa();
    box.iniciarSelecao(mouse(100, 100));
    box.atualizarSelecao(mouse(200, 160));
    expect(div.style.display).toBe('block');
    expect(div.style.width).toBe('100px');
    box.atualizarSelecao(mouse(50, 160));
    expect(div.style.border).toContain('dashed');
    box.cancelarSelecao();
    expect(div.style.display).toBe('none');
  });

  it("'nenhum': o kit não mostra a caixa, mas o app recebe retângulo, modo e operação", () => {
    const { box, div, estados, mouse } = caixa('nenhum');
    box.iniciarSelecao(mouse(100, 100));
    box.atualizarSelecao(mouse(200, 160, { shiftKey: true }));
    expect(div.style.display).toBe('none');
    expect(estados[estados.length - 1]).toEqual({ ativa: true, x: 100, y: 100, largura: 100, altura: 60, modo: 'window', operacao: 'adicionar' });
    box.atualizarSelecao(mouse(40, 90, { ctrlKey: true }));
    expect(estados[estados.length - 1]).toMatchObject({ x: 40, y: 90, largura: 60, altura: 10, modo: 'crossing', operacao: 'subtrair' });
    box.cancelarSelecao();
    expect(estados[estados.length - 1].ativa).toBe(false);
  });

  it('callback do app que lança não quebra a seleção', () => {
    const map = criarMapa();
    const ctx = { selectedPontoIds: [], selectedVizinhoPontoIds: [], lastSelectedPontoId: null, aoCaixaSelecao: () => { throw new Error('x'); } };
    const box = new CanvasSelecaoBox(map, map.getContainer(), ctx as never);
    expect(() => { box.iniciarSelecao(new MouseEvent('mousedown', { clientX: 1, clientY: 1 })); box.cancelarSelecao(); }).not.toThrow();
  });
});

describe('<ui-canvas-cad> (GerenciadorFeicoes): definirVisuais', () => {
  function novo() {
    const el = document.createElement('div');
    Object.defineProperty(el, 'clientWidth', { value: 800 });
    Object.defineProperty(el, 'clientHeight', { value: 600 });
    document.body.appendChild(el);
    const map = L.map(el, { preferCanvas: true, center: [-23.505, -46.595], zoom: 16 });
    const lm = new CanvasLayerManager([]);
    const emitir = vi.fn();
    const g = new GerenciadorFeicoes({ obterLayerManager: () => lm, obterMapa: () => map, emitir });
    lm.attachMap(map, { config: {}, graphicScale: {}, onLayerAction: () => undefined } as never);
    return { g, map, emitir };
  }

  it('cursores: padrão não muda, evento sai sempre, `nenhum` tira o marcador do kit na hora', () => {
    const { g, map, emitir } = novo();
    g.atualizarCursorRemoto({ id: 'a', nome: 'Ana' }, [-23.5, -46.6]);
    expect(map.getContainer().querySelectorAll('.cad-cursor-remoto').length).toBe(1);
    expect(emitir).toHaveBeenCalledWith('cad-cursor-remoto', { usuario: { id: 'a', nome: 'Ana' }, coord: [-23.5, -46.6] });
    g.definirVisuais({ cursoresRemotos: 'nenhum' });
    expect(map.getContainer().querySelectorAll('.cad-cursor-remoto').length).toBe(0);
    expect(g.listarCursoresRemotos()).toHaveLength(1);
    expect(g.obterVisuais().cursoresRemotos).toBe('nenhum');
    g.definirVisuais({ cursoresRemotos: undefined });
    expect(map.getContainer().querySelectorAll('.cad-cursor-remoto').length).toBe(1);
  });

  it('alças da edição e rótulo do offset seguem a escolha do app', () => {
    const { g, map } = novo();
    g.definirVisuais({ alcasEdicao: 'nenhum', rotuloOffset: 'nenhum' });
    g.definirHuds({ edicao: 'nenhum', offset: 'nenhum' });
    g.definirFeicoes('r', [{ id: 'l', geometria: { tipo: 'LineString', coordenadas: [[-23.5, -46.6], [-23.51, -46.59]] } }]);
    expect(g.iniciarEdicao('r', 'l').ok).toBe(true);
    expect(map.getContainer().querySelectorAll('.cad-vertex-handle').length).toBe(0);
    g.pararEdicao();
    g.definirVisuais({ alcasEdicao: undefined });
    g.iniciarEdicao('r', 'l');
    expect(map.getContainer().querySelectorAll('.cad-vertex-handle').length).toBe(2);
    g.pararEdicao();
  });
});
