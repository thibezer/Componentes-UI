import { describe, it, expect, afterEach } from 'vitest';
import { categoriasDePropriedades } from '../src/components/ui-canvas-prancha/prancha-painel-propriedades';
import { ControladorPrancha } from '../src/components/ui-canvas-prancha/prancha-controlador';
import { aplicarPropriedade } from '../src/components/ui-canvas-prancha/prancha-comandos-propriedades';
import { RenderizadorPrancha, type CanvasesPrancha } from '../src/components/ui-canvas-prancha/prancha-render';
import { criarLinha, criarRetangulo } from '../src/gerencigeo-canvas/prancha/elemento_criacao';
import { normalizarGeometriaElemento } from '../src/gerencigeo-canvas/prancha/elemento_validacao';
import { pivoNaFolha } from '../src/gerencigeo-canvas/prancha/elemento_transformacao';
import { ContextoGravador } from './prancha-contextos';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('prancha quickwins: painel, pivô de rotação, render e linha degenerada', () => {
  it('painel de propriedades define min > 0 (0.01) para largura e altura', () => {
    const ret = criarRetangulo({ id: 'r1' }, { x: 10, y: 20, largura: 30, altura: 40 })!;
    const cats = categoriasDePropriedades([ret]);
    const geom = cats.find((c) => c.id === 'geometria')!;
    const largura = geom.propriedades.find((p) => p.id === 'geometria.largura')!;
    const altura = geom.propriedades.find((p) => p.id === 'geometria.altura')!;
    expect(largura.min).toBeGreaterThan(0);
    expect(largura.min).toBe(0.01);
    expect(altura.min).toBeGreaterThan(0);
    expect(altura.min).toBe(0.01);
  });

  it('rotação pelo painel respeita o pivô personalizado do elemento na folha', () => {
    const c = new ControladorPrancha({ emitir: () => true, agendar: () => {}, anunciar: () => {} });
    // retângulo de 20x10 centrado em (20, 15) -> canto superior esquerdo em (10, 10)
    const retBase = criarRetangulo({ id: 'r1' }, { x: 10, y: 10, largura: 20, altura: 10 })!;
    // pivô local no canto superior esquerdo (-10, -5) -> na folha (10, 10)
    const retComPivo = { ...retBase, pivo: [-10, -5] as [number, number] };
    const pivoAntes = pivoNaFolha(retComPivo)!;
    expect(pivoAntes[0]).toBeCloseTo(10, 6);
    expect(pivoAntes[1]).toBeCloseTo(10, 6);

    c.doc.definir([retComPivo]);
    c.doc.selecionar(['r1']);
    expect(aplicarPropriedade(c, 'geometria.rotacao', 90)).toBe(true);

    const atualizado = c.doc.obter('r1')!;
    const pivoDepois = pivoNaFolha(atualizado)!;
    // O pivô na folha deve permanecer fixo após a rotação
    expect(pivoDepois[0]).toBeCloseTo(pivoAntes[0], 6);
    expect(pivoDepois[1]).toBeCloseTo(pivoAntes[1], 6);
    // Centro (20, 15) girado 90° ao redor de (10, 10) vai para (5, 20), diferente de manter (20, 15)
    expect(atualizado.transformacao?.e).toBeCloseTo(5, 6);
    expect(atualizado.transformacao?.f).toBeCloseTo(20, 6);
  });

  it('RenderizadorPrancha invalida a base ao alterar camadas ou margens sem JSON.stringify', () => {
    const c = new ControladorPrancha({ emitir: () => true, agendar: () => {}, anunciar: () => {} });
    const viewport = document.createElement('div');
    Object.defineProperty(viewport, 'clientWidth', { value: 400, configurable: true });
    Object.defineProperty(viewport, 'clientHeight', { value: 300, configurable: true });
    const base = document.createElement('canvas');
    const sobreposicao = document.createElement('canvas');
    const reguaH = document.createElement('canvas');
    const reguaV = document.createElement('canvas');
    const cv: CanvasesPrancha = { viewport, base, sobreposicao, reguaH, reguaV };

    const ctxBase = new ContextoGravador();
    const ctxSob = new ContextoGravador();
    const ctxReg = new ContextoGravador();
    const r = new RenderizadorPrancha(c, cv, () => (_canvas, papel) =>
      papel === 'base' ? ctxBase : papel === 'sobreposicao' ? ctxSob : ctxReg
    );

    r.medir();
    r.pintar();
    expect(r.pinturasBase).toBe(1);

    // Repintar sem mudanças não deve repintar a base
    r.pintar();
    expect(r.pinturasBase).toBe(1);

    // Mudar camadas (visivel / opacidade / bloqueada) deve invalidar a base
    c.definirCamadas([{ id: 'c1', nome: 'Camada 1', visivel: true, bloqueada: false, opacidade: 1 }]);
    r.pintar();
    expect(r.pinturasBase).toBe(2);

    c.definirCamadas([{ id: 'c1', nome: 'Camada 1', visivel: false, bloqueada: false, opacidade: 1 }]);
    r.pintar();
    expect(r.pinturasBase).toBe(3);

    c.definirCamadas([{ id: 'c1', nome: 'Camada 1', visivel: false, bloqueada: false, opacidade: 0.5 }]);
    r.pintar();
    expect(r.pinturasBase).toBe(4);

    // Mudar margens deve invalidar a base
    c.margens = { esquerda: 10, direita: 10, superior: 10, inferior: 10 };
    r.pintar();
    expect(r.pinturasBase).toBe(5);

    c.margens = { esquerda: 20, direita: 10, superior: 10, inferior: 10 };
    r.pintar();
    expect(r.pinturasBase).toBe(6);

    // Sem mudanças após alterar margens: não repinta a base
    r.pintar();
    expect(r.pinturasBase).toBe(6);
  });

  it('rejeita linha de comprimento zero em criarLinha e normalizarGeometriaElemento', () => {
    expect(criarLinha({ id: 'l0' }, [5, 5], [5, 5])).toBeNull();
    expect(normalizarGeometriaElemento({ tipo: 'linha', de: [5, 5], ate: [5, 5] })).toBeNull();
    expect(criarLinha({ id: 'l1' }, [0, 0], [10, 0])).not.toBeNull();
  });
});
