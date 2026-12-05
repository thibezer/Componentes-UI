import { describe, it, expect, afterEach } from 'vitest';
import L from 'leaflet';
import '../src/components/ui-canvas-cad';
import type { UICanvasCAD } from '../src/components/ui-canvas-cad';
import { SessaoDesenho } from '../src/gerencigeo-canvas/feature_desenho';
import { ESPACO_PLANO } from '../src/gerencigeo-canvas/espaco/espaco_plano';
import { ESPACO_GEOGRAFICO } from '../src/gerencigeo-canvas/espaco/espaco_geografico';
import { sanearValores, idsCamposDaFerramenta } from '../src/gerencigeo-canvas/feature_entrada_valores';
import type { LatLonPar } from '../src/gerencigeo-canvas/feature_types';

afterEach(() => { document.body.innerHTML = ''; });

const O: LatLonPar = [-23.5, -46.6];
const distM = (a: LatLonPar, b: LatLonPar) => ESPACO_GEOGRAFICO.distancia(a, b);

describe('sessão: valores digitados (puro)', () => {
  it('antes do primeiro ponto os campos são x/y; medidas só depois dele', () => {
    const s = new SessaoDesenho('retangulo');
    expect(s.camposEntrada().map((c) => c.id)).toEqual(['x', 'y']);
    expect(s.definirValores({ largura: 10 }).every((c) => !c.fixo)).toBe(true);
    expect(s.temValores).toBe(false);
  });

  it('ferramentas sem entrada numérica não têm campos', () => {
    for (const f of ['conta-gotas', 'offset', 'inexistente']) {
      expect(idsCamposDaFerramenta(f, false)).toEqual([]);
      expect(idsCamposDaFerramenta(f, true)).toEqual([]);
    }
  });

  it('1º ponto digitado (geográfico: x = longitude, y = latitude)', () => {
    const s = new SessaoDesenho('linha');
    s.definirValores({ x: -46.6, y: -23.5 });
    expect(s.confirmarValores()).toEqual({});
    expect(s.pontos).toEqual([[-23.5, -46.6]]);
    expect(s.temValores).toBe(false);
    expect(s.camposEntrada().map((c) => c.id)).toEqual(['comprimento', 'angulo']);
  });

  it('ponto digitado: só x, o y vem do mouse; ferramenta ponto conclui direto', () => {
    const s = new SessaoDesenho('ponto');
    s.mover([-23.5, -46.0]);
    s.definirValores({ x: -46.6 });
    expect(s.confirmarValores().concluida).toEqual({ tipo: 'Point', coordenada: [-23.5, -46.6] });
  });

  it('plano: x/y direto; geográfico recusa coordenadas fora do globo', () => {
    const p = new SessaoDesenho('circulo', false, { espaco: ESPACO_PLANO });
    p.definirValores({ x: 12, y: 7 });
    p.confirmarValores();
    expect(p.pontos).toEqual([[12, 7]]);
    const g = new SessaoDesenho('linha');
    g.definirValores({ x: 500, y: 95 });
    expect(g.temValores).toBe(false);
  });

  it('texto digitado entra na posição digitada e a prévia segue o ponto', () => {
    const s = new SessaoDesenho('texto');
    s.definirValores({ x: -46.5, y: -23.4 });
    expect(s.confirmarValores().concluida).toMatchObject({ tipo: 'Text', coordenada: [-23.4, -46.5] });
  });

  it('círculo: o raio digitado vira o raio da feição e a prévia', () => {
    const s = new SessaoDesenho('circulo');
    s.clicar(O);
    s.mover([O[0] + 0.0001, O[1] + 0.0001]);
    const campos = s.definirValores({ raio: 25 });
    expect(campos.map((c) => c.id)).toEqual(['raio']);
    expect(campos[0]).toMatchObject({ valor: 25, fixo: true });
    expect(s.previa()).toMatchObject({ tipo: 'Circle', raioMetros: expect.closeTo(25, 1) });
    const r = s.confirmarValores();
    expect(r.concluida).toMatchObject({ tipo: 'Circle', centro: O });
    expect((r.concluida as { raioMetros: number }).raioMetros).toBeCloseTo(25, 1);
  });

  it('retângulo: largura e altura em metros; o campo não digitado segue o cursor', () => {
    const s = new SessaoDesenho('retangulo');
    s.clicar(O);
    s.mover([O[0] + 0.001, O[1] + 0.001]); // nordeste
    s.definirValores({ largura: 40 });
    const r = s.confirmarValores().concluida;
    expect(r?.tipo).toBe('Polygon');
    const anel = (r as { aneis: LatLonPar[][] }).aneis[0];
    const oposto = anel[2];
    expect(distM([O[0], O[1]], [O[0], oposto[1]])).toBeCloseTo(40, 0); // largura
    expect(oposto[0]).toBeGreaterThan(O[0]); // altura veio do cursor (norte)
  });

  it('largura/altura negativas vão para a esquerda/baixo', () => {
    const s = new SessaoDesenho('retangulo');
    s.clicar(O);
    s.definirValores({ largura: -10, altura: -20 });
    const oposto = (s.confirmarValores().concluida as { aneis: LatLonPar[][] }).aneis[0][2];
    expect(oposto[1]).toBeLessThan(O[1]);
    expect(oposto[0]).toBeLessThan(O[0]);
  });

  it('linha: comprimento e ângulo; ângulo 90° é norte e o clique seguinte zera os valores', () => {
    const s = new SessaoDesenho('linha');
    s.clicar(O);
    s.definirValores({ comprimento: 100, angulo: 90 });
    expect(s.confirmarValores()).toEqual({});
    expect(s.pontos).toHaveLength(2);
    expect(distM(O, s.pontos[1])).toBeCloseTo(100, 0);
    expect(s.pontos[1][0]).toBeGreaterThan(O[0]);
    expect(s.pontos[1][1]).toBeCloseTo(O[1], 6);
    expect(s.temValores).toBe(false);
    // 3º ponto parte do 2º
    s.definirValores({ comprimento: 50, angulo: 0 });
    s.confirmarValores();
    expect(distM(s.pontos[1], s.pontos[2])).toBeCloseTo(50, 0);
  });

  it('clique do mouse com valores digitados usa os valores (o resto vem do mouse)', () => {
    const s = new SessaoDesenho('linha');
    s.clicar(O);
    s.mover([O[0] + 0.001, O[1]]); // norte
    s.definirValores({ comprimento: 30 });
    s.clicar([O[0] + 0.001, O[1]]);
    expect(distM(O, s.pontos[1])).toBeCloseTo(30, 0);
    expect(s.pontos[1][0]).toBeGreaterThan(O[0]);
  });

  it('plano: ângulo anti-horário na tela (y para baixo) e altura positiva sobe', () => {
    const s = new SessaoDesenho('linha', false, { espaco: ESPACO_PLANO });
    s.clicar([10, 10]);
    s.definirValores({ comprimento: 5, angulo: 90 });
    s.confirmarValores();
    expect(s.pontos[1][0]).toBeCloseTo(10, 6);
    expect(s.pontos[1][1]).toBeCloseTo(5, 6); // subiu: y menor
    const r = new SessaoDesenho('retangulo', false, { espaco: ESPACO_PLANO });
    r.clicar([0, 0]);
    r.definirValores({ largura: 20, altura: 10 });
    const g = r.confirmarValores().concluida as { aneis: LatLonPar[][] };
    expect(g.aneis[0][2][0]).toBeCloseTo(20, 6);
    expect(g.aneis[0][2][1]).toBeCloseTo(-10, 6);
  });

  it('valor medido: sem digitar, o campo mostra o do cursor', () => {
    const s = new SessaoDesenho('linha', false, { espaco: ESPACO_PLANO });
    s.clicar([0, 0]);
    s.mover([3, -4]); // 3 à direita, 4 para cima
    const c = Object.fromEntries(s.camposEntrada().map((x) => [x.id, x]));
    expect(c.comprimento.valor).toBeCloseTo(5, 6);
    expect(c.angulo.valor).toBeCloseTo(53.13, 1);
    expect(c.comprimento.fixo).toBe(false);
  });

  it('null solta o campo; desfazer e novo ponto limpam; raio mínimo recusado mantém os valores', () => {
    const s = new SessaoDesenho('circulo');
    s.clicar(O);
    s.definirValores({ raio: 0.5 });
    const r = s.confirmarValores();
    expect(r.aviso).toMatch(/Raio mínimo/);
    expect(s.temValores).toBe(true);
    s.definirValores({ raio: null });
    expect(s.temValores).toBe(false);
    s.definirValores({ raio: 10 });
    s.desfazer();
    expect(s.temValores).toBe(false);
  });

  it('entradas hostis são ignoradas', () => {
    const s = new SessaoDesenho('linha');
    s.clicar(O);
    for (const ruim of [null, undefined, 5, 'x', [], { comprimento: NaN }, { comprimento: Infinity }, { comprimento: -3 }, { comprimento: '10' }, { __proto__: { comprimento: 9 } }, { inexistente: 1 }]) {
      s.definirValores(ruim);
      expect(s.temValores).toBe(false);
    }
    s.definirValores({ angulo: 725 });
    expect(s.camposEntrada().find((c) => c.id === 'angulo')?.valor).toBe(5);
    expect(sanearValores(['raio'], { raio: -1 })).toEqual({});
  });

  it('elipse e polígono regular usam raios', () => {
    const e = new SessaoDesenho('elipse');
    e.clicar(O);
    e.definirValores({ raioX: 30, raioY: 10 });
    const anel = (e.confirmarValores().concluida as { aneis: LatLonPar[][] }).aneis[0];
    const lons = anel.map((p) => p[1]);
    expect(distM([O[0], Math.min(...lons)], [O[0], Math.max(...lons)])).toBeCloseTo(60, 0);
    const p = new SessaoDesenho('poligono-regular', false, { ladosPoligono: 4 });
    p.clicar(O);
    p.definirValores({ raio: 50, angulo: 0 });
    const q = (p.confirmarValores().concluida as { aneis: LatLonPar[][] }).aneis[0];
    expect(distM(O, q[0])).toBeCloseTo(50, 0);
  });
});

const ultimoEv = (t: { ev: (n: string) => any[] }, n: string) => { const l = t.ev(n); return l[l.length - 1]; };

function montar(prevenir = false) {
  const el = document.createElement('ui-canvas-cad') as UICanvasCAD;
  document.body.appendChild(el);
  const mapa = el.inicializarAgora()!;
  const eventos: Array<[string, any]> = [];
  for (const nome of ['cad-entrada-valores', 'cad-entrada-valores-solicitada', 'cad-feicao-criada']) {
    el.addEventListener(nome, (e) => {
      eventos.push([nome, (e as CustomEvent).detail]);
      if (prevenir && nome === 'cad-entrada-valores-solicitada') e.preventDefault();
    });
  }
  const ev = (n: string) => eventos.filter(([x]) => x === n).map(([, d]) => d);
  const clicar = (c: LatLonPar) => mapa.fire('click', { latlng: L.latLng(c[0], c[1]), containerPoint: mapa.latLngToContainerPoint(c) });
  const mover = (c: LatLonPar) => mapa.fire('mousemove', { latlng: L.latLng(c[0], c[1]), containerPoint: mapa.latLngToContainerPoint(c) });
  const tecla = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  return { el, mapa, ev, clicar, mover, tecla };
}

describe('componente: entrada de valores', () => {
  it('API pública: campos, definir, confirmar e evento informativo', () => {
    const t = montar();
    t.el.definirCamadaDesenho('r');
    t.el.definirFerramenta('circulo');
    expect(t.el.camposEntradaDesenho().map((c) => c.id)).toEqual(['x', 'y']);
    t.clicar(O);
    t.mover([O[0] + 0.0005, O[1]]);
    expect(t.el.camposEntradaDesenho().map((c) => c.id)).toEqual(['raio']);
    expect(ultimoEv(t, 'cad-entrada-valores')).toMatchObject({ ferramenta: 'circulo', ativa: false });
    t.el.definirValoresDesenho({ raio: 12 });
    const ultimo = ultimoEv(t, 'cad-entrada-valores');
    expect(ultimo.ativa).toBe(true);
    expect(ultimo.posicaoPx).toMatchObject({ x: expect.any(Number), y: expect.any(Number) });
    expect(t.el.confirmarValoresDesenho()).toBe(true);
    const criada = t.ev('cad-feicao-criada')[0];
    expect(criada?.feicao.geometria.raioMetros).toBeCloseTo(12, 1);
  });

  it('digitar um número abre o painel padrão; Enter confirma', () => {
    const t = montar();
    t.el.definirCamadaDesenho('r');
    t.el.definirFerramenta('retangulo');
    t.clicar(O);
    t.mover([O[0] + 0.001, O[1] + 0.001]);
    t.tecla('4');
    const hud = t.mapa.getContainer().querySelector('#cm-draw-hud')!;
    const campos = hud.querySelectorAll<HTMLInputElement>('[data-campo="entrada"] input');
    expect(campos).toHaveLength(2);
    expect(campos[0].value).toBe('4');
    campos[0].value = '40';
    campos[0].dispatchEvent(new Event('input'));
    campos[1].value = '20';
    campos[1].dispatchEvent(new Event('input'));
    campos[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(t.ev('cad-feicao-criada')).toHaveLength(1);
    expect(hud.querySelector('[data-campo="entrada"]')).toBeNull();
  });

  it('Esc no painel solta os valores e fecha, sem sair da figura', () => {
    const t = montar();
    t.el.definirCamadaDesenho('r');
    t.el.definirFerramenta('linha');
    t.clicar(O);
    t.tecla('5');
    const hud = t.mapa.getContainer().querySelector('#cm-draw-hud')!;
    hud.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(hud.querySelector('[data-campo="entrada"]')).toBeNull();
    expect(t.el.nosDesenho).toBe(1);
    expect(t.el.ferramentaAtiva).toBe('linha');
  });

  it('preventDefault assume a entrada: sem painel; definir/confirmar do detalhe funcionam', () => {
    const t = montar(true);
    t.el.definirCamadaDesenho('r');
    t.el.definirFerramenta('circulo');
    t.clicar(O);
    t.tecla('7');
    expect(t.mapa.getContainer().querySelector('[data-campo="entrada"]')).toBeNull();
    const d = t.ev('cad-entrada-valores-solicitada')[0];
    expect(d).toMatchObject({ ferramenta: 'circulo', primeiraTecla: '7' });
    d.definir({ raio: 9 });
    expect(d.confirmar()).toBe(true);
    expect(t.ev('cad-feicao-criada')[0].feicao.geometria.raioMetros).toBeCloseTo(9, 1);
  });

  it('1º ponto digitado no painel: x/y e Enter colocam o ponto inicial', () => {
    const t = montar();
    t.el.definirCamadaDesenho('r');
    t.el.definirFerramenta('retangulo');
    t.tecla('4');
    const hud = t.mapa.getContainer().querySelector('#cm-draw-hud')!;
    const campos = hud.querySelectorAll<HTMLInputElement>('[data-campo="entrada"] input');
    expect(campos).toHaveLength(2);
    campos[0].value = '-46,6';
    campos[0].dispatchEvent(new Event('input'));
    campos[1].value = '-23.5';
    campos[1].dispatchEvent(new Event('input'));
    campos[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(t.el.nosDesenho).toBe(1);
    expect(t.el.camposEntradaDesenho().map((c) => c.id)).toEqual(['largura', 'altura']);
    expect(hud.querySelector('[data-campo="entrada"]')).toBeNull();
  });

  it('ferramenta sem entrada (conta-gotas) não abre nada com dígito', () => {
    const t = montar();
    t.el.definirFerramenta('conta-gotas');
    t.tecla('3');
    expect(t.ev('cad-entrada-valores-solicitada')).toHaveLength(0);
  });

  it('ouvinte que chama definirValores dentro do evento não entra em laço', () => {
    const t = montar();
    t.el.definirCamadaDesenho('r');
    t.el.definirFerramenta('circulo');
    let n = 0;
    t.el.addEventListener('cad-entrada-valores', () => { n++; if (n < 50) t.el.definirValoresDesenho({ raio: 3 }); });
    t.clicar(O);
    t.mover([O[0] + 0.001, O[1]]);
    expect(n).toBeLessThan(10);
  });

  it('desativar a ferramenta fecha o painel e não vaza o HUD', () => {
    const t = montar();
    t.el.definirCamadaDesenho('r');
    t.el.definirFerramenta('linha');
    t.clicar(O);
    t.tecla('2');
    t.el.definirFerramenta(null);
    expect(t.mapa.getContainer().querySelector('#cm-draw-hud')).toBeNull();
    expect(t.el.camposEntradaDesenho()).toEqual([]);
    expect(t.el.confirmarValoresDesenho()).toBe(false);
  });
});
