import { describe, it, expect, vi } from 'vitest';
import { UICanvasCAD } from './ui-canvas-cad';
import { distanciaMetros } from '../../gerencigeo-canvas/feature_metricas';
import type { LatLonPar } from '../../gerencigeo-canvas/feature_types';

async function montar() {
  const el = new UICanvasCAD();
  el.setAttribute('linha-comando', '');
  document.body.appendChild(el);
  await new Promise((r) => setTimeout(r, 30));
  el.definirCamadaDesenho('c');
  return el;
}
const coords = (el: UICanvasCAD) => (el.obterFeicoes('c')[0].geometria as { coordenadas: LatLonPar[] }).coordenadas;

describe('<ui-canvas-cad> precisão no desenho', () => {
  it('desenha uma linha só digitando', async () => {
    const el = await montar();
    for (const t of ['l', '-51;-23', '@100;0', '@0;50', '']) expect(el.digitarComando(t).ok, t).toBe(true);
    const c = coords(el);
    expect(c[0]).toEqual([-23, -51]);
    expect(distanciaMetros(c[0], c[1])).toBeCloseTo(100, 0);
    expect(c[1][0]).toBeCloseTo(-23, 6);
    expect(c[2][0]).toBeGreaterThan(c[1][0]);
    el.remove();
  });

  it('recusa com mensagem, sem lançar', async () => {
    const el = await montar();
    expect(el.digitarComando('@10;0').mensagem).toContain('ferramenta');
    el.digitarComando('l');
    expect(el.digitarComando('@10;0').mensagem).toContain('primeiro ponto');
    expect(el.digitarComando('500;500').ok).toBe(false);
    expect(el.digitarComando('abc').ok).toBe(false);
    el.remove();
  });

  it('orto liga por comando e por F8, com evento e texto na barra', async () => {
    const el = await montar();
    const ouvir = vi.fn();
    el.addEventListener('cad-trava-angular', ouvir);
    el.digitarComando('l');
    el.digitarComando('orto');
    expect(el.travaAngular).toBe(90);
    expect(el.shadowRoot!.querySelector('[data-campo="trava"]')!.textContent).toBe('Orto');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F8' }));
    expect(el.travaAngular).toBeNull();
    expect(ouvir).toHaveBeenCalledTimes(2);
    el.remove();
  });

  it('a caixa executa no Enter e sai quando o atributo sai', async () => {
    const el = await montar();
    const campo = el.shadowRoot!.querySelector<HTMLInputElement>('#cm-linha-comando input')!;
    campo.value = 'l';
    campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(el.ferramentaAtiva).toBe('linha');
    expect(campo.value).toBe('');
    el.removeAttribute('linha-comando');
    expect(el.shadowRoot!.querySelector('#cm-linha-comando')).toBeNull();
    el.remove();
  });
});
