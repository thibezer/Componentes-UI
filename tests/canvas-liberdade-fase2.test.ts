import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import '../src/index';
import '../src/components/ui-canvas-cad';
import type { UICanvasCAD } from '../src/components/ui-canvas-cad';

afterEach(() => { document.body.innerHTML = ''; });

function montar(atributos: Record<string, string> = {}): UICanvasCAD {
  const el = document.createElement('ui-canvas-cad') as UICanvasCAD;
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  document.body.appendChild(el);
  return el;
}

const parte = (el: UICanvasCAD, nome: string) => el.shadowRoot!.querySelector(`[part~="${nome}"]`);

describe('partes para mostrar, ocultar e estilizar o CAD', () => {
  it('barra rápida, coordenadas e aviso expõem ::part', () => {
    const el = montar();
    for (const nome of [
      'barra-rapida', 'botao-camadas', 'botao-enquadrar', 'botao-limpar-selecao', 'botao-snap',
      'hud-coordenadas', 'hud-fuso', 'hud-utm', 'hud-geo', 'hud-zoom', 'aviso'
    ]) expect(parte(el, nome), nome).not.toBeNull();
  });

  it('a barra de desenho e cada botão dela expõem ::part', () => {
    const el = montar({ ferramentas: 'linha ponto editar' });
    expect(parte(el, 'barra-desenho')).not.toBeNull();
    expect(el.shadowRoot!.querySelectorAll('[part~="botao-ferramenta"]').length).toBe(3);
    for (const nome of ['botao-ferramenta-linha', 'botao-ferramenta-ponto', 'botao-editar']) expect(parte(el, nome), nome).not.toBeNull();
  });
});

describe('sem-escala e sem-creditos', () => {
  // o vitest não processa `?inline`; lê a folha-fonte
  const css = readFileSync(resolve(__dirname, '../src/components/ui-canvas-cad/ui-canvas-cad.css'), 'utf8');

  it('a folha esconde a escala e os créditos só quando pedido', () => {
    expect(css).toContain(':host([sem-escala]) .leaflet-control-scale');
    expect(css).toContain(':host([sem-creditos]) .leaflet-control-attribution');
  });

  it('entram na lista observada, junto de centro e zoom', () => {
    const observados = (customElements.get('ui-canvas-cad') as unknown as { observedAttributes: string[] }).observedAttributes;
    for (const a of ['sem-escala', 'sem-creditos', 'centro', 'zoom']) expect(observados).toContain(a);
  });
});

describe('centro e zoom (vista inicial)', () => {
  const vista = (el: UICanvasCAD) => {
    const mapa = el.inicializarAgora()!;
    const c = mapa.getCenter();
    return [Number(c.lat.toFixed(4)), Number(c.lng.toFixed(4)), mapa.getZoom()];
  };

  it('o mapa nasce na vista pedida', () => {
    expect(vista(montar({ centro: '-15.7939,-47.8828', zoom: '11' }))).toEqual([-15.7939, -47.8828, 11]);
  });

  it('sem os atributos a vista é a de sempre; um só muda só a sua parte', () => {
    expect(vista(montar())).toEqual([-23.7661, -53.3204, 14]);
    expect(vista(montar({ zoom: '9' }))).toEqual([-23.7661, -53.3204, 9]);
    expect(vista(montar({ centro: '-15 -47' }))).toEqual([-15, -47, 14]);
  });

  it('valor inválido é ignorado sem lançar', () => {
    for (const centro of ['', 'abc', '-15', '91,0', '0,181', '1,2,3', 'NaN,0']) {
      expect(vista(montar({ centro })), centro).toEqual([-23.7661, -53.3204, 14]);
    }
    for (const zoom of ['', 'abc', '-1', '99']) expect(vista(montar({ zoom })), zoom).toEqual([-23.7661, -53.3204, 14]);
  });

  it('mudar o atributo com o mapa pronto move a vista; inválido mantém a atual', () => {
    const el = montar();
    el.inicializarAgora();
    el.setAttribute('centro', '-15,-47');
    el.setAttribute('zoom', '12');
    expect(vista(el)).toEqual([-15, -47, 12]);
    el.setAttribute('centro', 'lixo');
    el.removeAttribute('zoom');
    expect(vista(el)).toEqual([-15, -47, 12]);
  });
});
