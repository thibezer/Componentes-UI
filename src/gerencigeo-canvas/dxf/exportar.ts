/* Feições → DXF R12 (AC1009): sem handles nem objetos, abre no AutoCAD, QGIS e similares. */

import { partesDaLinha, type Feicao } from '../feature_types';
import { amostrarCurva } from '../feature_curvas';
import { fusoUtmNatural } from '../espaco/utm';
import { metrosPorGrau } from '../feature_metricas';
import { hexParaAci } from './cores_aci';
import { latLonValido, paraXY, sistemaValido, type XY } from './sistema';
import type { OpcoesExportarDxf, ResultadoExportacaoDxf, SistemaDxf } from './tipos';

type Par = [number, string | number];

const fmt = (n: number): string => String(Number(n.toFixed(9)));

/** Fora do ASCII vira `\U+XXXX` (lido pelo AutoCAD); quebras de linha e controles viram espaço. */
const texto = (s: string): string =>
  s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/[^\u0020-\u007e]/g, (c) => `\\U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`);

/** Nome de camada válido no R12: sem acentos, espaços nem `<>/\":;?*|,='`. */
const nomeCamada = (s: unknown): string =>
  String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9$_\-.]/g, '_').slice(0, 31) || '0';

function primeiraCoordenada(feicoes: readonly Feicao[]): [number, number] | null {
  for (const f of feicoes) {
    const g = f?.geometria;
    if (!g) continue;
    const p = g.tipo === 'LineString' ? g.coordenadas?.[0] : g.tipo === 'Polygon' ? g.aneis?.[0]?.[0] : g.tipo === 'Circle' ? g.centro : g.coordenada;
    if (latLonValido(p)) return p;
  }
  return null;
}

/** Entidades de uma feição; `null` quando algo nela é inválido (a feição inteira fica de fora). */
function entidades(f: Feicao, camada: string, sistema: SistemaDxf, altura: number): Par[] | null {
  const g = f.geometria;
  const aci = hexParaAci(f.estilo?.corTraco);
  const comum = (tipo: string): Par[] => [[0, tipo], [8, camada], ...(aci ? [[62, aci] as Par] : [])];
  const cota = Number(f.propriedades?.elevacao);
  const z = Number.isFinite(cota) ? fmt(cota) : 0;
  const ponto = (p: XY, x = 10): Par[] => [[x, fmt(p[0])], [x + 10, fmt(p[1])], [x + 20, z]];
  const polilinha = (coords: unknown, fechada: boolean): Par[] | null => {
    if (!Array.isArray(coords) || coords.length < (fechada ? 3 : 2)) return null;
    const pontos = coords.map((c) => paraXY(c, sistema));
    if (pontos.some((p) => !p)) return null;
    return [
      ...comum('POLYLINE'), [66, 1], ...ponto([0, 0]), [70, fechada ? 1 : 0],
      ...(pontos as XY[]).flatMap((p): Par[] => [[0, 'VERTEX'], [8, camada], ...ponto(p)]),
      [0, 'SEQEND'], [8, camada]
    ];
  };

  if (g.tipo === 'Point' || g.tipo === 'Text') {
    const p = paraXY(g.coordenada, sistema);
    if (!p) return null;
    if (g.tipo === 'Point') return [...comum('POINT'), ...ponto(p)];
    return [...comum('TEXT'), ...ponto(p), [40, fmt(altura)], [1, texto(String(g.texto ?? ''))]];
  }
  if (g.tipo === 'Circle') {
    const c = paraXY(g.centro, sistema);
    if (!c || !(g.raioMetros > 0) || !Number.isFinite(g.raioMetros)) return null;
    const raio = sistema.tipo === 'geografico' ? g.raioMetros / metrosPorGrau(g.centro[0]).lat : g.raioMetros;
    return [...comum('CIRCLE'), ...ponto(c), [40, fmt(raio)]];
  }
  if (g.tipo !== 'LineString' && g.tipo !== 'Polygon') return null;
  const partes: Array<Par[] | null> = g.tipo === 'LineString'
    ? (g.curva ? [polilinha(amostrarCurva(g.curva), false)] : partesDaLinha(g).map((p) => polilinha(p, false)))
    : g.curva
      ? [polilinha(amostrarCurva(g.curva, true), true)]
      : (Array.isArray(g.aneis) ? g.aneis : []).map((a) => polilinha(a, true));
  return partes.length && partes.every(Boolean) ? (partes as Par[][]).flat() : null;
}

export function exportarDxf(feicoes: readonly Feicao[], opcoes: OpcoesExportarDxf = {}): ResultadoExportacaoDxf {
  const lista = Array.isArray(feicoes) ? (feicoes as Feicao[]) : [];
  let sistema: SistemaDxf | null = sistemaValido(opcoes?.sistema) ? opcoes.sistema! : null;
  if (!sistema) {
    const p = primeiraCoordenada(lista);
    if (p) {
      sistema = Math.abs(p[0]) > 84
        ? { tipo: 'geografico' }
        : { tipo: 'utm', fuso: fusoUtmNatural(p[1]), hemisferio: p[0] < 0 ? 'S' : 'N' };
    }
  }
  const altura = Number.isFinite(opcoes?.alturaTexto) && opcoes.alturaTexto! > 0 ? opcoes.alturaTexto! : sistema?.tipo === 'geografico' ? 0.00001 : 1;

  const camadas = new Map<string, string>(); // camadaId → nome no DXF
  const usados = new Set<string>(['0']);
  const camadaDe = (id: unknown): string => {
    const chave = String(id ?? '');
    let nome = camadas.get(chave);
    if (nome === undefined) {
      const base = nomeCamada(id);
      nome = base;
      for (let i = 2; base !== '0' && usados.has(nome.toUpperCase()); i++) nome = `${base.slice(0, 27)}_${i}`;
      usados.add(nome.toUpperCase());
      camadas.set(chave, nome);
    }
    return nome;
  };

  const corpo: Par[] = [];
  const recusadas: string[] = [];
  let exportadas = 0;
  lista.forEach((f, i) => {
    if (f && typeof f === 'object' && f.excluida) return;
    let pares: Par[] | null = null;
    try {
      if (sistema && f?.geometria) pares = entidades(f, camadaDe(f.camadaId), sistema, altura);
    } catch {
      pares = null; // geometria malformada
    }
    if (!pares) { recusadas.push(String(f?.id ?? `#${i}`)); return; }
    for (const par of pares) corpo.push(par);
    exportadas++;
  });

  const nomes = ['0', ...[...camadas.values()].filter((n) => n !== '0')];
  const inicio: Par[] = [
    [0, 'SECTION'], [2, 'HEADER'], [9, '$ACADVER'], [1, 'AC1009'], [9, '$INSUNITS'], [70, sistema?.tipo === 'geografico' ? 0 : 6], [0, 'ENDSEC'],
    [0, 'SECTION'], [2, 'TABLES'],
    [0, 'TABLE'], [2, 'LTYPE'], [70, 1], [0, 'LTYPE'], [2, 'CONTINUOUS'], [70, 0], [3, 'Solid line'], [72, 65], [73, 0], [40, 0], [0, 'ENDTAB'],
    [0, 'TABLE'], [2, 'LAYER'], [70, nomes.length],
    ...nomes.flatMap((n): Par[] => [[0, 'LAYER'], [2, n], [70, 0], [62, 7], [6, 'CONTINUOUS']]),
    [0, 'ENDTAB'], [0, 'ENDSEC'],
    [0, 'SECTION'], [2, 'ENTITIES']
  ];
  const linhas: string[] = [];
  for (const grupo of [inicio, corpo, [[0, 'ENDSEC'], [0, 'EOF']] as Par[]]) {
    for (const [c, v] of grupo) linhas.push(String(c), String(v));
  }
  return { texto: linhas.join('\r\n') + '\r\n', sistema, exportadas, recusadas };
}
