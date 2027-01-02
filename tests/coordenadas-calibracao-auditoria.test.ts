/**
 * Suíte abrangente de regressão e validação pós-auditoria do sistema de coordenadas e calibração
 * (cobre C1–C11, A1–A6, Prancha e calibração unificada em runtime).
 */
import { describe, it, expect } from 'vitest';
import { latLonParaUtmExato, utmParaLatLon, fusoUtmNatural } from '../src/gerencigeo-canvas/espaco/utm';
import {
  ELIPSOIDE_GRS80, sad69ParaSirgas, sirgasParaSad69, converterDatum, geodesicoParaEcef, ecefParaGeodesico
} from '../src/gerencigeo-canvas/espaco/datum';
import { ESPACO_GEOGRAFICO } from '../src/gerencigeo-canvas/espaco/espaco_geografico';
import { espelhamento, rotacao } from '../src/gerencigeo-canvas/espaco/espaco_matriz';
import {
  distanciaMetros, areaMetros2, areaDaGeometria, extensaoDaGeometria, extremosDoCirculoGeografico
} from '../src/gerencigeo-canvas/feature_metricas';
import { offsetParalelo, gerarBuffer, juntarPoligonos, dmsParaDd, ddParaDms } from '../src/gerencigeo-canvas/feature_algoritmos';
import { ladoEDistancia } from '../src/gerencigeo-canvas/feature_offset';
import { offsetElipsoide } from '../src/gerencigeo-canvas/feature_offset_elipsoide';
import { pontosDaBordaDoCirculo } from '../src/gerencigeo-canvas/feature_edicao_ops';
import { gerarPoligonoRegular, gerarEstrela } from '../src/gerencigeo-canvas/feature_formas';
import { parseCoordenada, formatUTM } from '../src/gerencigeo-canvas/espaco/coordenadas';
import { extrairCentroDeWkt } from '../src/gerencigeo-canvas/wkt';
import { paraLatLon, paraXY, sistemaValido } from '../src/gerencigeo-canvas/dxf/sistema';
import { exportarDxf } from '../src/gerencigeo-canvas/dxf/exportar';
import { medidaLinear, medidaAngularTerreno } from '../src/gerencigeo-canvas/cotas/camada_leaflet';
import { rotacaoEmGraus } from '../src/gerencigeo-canvas/prancha/propriedades';
import { exportarSvg } from '../src/gerencigeo-canvas/prancha/exportar_svg';
import { calcularAreaPoligono, calcularComprimentoLinha } from '../src/components/ui-camadas/camadas-metricas';
import { textosHudCoordenadas } from '../src/components/ui-canvas-cad/cad-hud-coordenadas';
import { executarComando } from '../src/components/ui-canvas-cad/cad-comando';
import { categoriasDePropriedades } from '../src/components/ui-canvas-prancha/prancha-painel-propriedades';
import { aplicarPropriedade } from '../src/components/ui-canvas-prancha/prancha-comandos-propriedades';
import { VistaPrancha } from '../src/components/ui-canvas-prancha/prancha-vista';
import { sanearCalibracaoEspacial } from '../src/gerencigeo-canvas/espaco/calibracao';
import { sanearCalibracaoPrancha } from '../src/components/ui-canvas-prancha/prancha-calibracao';
import type { GeometriaFeicao, LatLonPar } from '../src/gerencigeo-canvas/feature_types';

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
