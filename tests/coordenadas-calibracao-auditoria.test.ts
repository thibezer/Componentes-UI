/**
 * Suíte abrangente de regressão e validação pós-auditoria do sistema de coordenadas e calibração
 * (cobre C1–C11, A1–A6, Prancha e calibração unificada em runtime).
 */
import { describe, it, expect } from 'vitest';
import L from 'leaflet';
import { latLonParaUtmExato, utmParaLatLon, fusoUtmNatural } from '../src/gerencigeo-canvas/espaco/utm';
import {
  ELIPSOIDE_GRS80, ELIPSOIDE_SAD69, sad69ParaSirgas, sirgasParaSad69, converterDatum, geodesicoParaEcef, ecefParaGeodesico
} from '../src/gerencigeo-canvas/espaco/datum';
import { ESPACO_GEOGRAFICO } from '../src/gerencigeo-canvas/espaco/espaco_geografico';
import { ESPACO_PLANO } from '../src/gerencigeo-canvas/espaco/espaco_plano';
import { espelhamento, rotacao, translacao } from '../src/gerencigeo-canvas/espaco/espaco_matriz';
import {
  distanciaMetros, areaMetros2, areaDaGeometria, extensaoDaGeometria, extremosDoCirculoGeografico, fatorAltitude, textoRotulo
} from '../src/gerencigeo-canvas/feature_metricas';
import { offsetParalelo, gerarBuffer, juntarPoligonos, dmsParaDd, ddParaDms } from '../src/gerencigeo-canvas/feature_algoritmos';
import { ladoEDistancia } from '../src/gerencigeo-canvas/feature_offset';
import { offsetElipsoide, ladoEDistanciaElipsoide } from '../src/gerencigeo-canvas/feature_offset_elipsoide';
import { amostrarCurva } from '../src/gerencigeo-canvas/feature_curvas';
import { ControleDesenho, type InfoMedicao } from '../src/gerencigeo-canvas/feature_desenho_controle';
import { GridLayerRenderer } from '../src/gerencigeo-canvas/renderers/grid_renderer';
import { pontosDaBordaDoCirculo } from '../src/gerencigeo-canvas/feature_edicao_ops';
import { gerarPoligonoRegular, gerarEstrela } from '../src/gerencigeo-canvas/feature_formas';
import { parseCoordenada, formatUTM } from '../src/gerencigeo-canvas/espaco/coordenadas';
import { extrairCentroDeWkt } from '../src/gerencigeo-canvas/wkt';
import { paraLatLon, paraXY, sistemaValido } from '../src/gerencigeo-canvas/dxf/sistema';
import { exportarDxf } from '../src/gerencigeo-canvas/dxf/exportar';
import { medidaLinear, medidaAngularTerreno } from '../src/gerencigeo-canvas/cotas/camada_leaflet';
import { rotacaoEmGraus } from '../src/gerencigeo-canvas/prancha/propriedades';
import { caixaOrientada } from '../src/gerencigeo-canvas/prancha/elemento_transformacao';
import { limitesNaFolha } from '../src/gerencigeo-canvas/prancha/elemento_geometria';
import { exportarSvg } from '../src/gerencigeo-canvas/prancha/exportar_svg';
import { calcularAreaPoligono, calcularComprimentoLinha } from '../src/components/ui-camadas/camadas-metricas';
import { textosHudCoordenadas } from '../src/components/ui-canvas-cad/cad-hud-coordenadas';
import { executarComando } from '../src/components/ui-canvas-cad/cad-comando';
import { categoriasDePropriedades } from '../src/components/ui-canvas-prancha/prancha-painel-propriedades';
import { aplicarPropriedade } from '../src/components/ui-canvas-prancha/prancha-comandos-propriedades';
import { ControladorPrancha } from '../src/components/ui-canvas-prancha/prancha-controlador';
import { RenderizadorPrancha } from '../src/components/ui-canvas-prancha/prancha-render';
import { iniciarMover, moverGesto } from '../src/components/ui-canvas-prancha/prancha-gestos';
import { VistaPrancha } from '../src/components/ui-canvas-prancha/prancha-vista';
import { sanearCalibracaoEspacial } from '../src/gerencigeo-canvas/espaco/calibracao';
import { sanearCalibracaoPrancha } from '../src/components/ui-canvas-prancha/prancha-calibracao';
import type { GeometriaFeicao, LatLonPar, NoCurva } from '../src/gerencigeo-canvas/feature_types';

describe('Lote 1 — Correções críticas de precisão matemática', () => {
  const SP: LatLonPar = [-23.5, -46.6];
  const linha1km: GeometriaFeicao = {
    tipo: 'LineString',
    coordenadas: [SP, ESPACO_GEOGRAFICO.deslocar(SP, 0, 1000)]
  };

  it('C1: offsetParalelo e ladoEDistancia usam SGL GRS80 por padrão (respeitam altitudeM mesmo sem modo explícito)', () => {
    const semModo = offsetParalelo(linha1km, 1000, 'direita', { altitudeM: 1000 }) as Extract<GeometriaFeicao, { tipo: 'LineString' }>;
    const comModo = offsetElipsoide(linha1km, 1000, 'direita', { altitudeM: 1000 }) as Extract<GeometriaFeicao, { tipo: 'LineString' }>;
    expect(distanciaMetros(semModo.coordenadas[0], comModo.coordenadas[0])).toBeLessThan(1e-6);

    const h0 = offsetParalelo(linha1km, 1000, 'direita', { altitudeM: 0 }) as Extract<GeometriaFeicao, { tipo: 'LineString' }>;
    expect(distanciaMetros(semModo.coordenadas[0], h0.coordenadas[0])).toBeCloseTo(0.1567, 2);

    const circ: GeometriaFeicao = { tipo: 'Circle', centro: SP, raioMetros: 100 };
    const cursor = ESPACO_GEOGRAFICO.deslocar(SP, 1100, 0);
    const leSemModo = ladoEDistancia(circ, cursor, { altitudeM: 1000 })!;
    const leComModo = ladoEDistancia(circ, cursor, { modo: 'elipsoide', altitudeM: 1000 })!;
    expect(leSemModo.distancia).toBeCloseTo(leComModo.distancia, 6);
  });

  it('C2: utm.ts normaliza Δλ no antimeridiano com fusoForcado e trata NaN', () => {
    const u = latLonParaUtmExato(0, 179, 1, ELIPSOIDE_GRS80)!;
    expect(Math.abs(u.este - 500000)).toBeLessThan(500000);
    const volta = utmParaLatLon(u.este, u.norte, 1, u.hemisferio, ELIPSOIDE_GRS80)!;
    expect(distanciaMetros([0, 179], volta)).toBeLessThan(0.01);
    expect(Number.isNaN(fusoUtmNatural(NaN))).toBe(true);
  });

  it('C3: extrairCentroDeWkt ignora Z/M, lê notação científica e não duplica vértice de fechamento', () => {
    const zm = extrairCentroDeWkt('LINESTRING ZM (-43.2 -22.9 15 2, -43.1 -22.9 20 3)')!;
    expect(zm.lat).toBeCloseTo(-22.9, 6);
    expect(zm.lon).toBeCloseTo(-43.15, 6);

    const sci = extrairCentroDeWkt('POINT(1.5e-5 -23.5)')!;
    expect(sci.lat).toBeCloseTo(-23.5, 6);
    expect(sci.lon).toBeCloseTo(1.5e-5, 9);

    const poly = extrairCentroDeWkt('POLYGON((-46.6 -23.5, -46.5 -23.5, -46.5 -23.4, -46.6 -23.4, -46.6 -23.5))')!;
    expect(poly.lat).toBeCloseTo(-23.45, 6);
    expect(poly.lon).toBeCloseTo(-46.55, 6);
  });

  it('C4 e B1: dmsParaDd, ddParaDms, parseCoordenada e formatUTM validam entradas hostis', () => {
    expect(dmsParaDd("-23°30'N")).toBeNull();
    expect(dmsParaDd("-46°30'E")).toBeNull();
    expect(dmsParaDd('23°30"S')).toBeCloseTo(-23 - 30 / 3600, 7);
    expect(dmsParaDd("23º30’00”S", 'lat')).toBeCloseTo(-23.5, 7);
    expect(dmsParaDd("S 23°30'00\"", 'lat')).toBeCloseTo(-23.5, 7);
    expect(parseCoordenada("46°30'00\"O", "23°30'00\"S")).toBeNull();
    expect(ddParaDms(NaN, 'lat')).toBe('—');
    expect(() => ddParaDms(-23.5, 'lat', -1)).not.toThrow();
    expect(formatUTM(Infinity)).toBe('—');
  });

  it('A1: datum.ts suporta SAD69/96 e SAD69-classico (diferença ~0,74 m em SP) e ECEF unificado', () => {
    const p96 = sad69ParaSirgas(-23.5505, -46.6333, { realizacao: 'SAD69/96' });
    const pCl = sad69ParaSirgas(-23.5505, -46.6333, { realizacao: 'SAD69-classico' });
    expect(distanciaMetros(p96, pCl)).toBeCloseTo(0.74, 1);
    const volta = sirgasParaSad69(pCl[0], pCl[1], { realizacao: 'SAD69-classico' });
    expect(distanciaMetros([-23.5505, -46.6333], volta)).toBeLessThan(0.001);
    const conv = converterDatum(-23.5505, -46.6333, 'SIRGAS2000', 'SAD69-classico');
    expect(distanciaMetros(conv, sirgasParaSad69(-23.5505, -46.6333, { realizacao: 'SAD69-classico' }))).toBeLessThan(1e-6);
    expect(sistemaValido({ tipo: 'utm', fuso: 23, hemisferio: 'S', datum: 'SAD69-classico' })).toBe(true);
    const [x, y, z] = geodesicoParaEcef(-23.5505, -46.6333, 760);
    const [la, lo, h] = ecefParaGeodesico(x, y, z);
    expect(distanciaMetros([-23.5505, -46.6333], [la, lo])).toBeLessThan(1e-5);
    expect(h).toBeCloseTo(760, 4);
  });

  it('A2: área no antimeridiano, Vincenty antipodal, altitudeM e raio negativo de círculo', () => {
    const anelAntimeridiano: LatLonPar[] = [[-20, 179.9], [-20, -179.9], [-19.9, -179.9], [-19.9, 179.9]];
    const areaKm2 = areaMetros2([anelAntimeridiano]) / 1e6;
    expect(areaKm2).toBeGreaterThan(220);
    expect(areaKm2).toBeLessThan(245);

    const antipoda = distanciaMetros([0, 0], [0, 180]);
    expect(antipoda).toBeGreaterThan(19_950_000);
    expect(antipoda).toBeLessThan(20_050_000);

    const d0 = distanciaMetros(SP, ESPACO_GEOGRAFICO.deslocar(SP, 1000, 0));
    const d1000 = distanciaMetros(SP, ESPACO_GEOGRAFICO.deslocar(SP, 1000, 0), 1000);
    expect((d1000 - d0) * 100).toBeCloseTo(15.7, 0);

    expect(areaDaGeometria({ tipo: 'Circle', centro: SP, raioMetros: -10 })).toBe(0);
    expect(extensaoDaGeometria({ tipo: 'Circle', centro: SP, raioMetros: -10 })).toBe(0);
  });

  it('A3 e M7: gerarBuffer negativo rejeita inversão e juntarPoligonos rejeita polígono contido', () => {
    const ret: LatLonPar[] = [
      SP,
      ESPACO_GEOGRAFICO.deslocar(SP, 100, 0),
      ESPACO_GEOGRAFICO.deslocar(SP, 100, 10),
      ESPACO_GEOGRAFICO.deslocar(SP, 0, 10)
    ];
    expect(gerarBuffer({ tipo: 'Polygon', aneis: [ret] }, -8)).toBeNull();

    const interno: LatLonPar[] = [
      ESPACO_GEOGRAFICO.deslocar(SP, 10, 2),
      ESPACO_GEOGRAFICO.deslocar(SP, 20, 2),
      ESPACO_GEOGRAFICO.deslocar(SP, 20, 8),
      ESPACO_GEOGRAFICO.deslocar(SP, 10, 8)
    ];
    expect(juntarPoligonos(ret, interno, 50)).toBeNull();
  });

  it('A4: DXF local usa elipsoide GRS80 (erro < 0,05 m/km) e exportação polar usa geográfico', () => {
    const sisLocal = { tipo: 'local' as const, origem: SP };
    const p = paraLatLon([1000, 1000], sisLocal, 1)!;
    expect(Math.abs(distanciaMetros(SP, [p[0], SP[1]]) - 1000)).toBeLessThan(0.05);
    expect(Math.abs(distanciaMetros(SP, [SP[0], p[1]]) - 1000)).toBeLessThan(0.05);
    const volta = paraXY(p, sisLocal)!;
    expect(volta[0]).toBeCloseTo(1000, 3);
    expect(volta[1]).toBeCloseTo(1000, 3);

    const polo = exportarDxf([{ id: 'p1', camadaId: 'c', geometria: { tipo: 'Point', coordenada: [86, 10] }, propriedades: {} }]);
    expect(polo.sistema).toEqual({ tipo: 'geografico' });
    expect(polo.exportadas).toBe(1);
  });

  it('C5 e A5: envelope do círculo contém as 4 alças elipsoidais e fatorEixo não explode em ±90°', () => {
    const [min, max] = extremosDoCirculoGeografico(SP, 100);
    const bordas = pontosDaBordaDoCirculo(SP, 100);
    for (const b of bordas) {
      expect(b[0]).toBeGreaterThanOrEqual(min[0] - 1e-12);
      expect(b[0]).toBeLessThanOrEqual(max[0] + 1e-12);
      expect(b[1]).toBeGreaterThanOrEqual(min[1] - 1e-12);
      expect(b[1]).toBeLessThanOrEqual(max[1] + 1e-12);
    }
    expect(Number.isFinite(ESPACO_GEOGRAFICO.fatorEixo([90, 0]))).toBe(true);
    expect(gerarPoligonoRegular(SP, [-23.499, -46.599], 4.5)).toBeNull();
    expect(gerarEstrela(SP, [-23.499, -46.599], 5.5)).toBeNull();
  });

  it('C6 e C7: cota horizontal simétrica e medida angular no terreno exata (45° real)', () => {
    const ab = medidaLinear({ id: '1', tipo: 'horizontal', pontos: [[-23, -53], [-23, -52]], posicao: [-23, -52.5] } as any);
    const ba = medidaLinear({ id: '2', tipo: 'horizontal', pontos: [[-24, -52], [-24, -53]], posicao: [-24, -52.5] } as any);
    expect(ab).toBeGreaterThan(0);
    const d1 = medidaLinear({ id: '3', tipo: 'horizontal', pontos: [[-23, -53], [-24, -52]], posicao: [-23.5, -52.5] } as any);
    const d2 = medidaLinear({ id: '4', tipo: 'horizontal', pontos: [[-24, -52], [-23, -53]], posicao: [-23.5, -52.5] } as any);
    expect(d1).toBeCloseTo(d2, 6);
    expect(ba).toBeGreaterThan(0);

    const pLeste = ESPACO_GEOGRAFICO.deslocar(SP, 100, 0);
    const p45 = ESPACO_GEOGRAFICO.deslocar(SP, 100 * Math.SQRT1_2, 100 * Math.SQRT1_2);
    const ang = medidaAngularTerreno(SP, pLeste, p45, ESPACO_GEOGRAFICO.deslocar(SP, 50, 20))!;
    expect(ang).toBeCloseTo(45, 3);
  });

  it('A6: camadas-metricas aceita ordem lon-lat explícita para GeoJSON no Brasil e valida latitude em linhas', () => {
    const anelGeoJson = [[-46.6, -23.5], [-46.5, -23.5], [-46.5, -23.4], [-46.6, -23.4]];
    const anelLatLon = [[-23.5, -46.6], [-23.5, -46.5], [-23.4, -46.5], [-23.4, -46.6]];
    expect(calcularAreaPoligono(anelGeoJson, { ordem: 'lon-lat' })).toBeCloseTo(calcularAreaPoligono(anelLatLon), 2);
    expect(calcularComprimentoLinha([[95, 0], [96, 0]], { ordem: 'lat-lon' })).toBe(0);
  });
});

describe('Lote 2 — Prancha (espelhamento, SVG, unidade) e Calibração Unificada', () => {
  it('C10: rotacaoEmGraus não reporta 180° para espelhamento horizontal e redimensionamento rotacionado não cisalha', () => {
    const el = {
      id: 'e1',
      tipo: 'retangulo',
      geometria: { tipo: 'retangulo', x: 10, y: 10, largura: 20, altura: 10 },
      transformacao: espelhamento('horizontal')
    } as any;
    expect(rotacaoEmGraus(el)).toBe(0);

    const rotEl = {
      id: 'e2',
      tipo: 'retangulo',
      geometria: { tipo: 'retangulo', x: 0, y: 0, largura: 40, altura: 20 },
      transformacao: rotacao((30 * Math.PI) / 180, [20, 10])
    } as any;
    let salvo: any = null;
    const fakeCtrl = {
      somenteLeitura: false,
      unidade: 'mm' as const,
      doc: { elementosSelecionados: () => [rotEl] },
      mapa: () => ({ travado: () => false }),
      recusar: () => undefined,
      aplicarSubstituicoes: (novos: any[]) => { salvo = novos[0]; }
    } as any;
    expect(aplicarPropriedade(fakeCtrl, 'geometria.largura', 50)).toBe(true);
    expect(salvo).not.toBeNull();
    // Ortogonalidade preservada (produto interno das colunas X e Y = 0 → sem cisalhamento)
    const m = salvo.transformacao;
    expect(m.a * m.c + m.b * m.d).toBeCloseTo(0, 6);
  });

  it('A2 (Prancha): exportarSvg respeita texto.preencher=false e texto.traco', () => {
    const svg = exportarSvg([{
      id: 't1',
      tipo: 'texto',
      geometria: { tipo: 'texto', x: 10, y: 20, texto: 'Olá', fonte: 'Arial', tamanho: 5, alinhamento: 'left' },
      aparencia: {
        preenchimento: null,
        traco: { cor: '#ff0000', espessura: 0.4, opacidade: 0.8 }
      }
    } as any], { largura: 100, altura: 100 });
    expect(svg).toContain('fill="none"');
    expect(svg).toContain('stroke="#ff0000"');
    expect(svg).toContain('stroke-width="0.4"');
  });

  it('A3 (Prancha): categoriasDePropriedades converte dimensões para a unidade ativa (cm) e VistaPrancha guarda NaN', () => {
    const el = {
      id: 'r1',
      tipo: 'retangulo',
      geometria: { tipo: 'retangulo', x: 10, y: 20, largura: 50, altura: 30 }
    } as any;
    const cats = categoriasDePropriedades([el], 'cm');
    const geom = cats.find((c) => c.id === 'geometria')!;
    const larg = geom.propriedades.find((p) => p.id === 'geometria.largura')!;
    expect(larg.unidade).toBe('cm');
    expect(larg.valor).toBeCloseTo(5, 6);

    const v = new VistaPrancha();
    v.zoom = 0;
    expect(Number.isNaN(v.paraFolha(10, 10)[0])).toBe(true);
    expect(Number.isNaN(v.paraTela([NaN, 0])[0])).toBe(true);
  });

  it('Calibração espacial, HUD DMS/SAD69 e linha de comando com azimute e UTM', () => {
    const cal = sanearCalibracaoEspacial({ fusoUtm: 23, datum: 'SAD69-classico', convencaoAngulo: 'azimute', formatoHud: 'utm-dms', toleranciaSnapPx: 20 });
    expect(cal.fusoUtm).toBe(23);
    expect(cal.datum).toBe('SAD69-classico');
    const hud = textosHudCoordenadas(-23.5505, -46.6333, 23, { datum: 'SAD69-classico', formato: 'utm-dms' })!;
    expect(hud.geo).toContain('°');
    expect(hud.fuso).toBe('23S');

    const calPrancha = sanearCalibracaoPrancha({ dpiTela: 120, escalaCartografica: 500, origemRegua: 'margens', toleranciaSnapPx: 12 });
    expect(calPrancha.dpiTela).toBe(120);
    expect(calPrancha.escalaCartografica).toBe(500);

    // Linha de comando com convenção azimute: 100<0 vai para o Norte (+lat)
    const cliques: LatLonPar[] = [];
    const desenho = {
      ativo: true,
      ferramenta: 'linha',
      estadoEntrada: () => ({ ancora: [-23.5, -46.6] as LatLonPar }),
      camposEntrada: () => [],
      cancelarEntrada: () => undefined,
      definirValores: () => [],
      confirmarValores: () => false,
      concluir: () => undefined,
      desfazerVertice: () => false,
      clicarEm: (p: LatLonPar) => { cliques.push(p); return true; }
    } as any;
    const r = executarComando('100<0', {
      definirFerramenta: () => ({ ok: true }),
      desenho: () => desenho,
      travaAtual: () => null,
      definirTrava: () => undefined,
      definirMedidas: () => true,
      opcoes: () => ({ convencaoAngulo: 'azimute' })
    });
    expect(r.ok).toBe(true);
    expect(cliques[0][0]).toBeGreaterThan(-23.5);
    expect(cliques[0][1]).toBeCloseTo(-46.6, 8);

    // Linha de comando UTM
    const u = latLonParaUtmExato(-23.5, -46.6, 23)!;
    const rUtm = executarComando(`utm ${u.este.toFixed(2)};${u.norte.toFixed(2)} 23S`, {
      definirFerramenta: () => ({ ok: true }),
      desenho: () => desenho,
      travaAtual: () => null,
      definirTrava: () => undefined,
      definirMedidas: () => true
    });
    expect(rUtm.ok).toBe(true);
    expect(distanciaMetros([-23.5, -46.6], cliques[1])).toBeLessThan(0.05);
  });

  it('Integração <ui-canvas-cad>: calibração em runtime, reset auto e herança no exportarDxf', async () => {
    await import('../src/components/ui-canvas-cad');
    const cad = document.createElement('ui-canvas-cad') as any;
    const eventos: any[] = [];
    cad.addEventListener('cad-calibracao-alterada', (e: CustomEvent) => eventos.push(e.detail.calibracao));

    cad.definirCalibracaoEspacial({ fusoUtm: 23, datum: 'SAD69-classico', convencaoAngulo: 'azimute', formatoHud: 'utm-dms' });
    expect(cad.obterCalibracaoEspacial()).toMatchObject({ fusoUtm: 23, datum: 'SAD69-classico', convencaoAngulo: 'azimute', formatoHud: 'utm-dms' });
    expect(cad.fusoUtmEfetivo).toBe(23);
    expect(eventos.length).toBeGreaterThanOrEqual(1);

    // Exporta DXF herdando fuso 23 e datum SAD69-classico calibrados
    cad.definirFeicoes('lote', [{ id: 'p1', geometria: { tipo: 'Point', coordenada: [-23.5505, -46.6333] } }]);
    const dxf = cad.exportarDxf();
    expect(dxf.sistema).toEqual({ tipo: 'utm', fuso: 23, hemisferio: 'S', datum: 'SAD69-classico' });

    // Reset para automático funciona tanto por propriedade quanto por remoção do atributo
    cad.fusoUtmEfetivo = 24;
    expect(cad.getAttribute('zona-projecao')).toBe('24');
    cad.fusoUtmEfetivo = 'auto';
    expect(cad.fusoUtmEfetivo).toBe('auto');
    expect(cad.hasAttribute('zona-projecao')).toBe(false);
    cad.setAttribute('zona-projecao', '21');
    expect(cad.fusoUtmEfetivo).toBe(21);
    cad.removeAttribute('zona-projecao');
    expect(cad.fusoUtmEfetivo).toBe('auto');
  });

  it('Integração <ui-canvas-prancha>: exportarSvg omite camada oculta por padrão e definirCalibracao emite evento', async () => {
    await import('../src/components/ui-canvas-prancha');
    const prancha = document.createElement('ui-canvas-prancha') as any;
    const eventos: any[] = [];
    prancha.addEventListener('prancha-calibracao', (e: CustomEvent) => eventos.push(e.detail.calibracao));

    prancha.definirCamadas([
      { id: 'vis', nome: 'Visível', visivel: true, bloqueada: false },
      { id: 'ocu', nome: 'Oculta', visivel: false, bloqueada: false }
    ]);
    prancha.definirElementos([
      { id: 'e-vis', camadaId: 'vis', tipo: 'retangulo', geometria: { tipo: 'retangulo', x: 10, y: 10, largura: 20, altura: 10 } },
      { id: 'e-ocu', camadaId: 'ocu', tipo: 'retangulo', geometria: { tipo: 'retangulo', x: 40, y: 10, largura: 20, altura: 10 } }
    ]);
    const svg = prancha.exportarSvg();
    expect(svg).toContain('data-id="e-vis"');
    expect(svg).not.toContain('data-id="e-ocu"');

    prancha.definirCalibracao({ unidade: 'cm', dpiTela: 120, escalaCartografica: 500, origemRegua: 'margens', toleranciaSnapPx: 12 });
    expect(prancha.obterCalibracao()).toMatchObject({ unidade: 'cm', dpiTela: 120, escalaCartografica: 500, origemRegua: 'margens', toleranciaSnapPx: 12 });
    expect(eventos.length).toBeGreaterThanOrEqual(1);
  });
});

describe('Revisão 2027-01-02 — Regressões de SGL, curvas, grade UTM, altitude e prancha', () => {
  const SP: LatLonPar = [-23.5505, -46.6333];
  const linha1km: GeometriaFeicao = {
    tipo: 'LineString',
    coordenadas: [SP, ESPACO_GEOGRAFICO.deslocar(SP, 0, 1000)]
  };

  it('SGL padrão sem 4º argumento coincide com offsetElipsoide/ladoEDistanciaElipsoide e preserva ESPACO_PLANO', () => {
    const rPadrao = offsetParalelo(linha1km, 1000, 'direita') as Extract<GeometriaFeicao, { tipo: 'LineString' }>;
    const rElips = offsetElipsoide(linha1km, 1000, 'direita') as Extract<GeometriaFeicao, { tipo: 'LineString' }>;
    expect(distanciaMetros(rPadrao.coordenadas[0], rElips.coordenadas[0])).toBeLessThan(1e-6);
    expect(distanciaMetros(rPadrao.coordenadas[1], rElips.coordenadas[1])).toBeLessThan(1e-6);

    const cursor = ESPACO_GEOGRAFICO.deslocar(SP, 125, 500);
    const lePadrao = ladoEDistancia(linha1km, cursor)!;
    const leElips = ladoEDistanciaElipsoide(linha1km, cursor)!;
    expect(lePadrao.lado).toBe(leElips.lado);
    expect(lePadrao.distancia).toBeCloseTo(leElips.distancia, 6);

    const gPlano: GeometriaFeicao = { tipo: 'LineString', coordenadas: [[0, 0], [0, 100]] };
    const rPlano = offsetParalelo(gPlano, 10, 'direita', ESPACO_PLANO) as Extract<GeometriaFeicao, { tipo: 'LineString' }>;
    // Em ESPACO_PLANO (origem no canto superior esquerdo, y para baixo), direita de (0,0)->(0,100) é +x (+10)
    expect(rPlano.coordenadas[0][0]).toBeCloseTo(10, 6);
    expect(rPlano.coordenadas[0][1]).toBeCloseTo(0, 6);
    expect(rPlano.coordenadas[1][0]).toBeCloseTo(10, 6);
    expect(rPlano.coordenadas[1][1]).toBeCloseTo(100, 6);
  });

  it('Curva Bézier suave de 8 nós em SGL sem 4º argumento não multiplica nós (<= 12)', () => {
    const xy = (x: number, y: number): LatLonPar => [SP[0] + y / 111320, SP[1] + x / 102200];
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 7; i++) {
      const t = (Math.PI * 1.1 * i) / 7 - 0.3;
      pts.push([200 * Math.cos(t), 100 * Math.sin(t)]);
    }
    const nos: NoCurva[] = pts.map((p, i) => {
      const a = pts[Math.max(i - 1, 0)];
      const b = pts[Math.min(i + 1, pts.length - 1)];
      const tx = (b[0] - a[0]) / 6;
      const ty = (b[1] - a[1]) / 6;
      return { ponto: xy(p[0], p[1]), entrada: xy(p[0] - tx, p[1] - ty), saida: xy(p[0] + tx, p[1] + ty), modo: 'suave' };
    });
    const g: GeometriaFeicao = { tipo: 'LineString', coordenadas: amostrarCurva(nos, false), curva: nos };
    for (const lado of ['esquerda', 'direita'] as const) {
      const r = offsetParalelo(g, 3, lado);
      expect(r?.tipo).toBe('LineString');
      if (r?.tipo === 'LineString') {
        expect(r.curva!.length).toBeLessThanOrEqual(12);
      }
    }
  });

  it('GridLayerRenderer desloca ~65 m entre SIRGAS2000 e SAD69-classico em SP e alinha vértices (< 1 mm)', () => {
    const criarMapaMock = () => {
      const bounds = L.latLngBounds([SP[0] - 0.004, SP[1] - 0.004], [SP[0] + 0.004, SP[1] + 0.004]);
      const center = L.latLng(SP[0], SP[1]);
      return {
        getZoom: () => 16,
        getBounds: () => bounds,
        getCenter: () => center,
        on: () => undefined,
        off: () => undefined,
        hasLayer: () => false,
        removeLayer: () => undefined
      } as unknown as L.Map;
    };

    const camadaDef = {
      id: 'grade-utm',
      visivel: true,
      estilo: { corPrimaria: '#00f5a0', espessuraLinha: 1 }
    } as any;

    const renderer = new GridLayerRenderer();
    const mapa = criarMapaMock();

    const gSirgas = renderer.render(camadaDef, mapa, {
      fusoUtm: 23,
      gradeUtmPassoM: 200,
      datum: 'SIRGAS2000',
      altitudeReferenciaM: 0
    } as any);
    const gSad = renderer.render(camadaDef, mapa, {
      fusoUtm: 23,
      gradeUtmPassoM: 200,
      datum: 'SAD69-classico',
      altitudeReferenciaM: 0
    } as any);

    const extrairLinhas = (grupo: L.LayerGroup, datum: 'SIRGAS2000' | 'SAD69-classico') => {
      const elip = datum === 'SAD69-classico' ? ELIPSOIDE_SAD69 : ELIPSOIDE_GRS80;
      const vert = new Map<number, LatLonPar[]>();
      const horiz = new Map<number, LatLonPar[]>();
      for (const layer of grupo.getLayers()) {
        const pts = ((layer as L.Polyline).getLatLngs() as L.LatLng[]).map((ll) => [ll.lat, ll.lng] as LatLonPar);
        const utms = pts.map(([lat, lon]) => {
          const [la, lo] = datum === 'SAD69-classico' ? converterDatum(lat, lon, 'SIRGAS2000', 'SAD69-classico', 0) : [lat, lon];
          return latLonParaUtmExato(la, lo, 23, elip)!;
        });
        const spanE = Math.max(...utms.map((u) => u.este)) - Math.min(...utms.map((u) => u.este));
        const spanN = Math.max(...utms.map((u) => u.norte)) - Math.min(...utms.map((u) => u.norte));
        if (spanE < spanN) {
          const eNom = Math.round(utms[0].este / 200) * 200;
          for (const u of utms) expect(Math.abs(u.este - eNom)).toBeLessThan(0.001);
          vert.set(eNom, pts);
        } else {
          const nNom = Math.round(utms[0].norte / 200) * 200;
          for (const u of utms) expect(Math.abs(u.norte - nNom)).toBeLessThan(0.001);
          horiz.set(nNom, pts);
        }
      }
      return { vert, horiz };
    };

    const s = extrairLinhas(gSirgas, 'SIRGAS2000');
    const c = extrairLinhas(gSad, 'SAD69-classico');
    expect(s.vert.size).toBeGreaterThan(0);
    expect(s.horiz.size).toBeGreaterThan(0);

    const eComum = [...c.vert.keys()].find((e) => s.vert.has(e))!;
    const nComum = [...c.horiz.keys()].find((n) => s.horiz.has(n))!;
    expect(eComum).toBeDefined();
    expect(nComum).toBeDefined();

    // Deslocamento total entre os cruzamentos (E_comum, N_comum) em SIRGAS2000 vs SAD69-classico ≈ 65 m
    const cruzSirgas = utmParaLatLon(eComum, nComum, 23, 'S', ELIPSOIDE_GRS80)!;
    const cruzSadEmSad = utmParaLatLon(eComum, nComum, 23, 'S', ELIPSOIDE_SAD69)!;
    const cruzSadEmSirgas = converterDatum(cruzSadEmSad[0], cruzSadEmSad[1], 'SAD69-classico', 'SIRGAS2000', 0);
    const desvio = distanciaMetros(cruzSirgas, cruzSadEmSirgas);
    expect(desvio).toBeGreaterThan(55);
    expect(desvio).toBeLessThan(75);

    // Também verifica a separação direta entre as polilinhas renderizadas de mesmo E e mesmo N
    const psE = s.vert.get(eComum)![0];
    const pcE = c.vert.get(eComum)![0];
    const psN = s.horiz.get(nComum)![0];
    const pcN = c.horiz.get(nComum)![0];
    const dE = distanciaMetros([SP[0], psE[1]], [SP[0], pcE[1]]);
    const dN = distanciaMetros([psN[0], SP[1]], [pcN[0], SP[1]]);
    expect(Math.hypot(dE, dN)).toBeGreaterThan(55);
    expect(Math.hypot(dE, dN)).toBeLessThan(75);

    renderer.destroy(gSirgas, mapa);
    renderer.destroy(gSad, mapa);
  });

  it('Altitude escala área, extensão, rótulo, comandos (azimute/UTM) e ControleDesenho', () => {
    const h = 1000;
    const k = fatorAltitude(h);
    const quad: GeometriaFeicao = {
      tipo: 'Polygon',
      aneis: [[
        SP,
        ESPACO_GEOGRAFICO.deslocar(SP, 1000, 0),
        ESPACO_GEOGRAFICO.deslocar(SP, 1000, 1000),
        ESPACO_GEOGRAFICO.deslocar(SP, 0, 1000)
      ]]
    };

    const a0 = areaDaGeometria(quad, undefined, 0)!;
    const aH = areaDaGeometria(quad, undefined, h)!;
    expect(aH / a0).toBeCloseTo(k * k, 8);

    const e0 = extensaoDaGeometria(quad, undefined, 0)!;
    const eH = extensaoDaGeometria(quad, undefined, h)!;
    expect(eH / e0).toBeCloseTo(k, 8);

    const feicao = { id: 'q1', camadaId: 'c', geometria: quad, propriedades: {} };
    expect(textoRotulo(feicao, 'area', h)).not.toBe(textoRotulo(feicao, 'area', 0));
    const linha900m: GeometriaFeicao = { tipo: 'LineString', coordenadas: [SP, ESPACO_GEOGRAFICO.deslocar(SP, 900, 0)] };
    const feicaoLinha = { id: 'l1', camadaId: 'c', geometria: linha900m, propriedades: {} };
    expect(textoRotulo(feicaoLinha, 'extensao', h)).not.toBe(textoRotulo(feicaoLinha, 'extensao', 0));

    // executarComando('1000<0') com azimute e altitudeM = 1000
    const cliques: LatLonPar[] = [];
    const desenhoMock = {
      ativo: true,
      ferramenta: 'linha',
      estadoEntrada: () => ({ ancora: SP }),
      camposEntrada: () => [],
      cancelarEntrada: () => undefined,
      definirValores: () => [],
      confirmarValores: () => false,
      concluir: () => undefined,
      desfazerVertice: () => false,
      clicarEm: (p: LatLonPar) => { cliques.push(p); return true; }
    } as any;
    const rPolar = executarComando('1000<0', {
      definirFerramenta: () => ({ ok: true }),
      desenho: () => desenhoMock,
      travaAtual: () => null,
      definirTrava: () => undefined,
      definirMedidas: () => true,
      opcoes: () => ({ convencaoAngulo: 'azimute', altitudeM: h })
    });
    expect(rPolar.ok).toBe(true);
    expect(Math.abs(distanciaMetros(SP, cliques[0], h) - 1000)).toBeLessThan(0.05);

    // executarComando('utm ...') com SAD69-classico e altitudeM = 1000 faz ida-e-volta com textosHudCoordenadas/converterDatum
    const spSad = converterDatum(SP[0], SP[1], 'SIRGAS2000', 'SAD69-classico', h);
    const uSad = latLonParaUtmExato(spSad[0], spSad[1], 23, ELIPSOIDE_SAD69)!;
    const hud = textosHudCoordenadas(SP[0], SP[1], 23, { datum: 'SAD69-classico', altitudeM: h })!;
    expect(hud.utm).toContain(uSad.este.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    const rUtm = executarComando(`utm ${uSad.este.toFixed(3)};${uSad.norte.toFixed(3)} 23S`, {
      definirFerramenta: () => ({ ok: true }),
      desenho: () => desenhoMock,
      travaAtual: () => null,
      definirTrava: () => undefined,
      definirMedidas: () => true,
      opcoes: () => ({ datum: 'SAD69-classico', altitudeM: h })
    });
    expect(rUtm.ok).toBe(true);
    expect(distanciaMetros(SP, cliques[1])).toBeLessThan(0.01);

    // ControleDesenho (medir-distancia e medir-area) com altitudeM: () => 1000
    const el = document.createElement('div');
    Object.defineProperty(el, 'clientWidth', { value: 800 });
    Object.defineProperty(el, 'clientHeight', { value: 600 });
    document.body.appendChild(el);
    const map = L.map(el, { preferCanvas: true, center: SP, zoom: 15 });
    try {
      const medicoes: InfoMedicao[] = [];
      const ctrl = new ControleDesenho({
        map,
        buscarSnap: () => null,
        snapAtivo: () => false,
        aoGeometria: () => undefined,
        aoMedir: (info) => medicoes.push(info),
        aoAmostrar: () => undefined,
        aoDesativar: () => undefined,
        altitudeM: () => h
      });

      const dispararClique = (p: LatLonPar) => {
        map.fire('click', {
          latlng: L.latLng(p[0], p[1]),
          containerPoint: map.latLngToContainerPoint(p),
          originalEvent: { button: 0 }
        });
      };

      const p1 = ESPACO_GEOGRAFICO.deslocar(SP, 1000, 0);
      const p2 = ESPACO_GEOGRAFICO.deslocar(SP, 1000, 1000);
      ctrl.ativar('medir-distancia');
      dispararClique(SP);
      dispararClique(p1);
      dispararClique(p2);
      ctrl.concluir();
      expect(medicoes).toHaveLength(1);
      const lenBase = extensaoDaGeometria({ tipo: 'LineString', coordenadas: [SP, p1, p2] }, undefined, 0)!;
      expect(medicoes[0].comprimentoM).toBeCloseTo(lenBase * k, 4);
      const tri: GeometriaFeicao = { tipo: 'Polygon', aneis: [[SP, p1, p2]] };
      expect(medicoes[0].areaM2!).toBeCloseTo(areaDaGeometria(tri, undefined, 0)! * k * k, 2);
      expect(medicoes[0].perimetroM!).toBeCloseTo(extensaoDaGeometria(tri, undefined, 0)! * k, 4);

      const p3 = ESPACO_GEOGRAFICO.deslocar(SP, 0, 1000);
      ctrl.ativar('medir-area');
      dispararClique(SP);
      dispararClique(p1);
      dispararClique(p2);
      dispararClique(p3);
      ctrl.concluir();
      expect(medicoes).toHaveLength(2);
      expect(medicoes[1].areaM2!).toBeCloseTo(a0 * k * k, 2);
      expect(medicoes[1].perimetroM!).toBeCloseTo(e0 * k, 4);
      ctrl.desativar();
    } finally {
      map.remove();
      el.remove();
    }
  });

  it('Prancha: DPI/zoom 100%, cache da grade por origem, guias inteligentes, rotacionados e origem/escala no painel', async () => {
    await import('../src/components/ui-canvas-prancha');

    // 1. DPI / zoom 100%
    const prancha = document.createElement('ui-canvas-prancha') as any;
    prancha.definirCalibracao({ dpiTela: 144 });
    prancha.definirZoom(100);
    expect(prancha.obterVista().zoom).toBeCloseTo(144 / 25.4, 8);
    expect(prancha.obterVista().zoomPercentual).toBeCloseTo(100, 6);

    // 2. RenderizadorPrancha: alterar origemRegua invalida cache da base e incrementa pinturasBase
    const ctrlRender = new ControladorPrancha({
      emitir: () => false,
      agendar: () => undefined,
      anunciar: () => undefined
    });
    ctrlRender.mostrarGrade = true;
    ctrlRender.vista.redimensionar(800, 600, 1);
    const noopCtx = new Proxy({}, {
      get: (_t, prop) => (prop === 'canvas' ? null : () => undefined),
      set: () => true
    }) as any;
    const mkCanvas = () => ({ width: 0, height: 0, clientWidth: 800, clientHeight: 600 }) as unknown as HTMLCanvasElement;
    const render = new RenderizadorPrancha(
      ctrlRender,
      { viewport: { clientWidth: 800, clientHeight: 600 } as HTMLElement, base: mkCanvas(), sobreposicao: mkCanvas(), reguaH: mkCanvas(), reguaV: mkCanvas() },
      () => () => noopCtx
    );
    render.pintar();
    expect(render.pinturasBase).toBe(1);
    render.pintar();
    expect(render.pinturasBase).toBe(1);
    ctrlRender.definirCalibracao({ origemRegua: [15, 25] });
    render.pintar();
    expect(render.pinturasBase).toBe(2);

    // 3. moverGesto respeita toleranciaGuiasPx
    const criarCtrlGuias = (tolPx: number) => {
      const c = new ControladorPrancha({
        emitir: () => false,
        agendar: () => undefined,
        anunciar: () => undefined
      });
      c.vista.zoom = 1; // 1 px == 1 mm para facilitar verificação exata
      c.snapLigado = true;
      c.guiasInteligentes = true;
      c.toleranciaSnapPx = 1;
      c.toleranciaGuiasPx = tolPx;
      c.doc.definir([
        // Geometria local centrada na origem; transformacao leva o centro à posição na folha:
        // ref: x=100..120, y=50..70 (centro 110, 60) | mov: x=10..30, y=10..30 (centro 20, 20)
        { id: 'ref', geometria: { tipo: 'retangulo', largura: 20, altura: 20 }, transformacao: translacao(110, 60) },
        { id: 'mov', geometria: { tipo: 'retangulo', largura: 20, altura: 20 }, transformacao: translacao(20, 20) }
      ]);
      c.doc.selecionar(['mov']);
      return c;
    };
    const modSemSnap = { shift: false, alt: false, ctrl: false, toque: false };

    const cAmpla = criarCtrlGuias(20);
    const gAmpla = iniciarMover(cAmpla, [20, 20])!;
    // Move borda direita de x=30 até x=85 (15 px antes da borda esquerda de 'ref' em x=100)
    moverGesto(cAmpla, gAmpla, [75, 20], modSemSnap);
    expect(cAmpla.ui.linhasInteligentes.some((l) => l.orientacao === 'vertical')).toBe(true);
    expect(limitesNaFolha(cAmpla.ui.substitutos.get('mov')!)!.x).toBeCloseTo(80, 6);

    const cCurta = criarCtrlGuias(2);
    const gCurta = iniciarMover(cCurta, [20, 20])!;
    // Move borda direita de x=30 até x=95 (5 px antes de x=100, fora da tolerância de 2 px)
    moverGesto(cCurta, gCurta, [85, 20], modSemSnap);
    expect(cCurta.ui.linhasInteligentes.some((l) => l.orientacao === 'vertical')).toBe(false);
    expect(limitesNaFolha(cCurta.ui.substitutos.get('mov')!)!.x).toBeCloseTo(75, 6);

    // 4. Elemento rotacionado 30° (40x20 mm): largura local exata = 50 mm sem cisalhamento
    const rotEl = {
      id: 'rot1',
      geometria: { tipo: 'retangulo', largura: 40, altura: 20 },
      transformacao: rotacao((30 * Math.PI) / 180, [0, 0])
    } as any;
    let salvoRot: any = null;
    const ctrlRot = {
      somenteLeitura: false,
      unidade: 'mm' as const,
      origemMm: () => [0, 0] as [number, number],
      escalaCartografica: 1,
      doc: { elementosSelecionados: () => [rotEl] },
      mapa: () => ({ travado: () => false }),
      recusar: () => undefined,
      aplicarSubstituicoes: (novos: any[]) => { salvoRot = novos[0]; }
    } as any;
    expect(aplicarPropriedade(ctrlRot, 'geometria.largura', 50)).toBe(true);
    const m = salvoRot.transformacao;
    expect(m.a * m.c + m.b * m.d).toBeCloseTo(0, 6);
    const co = caixaOrientada(salvoRot)!;
    const largLocal = Math.hypot(co.quadro.a * (co.max[0] - co.min[0]), co.quadro.b * (co.max[0] - co.min[0]));
    expect(largLocal).toBeCloseTo(50, 6);
    const geomRot = categoriasDePropriedades([salvoRot], 'mm').find((cat) => cat.id === 'geometria')!;
    expect(geomRot.propriedades.find((p) => p.id === 'geometria.largura')!.valor).toBeCloseTo(50, 5);
    expect(geomRot.propriedades.find((p) => p.id === 'geometria.altura')!.valor).toBeCloseTo(20, 5);

    // 5. Painel com origemRegua: [10, 20] e escalaCartografica: 500 em cm (ida e volta fiel)
    // Retângulo canônico cobrindo x=30..70, y=50..70 (centro 50, 60)
    let elAtual = {
      id: 'ret-esc',
      geometria: { tipo: 'retangulo', largura: 40, altura: 20 },
      transformacao: translacao(50, 60)
    } as any;
    const calPainel = { origemMm: [10, 20] as const, escalaCartografica: 500 };
    const cats1 = categoriasDePropriedades([elAtual], 'cm', calPainel).find((cat) => cat.id === 'geometria')!;
    const lerCampo = (cats: typeof cats1, id: string) => cats.propriedades.find((p) => p.id === id)!.valor as number;
    expect(lerCampo(cats1, 'geometria.x')).toBeCloseTo(((30 - 10) * 500) / 10, 5);
    expect(lerCampo(cats1, 'geometria.y')).toBeCloseTo(((50 - 20) * 500) / 10, 5);
    expect(lerCampo(cats1, 'geometria.largura')).toBeCloseTo((40 * 500) / 10, 5);
    expect(lerCampo(cats1, 'geometria.altura')).toBeCloseTo((20 * 500) / 10, 5);

    const ctrlEsc = {
      somenteLeitura: false,
      unidade: 'cm' as const,
      origemMm: () => [10, 20] as [number, number],
      escalaCartografica: 500,
      doc: { elementosSelecionados: () => [elAtual] },
      mapa: () => ({ travado: () => false }),
      recusar: () => undefined,
      aplicarSubstituicoes: (novos: any[]) => { elAtual = novos[0]; }
    } as any;
    expect(aplicarPropriedade(ctrlEsc, 'geometria.x', lerCampo(cats1, 'geometria.x'), 'cm')).toBe(true);
    expect(aplicarPropriedade(ctrlEsc, 'geometria.y', lerCampo(cats1, 'geometria.y'), 'cm')).toBe(true);
    expect(aplicarPropriedade(ctrlEsc, 'geometria.largura', lerCampo(cats1, 'geometria.largura'), 'cm')).toBe(true);
    expect(aplicarPropriedade(ctrlEsc, 'geometria.altura', lerCampo(cats1, 'geometria.altura'), 'cm')).toBe(true);
    const finalLim = limitesNaFolha(elAtual)!;
    expect(finalLim.x).toBeCloseTo(30, 6);
    expect(finalLim.y).toBeCloseTo(50, 6);
    expect(finalLim.largura).toBeCloseTo(40, 6);
    expect(finalLim.altura).toBeCloseTo(20, 6);
  });
});
