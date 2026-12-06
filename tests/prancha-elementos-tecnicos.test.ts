// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { compor, escala, rotacao, translacao } from '../src/gerencigeo-canvas/espaco/espaco_matriz';
import {
  aplicarPathfinder,
  contornoLocal,
  contornoNaFolha,
  criarEscala,
  criarImagem,
  criarNorte,
  criarRetangulo,
  criarTabela,
  criarViewport,
  desenharPlano,
  exportarSvg,
  limitesNaFolha,
  normalizarElemento,
  normalizarGeometriaElemento,
  planejar,
  regiaoDoElemento,
  transformarElemento
} from '../src/gerencigeo-canvas/prancha/index';
import { rotuloDoTipo } from '../src/components/ui-canvas-prancha/prancha-painel-propriedades';
import { ContextoGravador, contextoMinimo } from './prancha-contextos';

const base = { id: 'el' };
const caixa = { x: 10, y: 20, largura: 80, altura: 40 };

describe('elementos técnicos da prancha: criação e validação', () => {
  it('cria os 5 elementos técnicos com geometria centrada na origem e translação para o centro da caixa', () => {
    const img = criarImagem({ id: 'img' }, caixa, 'https://exemplo.com/mapa.png', 'cobrir')!;
    expect(img.geometria).toEqual({ tipo: 'imagem', largura: 80, altura: 40, src: 'https://exemplo.com/mapa.png', ajuste: 'cobrir' });
    expect(img.transformacao).toEqual(translacao(50, 40));

    const vp = criarViewport({ id: 'vp' }, caixa, { titulo: 'Planta Baixa', escalaTexto: '1:100', src: 'data:image/png;base64,AAA=' })!;
    expect(vp.geometria).toEqual({
      tipo: 'viewport', largura: 80, altura: 40, titulo: 'Planta Baixa', escalaTexto: '1:100', src: 'data:image/png;base64,AAA='
    });

    const norte = criarNorte({ id: 'norte' }, { x: 0, y: 0, largura: 20, altura: 30 }, 'rosa')!;
    expect(norte.geometria).toEqual({ tipo: 'norte', largura: 20, altura: 30, variante: 'rosa' });

    const esc = criarEscala({ id: 'esc' }, caixa, 100, { unidade: 'km', divisoes: 5 })!;
    expect(esc.geometria).toEqual({ tipo: 'escala', largura: 80, altura: 40, distanciaTotal: 100, unidade: 'km', divisoes: 5 });

    const tab = criarTabela({ id: 'tab' }, caixa, ['Lote', 'Área'], [['01', '250 m²'], ['02', '300 m²']], true)!;
    expect(tab.geometria).toEqual({
      tipo: 'tabela', largura: 80, altura: 40, colunas: ['Lote', 'Área'], linhas: [['01', '250 m²'], ['02', '300 m²']], cabecalho: true
    });
  });

  it('rejeita entradas hostis: dimensões <= 0, NaN, src perigoso e divisões inválidas', () => {
    expect(criarImagem(base, { x: 0, y: 0, largura: 0, altura: 10 }, 'a.png')).toBeNull();
    expect(criarImagem(base, { x: 0, y: 0, largura: NaN, altura: 10 }, 'a.png')).toBeNull();
    expect(criarImagem(base, caixa, 'javascript:alert(1)')).toBeNull();
    expect(criarImagem(base, caixa, '  JaVaScRiPt:alert(1)')).toBeNull();
    expect(criarImagem(base, caixa, 'data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(criarImagem(base, caixa, '')).toBeNull();

    expect(criarEscala(base, caixa, 0)).toBeNull();
    expect(criarEscala(base, caixa, -50)).toBeNull();
    expect(criarEscala(base, caixa, NaN)).toBeNull();
    expect(criarEscala(base, caixa, 100, { divisoes: NaN })).toBeNull();
    // divisoes fora de [1, 20] são ajustadas para o intervalo válido
    expect(criarEscala(base, caixa, 100, { divisoes: 0 })!.geometria).toMatchObject({ divisoes: 1 });
    expect(criarEscala(base, caixa, 100, { divisoes: 99 })!.geometria).toMatchObject({ divisoes: 20 });

    expect(normalizarGeometriaElemento({ tipo: 'imagem', largura: 10, altura: 10, src: 'javascript:void(0)' })).toBeNull();
    expect(normalizarGeometriaElemento({ tipo: 'viewport', largura: 10, altura: -5 })).toBeNull();
    expect(normalizarGeometriaElemento({ tipo: 'norte', largura: Infinity, altura: 10 })).toBeNull();
    expect(normalizarGeometriaElemento({ tipo: 'escala', largura: 50, altura: 10, distanciaTotal: 100, divisoes: 'x' })).toBeNull();

    const vpHostil = normalizarElemento({
      id: 'vp-h',
      geometria: { tipo: 'viewport', largura: 50, altura: 30, titulo: '  Mapa  ', src: 'javascript:alert(1)' }
    });
    expect(vpHostil?.geometria).toEqual({ tipo: 'viewport', largura: 50, altura: 30, titulo: 'Mapa' });

    const tabSaneada = normalizarElemento({
      id: 'tab-h',
      geometria: { tipo: 'tabela', largura: 50, altura: 30, colunas: ['A', 123, null], linhas: [['x', undefined], 'invalida'] }
    });
    expect(tabSaneada?.geometria).toEqual({
      tipo: 'tabela', largura: 50, altura: 30, colunas: ['A', '123', ''], linhas: [['x', ''], []]
    });
  });
});

describe('elementos técnicos: contorno, limites, transformações, painel e pathfinder', () => {
  it('calcula contorno retangular local, limites na folha e suporta translação, rotação e escala', () => {
    const itens = [
      criarImagem({ id: 'i' }, caixa, 'foto.png')!,
      criarViewport({ id: 'v' }, caixa, { titulo: 'VP' })!,
      criarNorte({ id: 'n' }, caixa)!,
      criarEscala({ id: 'e' }, caixa, 50)!,
      criarTabela({ id: 't' }, caixa, ['A'], [['1']])!
    ];
    for (const el of itens) {
      const local = contornoLocal(el.geometria)!;
      expect(local.tipo).toBe('Polygon');
      expect(limitesNaFolha(el)).toEqual(caixa);

      const movido = transformarElemento(el, translacao(20, -10));
      expect(limitesNaFolha(movido)).toEqual({ x: 30, y: 10, largura: 80, altura: 40 });

      const rotacionado = transformarElemento(el, compor(translacao(-50, -40), rotacao(Math.PI / 2), translacao(50, 40)));
      const limRot = limitesNaFolha(rotacionado)!;
      expect(limRot.largura).toBeCloseTo(40, 6);
      expect(limRot.altura).toBeCloseTo(80, 6);

      const escalado = transformarElemento(el, compor(translacao(-50, -40), escala(2, 0.5), translacao(50, 40)));
      const limEsc = limitesNaFolha(escalado)!;
      expect(limEsc.largura).toBeCloseTo(160, 6);
      expect(limEsc.altura).toBeCloseTo(20, 6);
      expect(contornoNaFolha(escalado)?.tipo).toBe('Polygon');
    }
  });

  it('expõe rótulos no painel de propriedades e é ignorado com segurança pelo Pathfinder', () => {
    expect(rotuloDoTipo(criarImagem(base, caixa, 'a.png')!)).toBe('Imagem');
    expect(rotuloDoTipo(criarViewport(base, caixa)!)).toBe('Viewport');
    expect(rotuloDoTipo(criarNorte(base, caixa)!)).toBe('Norte');
    expect(rotuloDoTipo(criarEscala(base, caixa, 100)!)).toBe('Escala');
    expect(rotuloDoTipo(criarTabela(base, caixa, ['A'], [['1']])!)).toBe('Tabela');

    const ret = criarRetangulo({ id: 'r' }, caixa)!;
    const norte = criarNorte({ id: 'n' }, caixa)!;
    expect(regiaoDoElemento(norte)).toBeNull();
    expect(aplicarPathfinder([ret, norte], 'uniao')).toEqual({ motivo: 'selecao-insuficiente' });
  });
});

describe('elementos técnicos: pintura 2D (SSR/headless) e exportação SVG', () => {
  const todos = () => [
    criarImagem({ id: 'img' }, { x: 10, y: 10, largura: 40, altura: 30 }, 'https://exemplo.com/img.jpg"onload="x', 'conter')!,
    criarViewport({ id: 'vp' }, { x: 60, y: 10, largura: 60, altura: 40 }, { titulo: 'Situação', escalaTexto: '1:500', src: 'planta.png' })!,
    criarNorte({ id: 'norte' }, { x: 130, y: 10, largura: 20, altura: 30 }, 'classica')!,
    criarEscala({ id: 'escala' }, { x: 10, y: 60, largura: 80, altura: 18 }, 200, { unidade: 'm', divisoes: 4 })!,
    criarTabela({ id: 'tabela' }, { x: 100, y: 60, largura: 70, altura: 30 }, ['Vértice', 'Cota'], [['P1', '102.5'], ['P2', '104.0']])!
  ];

  it('pinta todos os 5 elementos sem erros em contexto completo e contexto mínimo (PDF/SSR)', () => {
    const plano = planejar(todos());
    expect(plano).toHaveLength(5);

    const ctxFull = new ContextoGravador();
    const estFull = desenharPlano(ctxFull, plano, { fundo: { cor: '#ffffff', largura: 210, altura: 297 } });
    expect(estFull.falhas).toBe(0);
    expect(estFull.itens).toBe(5);
    expect(estFull.textos).toBeGreaterThan(0);

    const { ctx: ctxMin } = contextoMinimo();
    const estMin = desenharPlano(ctxMin, plano);
    expect(estMin.falhas).toBe(0);
    expect(estMin.itens).toBe(5);
  });

  it('exporta SVG com <image>, atributos escapados, Norte, Escala, Tabela e Viewport', () => {
    const svg = exportarSvg(todos(), { largura: 210, altura: 297, fundo: '#ffffff' });
    expect(svg).toContain('<image');
    expect(svg).toContain('&quot;onload=&quot;x');
    expect(svg).not.toContain('"onload="x"');
    expect(svg).toContain('>N<');
    expect(svg).toContain('>0<');
    expect(svg).toContain('>200m<');
    expect(svg).toContain('>Vértice<');
    expect(svg).toContain('>102.5<');
    expect(svg).toContain('>Situação<');
    expect(svg).toContain('>1:500<');
  });
});
