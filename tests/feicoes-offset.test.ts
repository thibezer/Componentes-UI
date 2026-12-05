import { describe, it, expect, afterEach } from 'vitest';
import L from 'leaflet';
import { GerenciadorFeicoes } from '../src/components/ui-canvas-cad/cad-feicoes';
import { CanvasLayerManager } from '../src/gerencigeo-canvas/layer_manager';
import { aceitaOffset, ladoEDistancia, previaOffset } from '../src/gerencigeo-canvas/feature_offset';
import { distanciaMetros } from '../src/gerencigeo-canvas/feature_metricas';
import type { GeometriaFeicao, LatLonPar } from '../src/gerencigeo-canvas/feature_types';

afterEach(() => { document.body.innerHTML = ''; });

const L0: LatLonPar = [-23.5, -46.6];
const leste = (m: number): LatLonPar => [L0[0], L0[1] + m / 102200];
const norte = (p: LatLonPar, m: number): LatLonPar => [p[0] + m / 111320, p[1]];
const linha: GeometriaFeicao = { tipo: 'LineString', coordenadas: [L0, leste(500)] };

describe('offset interativo: partes puras', () => {
  it('aceitaOffset: linha simples e polígono de um anel; o resto não', () => {
    expect(aceitaOffset(linha)).toBe(true);
    expect(aceitaOffset({ tipo: 'Polygon', aneis: [[L0, leste(10), norte(L0, 10)]] })).toBe(true);
    expect(aceitaOffset({ tipo: 'Polygon', aneis: [[L0, leste(10), norte(L0, 10)], [L0, leste(5), norte(L0, 5)]] })).toBe(false);
    expect(aceitaOffset({ tipo: 'Point', coordenada: L0 })).toBe(false);
    expect(aceitaOffset({ tipo: 'LineString', coordenadas: [L0] })).toBe(false);
  });

  it('linha: o lado vem do cursor (norte = esquerda, sul = direita) e a distância é a perpendicular', () => {
    const acima = ladoEDistancia(linha, norte(leste(200), 12))!;
    const abaixo = ladoEDistancia(linha, norte(leste(200), -7))!;
    expect(acima.lado).toBe('esquerda');
    expect(acima.distancia).toBeCloseTo(12, 0);
    expect(abaixo.lado).toBe('direita');
    expect(abaixo.distancia).toBeCloseTo(7, 0);
    expect(ladoEDistancia(linha, leste(200))).toBeNull(); // sobre o objeto: sem lado
  });

  it('polígono: dentro = esquerda, fora = direita, em qualquer sentido do anel', () => {
    const d = 100 / 111320;
    const anti: LatLonPar[] = [[-23.5, -46.6], [-23.5, -46.6 + d], [-23.5 + d, -46.6 + d], [-23.5 + d, -46.6]];
    for (const anel of [anti, [...anti].reverse()]) {
      const g: GeometriaFeicao = { tipo: 'Polygon', aneis: [anel] };
      expect(ladoEDistancia(g, [-23.5 + d / 2, -46.6 + d / 2])!.lado).toBe('esquerda');
      expect(ladoEDistancia(g, [-23.5 + d / 2, -46.6 + 2 * d])!.lado).toBe('direita');
    }
  });

  it('entradas hostis: cursor NaN, objeto que não aceita offset', () => {
    expect(ladoEDistancia(linha, [NaN, 0])).toBeNull();
    expect(ladoEDistancia({ tipo: 'Point', coordenada: L0 }, L0)).toBeNull();
    expect(previaOffset(linha, [Infinity, 0], 10)).toBeNull();
  });

  it('previaOffset: distância fixa usa a digitada; "através" passa pelo cursor; recuo que consome o polígono não tem prévia', () => {
    const cursor = norte(leste(200), 30);
    const fixa = previaOffset(linha, cursor, 10)!;
    expect(fixa.distancia).toBe(10);
    expect(fixa.lado).toBe('esquerda');
    const atraves = previaOffset(linha, cursor, null)!;
    expect(atraves.distancia).toBeCloseTo(30, 0);
    if (atraves.geometria.tipo !== 'LineString') throw new Error('tipo');
    expect(distanciaMetros(atraves.geometria.coordenadas[0], L0)).toBeCloseTo(30, 0);

    const d = 100 / 111320;
    const g: GeometriaFeicao = { tipo: 'Polygon', aneis: [[[-23.5, -46.6], [-23.5, -46.6 + d], [-23.5 + d, -46.6 + d], [-23.5 + d, -46.6]]] };
    expect(previaOffset(g, [-23.5 + d / 2, -46.6 + d / 2], 80)).toBeNull();
    expect(previaOffset(linha, cursor, 0)).toBeNull();
    expect(previaOffset(linha, cursor, NaN)).toBeNull();
  });
});

function novo() {
  const el = document.createElement('div');
  Object.defineProperty(el, 'clientWidth', { value: 800 });
  Object.defineProperty(el, 'clientHeight', { value: 600 });
  document.body.appendChild(el);
  const map = L.map(el, { preferCanvas: true, center: [-23.5, -46.597], zoom: 16 });
  const lm = new CanvasLayerManager([]);
  const eventos: Array<[string, unknown]> = [];
  const ferramentas: Array<string | null> = [];
  const g = new GerenciadorFeicoes({
    obterLayerManager: () => lm, obterMapa: () => map,
    emitir: (e, d) => eventos.push([e, d]),
    aoFerramenta: (f) => ferramentas.push(f)
  });
  lm.attachMap(map, { config: {}, graphicScale: {}, onLayerAction: () => undefined } as never);
  const ev = (nome: string) => eventos.filter(([e]) => e === nome).map(([, d]) => d);
  const tecla = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  return { g, lm, map, el, ev, ferramentas, tecla, hud: () => el.querySelector('#cm-offset-hud') };
}

const eixo = { id: 'eixo', geometria: { tipo: 'LineString', coordenadas: [[-23.5, -46.6], [-23.5, -46.595]] } };

describe('offset interativo: ferramenta no componente', () => {
  it('liga sem camada de desenho, mostra o HUD, alterna e desliga; trocar de ferramenta remove o HUD', () => {
    const { g, ferramentas, hud } = novo();
    expect(g.ativarFerramenta('offset')).toEqual({ ok: true });
    expect(g.ferramentaAtiva).toBe('offset');
    expect(hud()).not.toBeNull();
    g.alternarFerramenta('offset');
    expect(g.ferramentaAtiva).toBeNull();
    expect(hud()).toBeNull();

    g.ativarFerramenta('offset');
    g.ativarFerramenta('medir-distancia');
    expect(g.ferramentaAtiva).toBe('medir-distancia');
    expect(hud()).toBeNull();
    g.ativarFerramenta('offset');
    expect(g.ferramentaAtiva).toBe('offset');
    expect(ferramentas.filter(Boolean)).toEqual(['offset', 'offset', 'medir-distancia', 'offset']);
  });

  it('fluxo CAD: escolhe o objeto, clica do lado, cria o offset e volta a pedir outro objeto', () => {
    const { g, ev } = novo();
    g.definirFeicoes('c', [eixo]);
    g.ativarFerramenta('offset');
    const c = g.desenhoOffset!;
    c.definirDistancia(25);

    c.clicarEm([-23.5, -46.5975]); // sobre a linha: escolhe
    expect(c.objeto?.id).toBe('eixo');

    c.moverPara(norte([-23.5, -46.5975], 40));
    c.clicarEm(norte([-23.5, -46.5975], 40)); // do lado norte (esquerda): cria a 25 m
    const lista = g.obterFeicoes('c');
    expect(lista).toHaveLength(2);
    const nova = lista.find((f) => f.id !== 'eixo')!;
    if (nova.geometria.tipo !== 'LineString') throw new Error('tipo');
    expect(nova.geometria.coordenadas[0][0]).toBeGreaterThan(-23.5);
    expect(distanciaMetros([-23.5, -46.6], nova.geometria.coordenadas[0])).toBeCloseTo(25, 0);
    expect(ev('cad-feicao-criada')).toHaveLength(1);
    expect(c.objeto).toBeNull(); // pronto para o próximo objeto
    expect(g.ferramentaAtiva).toBe('offset'); // e a ferramenta continua ligada
  });

  it('modo "através": o offset passa pelo ponto do clique', () => {
    const { g } = novo();
    g.definirFeicoes('c', [eixo]);
    g.ativarFerramenta('offset');
    const c = g.desenhoOffset!;
    c.definirModo('atraves');
    c.clicarEm([-23.5, -46.5975]);
    const alvo = norte([-23.5, -46.5975], -33); // 33 m ao sul
    c.clicarEm(alvo);
    const nova = g.obterFeicoes('c').find((f) => f.id !== 'eixo')!;
    if (nova.geometria.tipo !== 'LineString') throw new Error('tipo');
    expect(distanciaMetros([-23.5, -46.6], nova.geometria.coordenadas[0])).toBeCloseTo(33, 0);
    expect(nova.geometria.coordenadas[0][0]).toBeLessThan(-23.5);
  });

  it('apagar origem remove a original só depois de criar a nova', () => {
    const { g } = novo();
    g.definirFeicoes('c', [eixo]);
    g.ativarFerramenta('offset');
    const c = g.desenhoOffset!;
    c.definirApagarOrigem(true);
    c.clicarEm([-23.5, -46.5975]);
    c.clicarEm(norte([-23.5, -46.5975], 30));
    const ids = g.obterFeicoes('c').map((f) => f.id);
    expect(ids).toHaveLength(1);
    expect(ids).not.toContain('eixo');
  });

  it('feição bloqueada ou que não aceita offset não é escolhida; clique no vazio avisa', () => {
    const { g, hud } = novo();
    g.definirFeicoes('c', [{ ...eixo, bloqueada: true }, { id: 'p', geometria: { tipo: 'Point', coordenada: [-23.4995, -46.5985] } }]);
    g.ativarFerramenta('offset');
    const c = g.desenhoOffset!;
    c.clicarEm([-23.5, -46.5975]);
    expect(c.objeto).toBeNull();
    c.clicarEm([-23.4995, -46.5985]);
    expect(c.objeto).toBeNull();
    expect(hud()!.textContent).toContain('linha ou polígono');
    expect(g.obterFeicoes('c')).toHaveLength(2);
  });

  it('clique sobre o objeto (sem lado) não cria nada e mantém o objeto escolhido', () => {
    const { g } = novo();
    g.definirFeicoes('c', [eixo]);
    g.ativarFerramenta('offset');
    const c = g.desenhoOffset!;
    c.clicarEm([-23.5, -46.5975]);
    c.clicarEm([-23.5, -46.5975]);
    expect(g.obterFeicoes('c')).toHaveLength(1);
    expect(c.objeto?.id).toBe('eixo');
  });

  it('Esc solta o objeto; Esc de novo sai; Enter sai; botão direito volta como Esc', () => {
    const { g, tecla } = novo();
    g.definirFeicoes('c', [eixo]);
    g.ativarFerramenta('offset');
    const c = g.desenhoOffset!;
    c.clicarEm([-23.5, -46.5975]);
    tecla('Escape');
    expect(c.objeto).toBeNull();
    expect(g.ferramentaAtiva).toBe('offset');
    tecla('Escape');
    expect(g.ferramentaAtiva).toBeNull();

    g.ativarFerramenta('offset');
    c.clicarEm([-23.5, -46.5975]);
    g.desenhoOffset!.botaoDireito();
    expect(g.desenhoOffset!.objeto).toBeNull();
    expect(g.ferramentaAtiva).toBe('offset');
    tecla('Enter');
    expect(g.ferramentaAtiva).toBeNull();
  });

  it('destruir encerra a ferramenta, remove o HUD e o ouvinte de teclado', () => {
    const { g, hud, tecla } = novo();
    g.ativarFerramenta('offset');
    g.destruir();
    expect(hud()).toBeNull();
    tecla('Escape'); // não deve estourar nem reagir
    expect(g.ferramentaAtiva).toBeNull();
  });

  it('distância inválida digitada é ignorada; polígono com recuo maior que a feição recusa e avisa', () => {
    const { g, hud } = novo();
    const d = 100 / 111320;
    g.definirFeicoes('c', [{ id: 'q', geometria: { tipo: 'Polygon', aneis: [[[-23.5, -46.6], [-23.5, -46.6 + d], [-23.5 + d, -46.6 + d], [-23.5 + d, -46.6]]] } }]);
    g.ativarFerramenta('offset');
    const c = g.desenhoOffset!;
    c.definirDistancia(-5);
    c.definirDistancia(NaN);
    expect(c.distanciaAtual).toBe(10);
    c.definirDistancia(80);
    c.clicarEm([-23.5, -46.6 + d / 2]); // na borda: escolhe
    expect(c.objeto?.id).toBe('q');
    c.clicarEm([-23.5 + d / 2, -46.6 + d / 2]); // dentro: recuo de 80 m consome
    expect(g.obterFeicoes('c')).toHaveLength(1);
    expect(hud()!.textContent).toContain('Distância maior que o objeto');
  });
});
