import { describe, it, expect, afterEach, vi } from 'vitest';
import L from 'leaflet';
import { EditorVertices, type EstadoEditorVertices } from '../src/gerencigeo-canvas/feature_editor_vertices';
import { ControleDesenho, type EstadoDesenho } from '../src/gerencigeo-canvas/feature_desenho_controle';
import { ControleOffset, type EstadoOffset } from '../src/gerencigeo-canvas/feature_offset_controle';
import type { OpcaoHud } from '../src/gerencigeo-canvas/feature_hud';
import type { Feicao } from '../src/gerencigeo-canvas/feature_types';
import { GerenciadorFeicoes } from '../src/components/ui-canvas-cad/cad-feicoes';
import { CanvasLayerManager } from '../src/gerencigeo-canvas/layer_manager';

afterEach(() => { document.body.innerHTML = ''; });

function criarMapa(): L.Map {
  const el = document.createElement('div');
  Object.defineProperty(el, 'clientWidth', { value: 800 });
  Object.defineProperty(el, 'clientHeight', { value: 600 });
  document.body.appendChild(el);
  return L.map(el, { center: [-23.505, -46.595], zoom: 16 });
}

const poligono = (): Feicao => ({
  id: 'p', camadaId: 'c', propriedades: {},
  geometria: { tipo: 'Polygon', aneis: [[[-23.5, -46.6], [-23.5, -46.59], [-23.51, -46.59], [-23.51, -46.6]]] }
});

function editor(hud?: OpcaoHud<EditorVertices>, extra: Partial<ConstructorParameters<typeof EditorVertices>[0]> = {}) {
  const map = criarMapa();
  const encerrou = vi.fn();
  const e = new EditorVertices({
    map, buscarSnap: () => null, snapLigado: () => true, alternarSnap: () => undefined,
    previsualizar: () => undefined, aoGesto: () => undefined, aoEncerrar: encerrou, hud, ...extra
  });
  return { e, map, encerrou };
}

const hudEdicao = (): HTMLElement | null => document.getElementById('cm-vertex-edit-hud');

describe('EditorVertices: HUD opcional e substituível', () => {
  it('sem opção, monta a barra padrão (comportamento antigo)', () => {
    const { e } = editor();
    e.iniciar(poligono());
    expect(hudEdicao()).toBeTruthy();
    expect(hudEdicao()!.querySelector('[data-acao="concluir"]')).toBeTruthy();
    e.parar();
    expect(hudEdicao()).toBeNull();
  });

  it("'padrao' explícito equivale a omitir", () => {
    const { e } = editor('padrao');
    e.iniciar(poligono());
    expect(hudEdicao()).toBeTruthy();
    e.parar();
  });

  it("'nenhum' não cria barra nem painel, mas a edição funciona pelos métodos públicos", () => {
    const { e, encerrou } = editor('nenhum');
    e.iniciar(poligono());
    expect(hudEdicao()).toBeNull();
    expect(e.ativo).toBe(true);
    e.arrastarPara(0, [-23.49, -46.61]);
    expect(e.podeDesfazer).toBe(true);
    expect(e.desfazer()).toBe(true);
    expect(e.podeDesfazer).toBe(false);
    e.parar();
    expect(encerrou).toHaveBeenCalledTimes(1);
  });

  it('função: recebe o editor, o elemento devolvido entra no mapa e sai ao encerrar', () => {
    const recebido: EditorVertices[] = [];
    const proprio = document.createElement('div');
    proprio.id = 'minha-barra';
    const { e, map } = editor((ed) => { recebido.push(ed); return proprio; });
    e.iniciar(poligono());
    expect(recebido).toEqual([e]);
    expect(map.getContainer().contains(proprio)).toBe(true);
    expect(hudEdicao()).toBeNull();
    e.parar();
    expect(proprio.isConnected).toBe(false);
  });

  it('função que devolve elemento já posto em outro lugar: o kit não o move nem o remove', () => {
    const fora = document.createElement('div');
    const proprio = document.createElement('div');
    fora.appendChild(proprio);
    document.body.appendChild(fora);
    const { e } = editor(() => proprio);
    e.iniciar(poligono());
    expect(proprio.parentNode).toBe(fora);
    e.parar();
    expect(proprio.parentNode).toBe(fora);
  });

  it('função que devolve nada = sem barra', () => {
    const { e } = editor(() => undefined);
    e.iniciar(poligono());
    expect(hudEdicao()).toBeNull();
    e.parar();
  });

  it('função que lança: cai na barra padrão e a edição não quebra (entrada hostil)', () => {
    const { e } = editor(() => { throw new Error('boom'); });
    expect(() => e.iniciar(poligono())).not.toThrow();
    expect(hudEdicao()).toBeTruthy();
    e.parar();
  });

  it('a UI própria dispara as mesmas ações (desfazer/refazer/cancelar/concluir)', () => {
    const botoes: Record<string, HTMLButtonElement> = {};
    const { e, encerrou } = editor((ed) => {
      const barra = document.createElement('div');
      const b = (nome: string, acao: () => unknown): void => {
        const btn = document.createElement('button');
        btn.addEventListener('click', () => { acao(); });
        botoes[nome] = btn;
        barra.appendChild(btn);
      };
      b('desfazer', () => ed.desfazer());
      b('refazer', () => ed.refazer());
      b('concluir', () => ed.parar());
      return barra;
    });
    e.iniciar(poligono());
    const antes = e.vertices();
    e.arrastarPara(1, [-23.4, -46.5]);
    expect(e.vertices()).not.toEqual(antes);
    botoes.desfazer.click();
    expect(e.vertices()).toEqual(antes);
    botoes.refazer.click();
    expect(e.vertices()).not.toEqual(antes);
    botoes.concluir.click();
    expect(e.ativo).toBe(false);
    expect(encerrou).toHaveBeenCalledTimes(1);
  });

  it('o estado fica acessível por getter e por aoEstado, com ou sem barra', () => {
    const estados: EstadoEditorVertices[] = [];
    const { e } = editor('nenhum', { aoEstado: (s) => estados.push(s) });
    expect(e.estado.ativo).toBe(false);
    e.iniciar(poligono());
    const s = e.estado;
    expect(s).toMatchObject({
      ativo: true, tipoGeometria: 'Polygon', feicaoId: 'p', nos: 4, snapLigado: true,
      noSelecionado: null, detalheNo: null, podeDesfazer: false, podeRefazer: false
    });
    expect(s.areaM2).toBeGreaterThan(0);
    expect(s.extensaoM).toBeGreaterThan(0);
    expect(s.medida).toMatch(/^Área .* · perím\./);
    expect(estados.length).toBeGreaterThan(0);
    expect(estados[estados.length - 1].nos).toBe(4);

    e.arrastarPara(0, [-23.49, -46.61]);
    expect(e.estado.podeDesfazer).toBe(true);
    expect(estados[estados.length - 1].podeDesfazer).toBe(true);

    e.parar();
    expect(estados[estados.length - 1].ativo).toBe(false);
    expect(e.estado.ativo).toBe(false);
  });

  it('nó selecionado aparece no estado com tipo, ponto e alças', () => {
    const { e } = editor('nenhum');
    e.iniciar(poligono());
    (e as unknown as { selecionado: number }).selecionado = 2;
    const d = e.detalheDoNoSelecionado;
    expect(d).toMatchObject({ indice: 2, tipo: 'canto', alcaEntrada: null, alcaSaida: null, temTrechoSeguinte: true });
    expect(d!.ponto).toEqual([-23.51, -46.59]);
    e.parar();
  });

  it('aoAviso recebe as recusas mesmo sem barra; callback que lança não derruba a edição', () => {
    const avisos: string[] = [];
    const { e } = editor('nenhum', { aoAviso: (t) => { avisos.push(t); throw new Error('x'); } });
    e.iniciar(poligono());
    expect(() => e.desfazer()).not.toThrow(); // nada a desfazer
    expect(avisos.length).toBeGreaterThan(0);
    expect(e.ativo).toBe(true);
    e.parar();
  });

  it('aoEstado que lança não derruba a edição', () => {
    const { e } = editor('nenhum', { aoEstado: () => { throw new Error('x'); } });
    expect(() => { e.iniciar(poligono()); e.arrastarPara(0, [-23.49, -46.61]); e.parar(); }).not.toThrow();
  });

  it('reiniciar a edição não deixa barra órfã', () => {
    const { e } = editor();
    e.iniciar(poligono());
    e.iniciar(poligono());
    expect(document.querySelectorAll('#cm-vertex-edit-hud').length).toBe(1);
    e.parar();
    expect(document.querySelectorAll('#cm-vertex-edit-hud').length).toBe(0);
  });
});

describe('ControleDesenho: HUD opcional e estado', () => {
  function desenho(hud?: OpcaoHud<ControleDesenho>, aoEstado?: (s: EstadoDesenho) => void) {
    return new ControleDesenho({
      map: criarMapa(), buscarSnap: () => null, snapAtivo: () => false, aoGeometria: () => undefined,
      aoMedir: () => undefined, aoAmostrar: () => undefined, aoDesativar: () => undefined, hud, aoEstado
    });
  }

  it('padrão: barra #cm-draw-hud com Concluir e Sair', () => {
    const d = desenho();
    d.ativar('linha');
    const hud = document.getElementById('cm-draw-hud')!;
    expect(hud).toBeTruthy();
    expect(hud.textContent).toContain('Concluir');
    d.desativar();
    expect(document.getElementById('cm-draw-hud')).toBeNull();
  });

  it("'nenhum': sem barra, o estado sai por aoEstado e a ferramenta funciona", () => {
    const estados: EstadoDesenho[] = [];
    const d = desenho('nenhum', (s) => estados.push(s));
    d.ativar('linha');
    expect(document.getElementById('cm-draw-hud')).toBeNull();
    d.clicarEm([-23.5, -46.6]);
    d.clicarEm([-23.51, -46.59]);
    expect(d.nos).toBe(2);
    const s = d.estado;
    expect(s).toMatchObject({ ativo: true, ferramenta: 'linha', nome: 'Linha', nos: 2, sequencial: true });
    expect(estados[estados.length - 1].nos).toBe(2);
    d.desativar();
    expect(estados[estados.length - 1].ativo).toBe(false);
    expect(d.estado.ativo).toBe(false);
  });

  it('função: UI própria entra no mapa e sai ao desativar; função que lança cai na padrão', () => {
    const proprio = document.createElement('div');
    const d = desenho(() => proprio);
    d.ativar('linha');
    expect(proprio.isConnected).toBe(true);
    d.desativar();
    expect(proprio.isConnected).toBe(false);

    const d2 = desenho(() => { throw new Error('x'); });
    expect(() => d2.ativar('linha')).not.toThrow();
    expect(document.getElementById('cm-draw-hud')).toBeTruthy();
    d2.desativar();
  });
});

describe('ControleOffset: HUD opcional e estado', () => {
  function offset(hud?: OpcaoHud<ControleOffset>, aoEstado?: (s: EstadoOffset) => void) {
    return new ControleOffset({ map: criarMapa(), escolher: () => null, criar: () => null, aoDesativar: () => undefined, hud, aoEstado });
  }

  it('padrão: barra #cm-offset-hud', () => {
    const o = offset();
    o.ativar();
    expect(document.getElementById('cm-offset-hud')).toBeTruthy();
    o.desativar();
    expect(document.getElementById('cm-offset-hud')).toBeNull();
  });

  it("'nenhum': sem barra; modo, distância e opções pelos métodos e pelo estado", () => {
    const estados: EstadoOffset[] = [];
    const o = offset('nenhum', (s) => estados.push(s));
    o.ativar();
    expect(document.getElementById('cm-offset-hud')).toBeNull();
    o.definirModo('atraves');
    o.definirApagarOrigem(true);
    o.definirMultiplo(true);
    expect(o.estado).toMatchObject({ ativo: true, modo: 'atraves', apagarOrigem: true, multiplo: true, temObjeto: false });
    expect(estados[estados.length - 1]).toMatchObject({ modo: 'atraves', multiplo: true });
    o.desativar();
    expect(estados[estados.length - 1].ativo).toBe(false);
  });

  it('função: UI própria acoplada e removida', () => {
    const proprio = document.createElement('div');
    const o = offset((ctl) => { expect(ctl).toBeInstanceOf(ControleOffset); return proprio; });
    o.ativar();
    expect(proprio.isConnected).toBe(true);
    o.desativar();
    expect(proprio.isConnected).toBe(false);
  });
});

describe('ui-canvas-cad (GerenciadorFeicoes): definirHuds e eventos de estado', () => {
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
    return { g, emitir };
  }
  const linha = { id: 'l', geometria: { tipo: 'LineString', coordenadas: [[-23.5, -46.6], [-23.51, -46.59]] } };

  it('padrão não muda: as três barras continuam existindo', () => {
    const { g } = novo();
    g.definirCamadaDesenho('r');
    g.ativarFerramenta('linha');
    expect(document.getElementById('cm-draw-hud')).toBeTruthy();
    g.ativarFerramenta('offset');
    expect(document.getElementById('cm-offset-hud')).toBeTruthy();
    g.desativarFerramenta();
    g.definirFeicoes('r', [linha]);
    g.iniciarEdicao('r', 'l');
    expect(document.getElementById('cm-vertex-edit-hud')).toBeTruthy();
  });

  it('definirHuds desliga cada barra e os eventos de estado seguem saindo', () => {
    const { g, emitir } = novo();
    g.definirHuds({ edicao: 'nenhum', desenho: 'nenhum', offset: 'nenhum' });
    g.definirCamadaDesenho('r');
    g.ativarFerramenta('linha');
    expect(document.getElementById('cm-draw-hud')).toBeNull();
    g.ativarFerramenta('offset');
    expect(document.getElementById('cm-offset-hud')).toBeNull();
    g.desativarFerramenta();
    g.definirFeicoes('r', [linha]);
    expect(g.iniciarEdicao('r', 'l').ok).toBe(true);
    expect(document.getElementById('cm-vertex-edit-hud')).toBeNull();
    const nomes = emitir.mock.calls.map((c) => c[0]);
    expect(nomes).toContain('cad-edicao-estado');
    expect(nomes).toContain('cad-desenho-estado');
    expect(nomes).toContain('cad-offset-estado');
  });

  it('definirHuds vale também para o controle de desenho já criado, e voltar a undefined restaura o padrão', () => {
    const { g } = novo();
    g.definirCamadaDesenho('r');
    g.ativarFerramenta('linha');
    g.desativarFerramenta();
    g.definirHuds({ desenho: 'nenhum' });
    g.ativarFerramenta('linha');
    expect(document.getElementById('cm-draw-hud')).toBeNull();
    g.desativarFerramenta();
    g.definirHuds({ desenho: undefined });
    g.ativarFerramenta('linha');
    expect(document.getElementById('cm-draw-hud')).toBeTruthy();
    g.desativarFerramenta();
  });

  it('UI própria da edição recebe o editor', () => {
    const { g } = novo();
    const proprio = document.createElement('div');
    proprio.id = 'barra-do-app';
    g.definirHuds({ edicao: (ed) => { expect(ed.ativo).toBe(true); return proprio; } });
    g.definirFeicoes('r', [linha]);
    g.iniciarEdicao('r', 'l');
    expect(proprio.isConnected).toBe(true);
    expect(document.getElementById('cm-vertex-edit-hud')).toBeNull();
    g.pararEdicao();
    expect(proprio.isConnected).toBe(false);
  });
});
