import type { Par } from '../feature_types';
import { nosDaGeometria, passosDaCurva } from '../feature_curvas';
import { gerarBuffer } from '../feature_algoritmos';
import { ESPACO_PLANO } from '../espaco/espaco_plano';
import { aplicar, compor, escala, ehSingular, translacao, type Matriz2D } from '../espaco/espaco_matriz';
import {
  FONTE_PADRAO, contornoNaFolha, fonteSegura, limitesLocais, limitesNaFolha, matrizDoElemento, quebrarLinhasTexto, type ContornoElemento
} from './elemento_geometria';
import { ordenarPorEmpilhamento } from './elemento_consulta';
import { aparenciaDe, type TracoResolvido } from './aparencia_estilo';
import { direcaoNaPonta, geometriaDaPonta, linhasDeHachura } from './pintura_formas';
import type { CamadaPrancha, ElementoGrafico, GradienteElemento } from './tipos';
import { mapaDeCamadas } from './camadas';

/*
 * Plano de pintura (L2, puro): para cada elemento, os caminhos JÁ NA FOLHA (mm) e o estilo resolvido de cada camada da
 * pintura (preenchimento, hachura, traço, pontas, texto). É a fonte única da prancha: o pintor Canvas
 * (`pintura_canvas.ts`, tela e PDF) e a exportação SVG (`exportar_svg.ts`) só executam este plano, sem decidir nada.
 * O plano fica em cache pelo objeto do elemento.
 */

export type ComandoCaminho =
  | { c: 'M'; p: Par }
  | { c: 'L'; p: Par }
  | { c: 'C'; c1: Par; c2: Par; p: Par }
  | { c: 'Z' };

export type Caminho = ComandoCaminho[];

export interface PreenchimentoPlanejado {
  caminho: Caminho;
  regra: 'nonzero' | 'evenodd';
  /** Cor sólida (ou a degradação do gradiente). */
  cor: string;
  opacidade: number;
  /** Gradiente nas coordenadas relativas da caixa; `quadro` leva a caixa unitária [0,1]² para a folha. */
  gradiente?: { def: GradienteElemento; quadro: Matriz2D; opacidadeDegradacao: number };
}

export interface HachuraPlanejada {
  recorte: Caminho;
  regra: 'nonzero' | 'evenodd';
  linhas: Array<[Par, Par]>;
  cor: string;
  largura: number;
  opacidade: number;
}

export interface TracoPlanejado {
  caminho: Caminho;
  cor: string;
  largura: number;
  opacidade: number;
  tracejado: number[];
  terminacao: CanvasLineCap;
  juncao: CanvasLineJoin;
  limitePonta: number;
}

export interface PontaPlanejada {
  caminho: Caminho;
  preenchida: boolean;
  cor: string;
  largura: number;
  opacidade: number;
}

export interface TextoPlanejado {
  linhas: string[];
  /** Corpo em mm (coordenadas locais). */
  tamanho: number;
  fonte: string;
  alinhamento: 'left' | 'center' | 'right';
  cor: string;
  opacidade: number;
  /** Se falso, não preenche (só traço). Padrão `true`. */
  preencher?: boolean;
  /** Traço opcional do contorno do texto. */
  traco?: { cor: string; largura: number; opacidade: number } | null;
  /** Local → folha (a linha de base da primeira linha está em y = 0 local). */
  matriz: Matriz2D;
  entrelinha: number;
}

export interface ImagemPlanejada {
  src: string;
  ajuste: 'conter' | 'cobrir' | 'esticar';
  largura: number;
  altura: number;
  /** Local → folha (caixa centrada em (0, 0) local). */
  matriz: Matriz2D;
  recorte: Caminho;
}

export interface VetorExtraPlanejado {
  caminho: Caminho;
  preenchimento?: { cor: string; opacidade: number; regra?: 'nonzero' | 'evenodd' };
  traco?: { cor: string; largura: number; opacidade: number };
}

export interface ItemPintura {
  id: string;
  opacidade: number;
  preenchimento: PreenchimentoPlanejado | null;
  hachura: HachuraPlanejada | null;
  traco: TracoPlanejado | null;
  pontas: PontaPlanejada[];
  texto: TextoPlanejado | null;
  imagem?: ImagemPlanejada | null;
  vetoresExtras?: VetorExtraPlanejado[];
  textosExtras?: TextoPlanejado[];
  /** Máscara de recorte (o contorno da forma-máscara): tudo do item é pintado só dentro dele. */
  recorte?: { caminho: Caminho; regra: 'nonzero' | 'evenodd' };
  /** Fase 5: nome Canvas/CSS do modo de mesclagem (ausente = normal). Capacidade opcional. */
  mesclagem?: string;
  /** Fase 5: sombra projetada (silhueta vetorial, pintada antes do resto). */
  sombra?: SombraPlanejada;
}

/** Uma parte da silhueta da sombra: área a encher ou linha a traçar (na cor da sombra). */
export interface ParteSombra {
  caminho: Caminho;
  modo: 'encher' | 'tracar';
  regra: 'nonzero' | 'evenodd';
  largura: number;
  tracejado: number[];
  terminacao: CanvasLineCap;
  juncao: CanvasLineJoin;
}

export interface SombraPlanejada {
  /** Deslocamento em mm na folha. */
  dx: number;
  dy: number;
  /** Desvio-padrão do desfoque em mm. */
  desfoque: number;
  cor: string;
  opacidade: number;
  partes: ParteSombra[];
  /** Texto: a sombra é o próprio texto na cor da sombra. */
  texto: TextoPlanejado | null;
}

/** Fonte segura e padrão: definidas em `elemento_geometria.ts` (a caixa do texto mede com elas). */
export { FONTE_PADRAO, fonteSegura };

const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Caminho do contorno: a curva Bézier (passosDaCurva) quando houver, senão a poligonal. */
export function caminhoDoContorno(c: ContornoElemento): Caminho {
  const nos = nosDaGeometria(c);
  const fechado = c.tipo === 'Polygon';
  if (nos) {
    const cam: Caminho = passosDaCurva(nos, fechado).map((p): ComandoCaminho =>
      p.cmd === 'C' ? { c: 'C', c1: p.pts[0], c2: p.pts[1], p: p.pts[2] } : { c: p.cmd, p: p.pts[0] });
    if (fechado) cam.push({ c: 'Z' });
    return cam;
  }
  const trechos = c.tipo === 'Polygon' ? c.aneis : c.partes && c.partes.length > 1 ? c.partes : [c.coordenadas];
  const cam: Caminho = [];
  for (const pts of trechos) {
    if (pts.length === 0) continue;
    cam.push({ c: 'M', p: pts[0] });
    for (let i = 1; i < pts.length; i++) cam.push({ c: 'L', p: pts[i] });
    if (fechado) cam.push({ c: 'Z' });
  }
  return cam;
}

const anelComoCaminho = (anel: Par[]): Caminho =>
  anel.length < 3 ? [] : [{ c: 'M', p: anel[0] }, ...anel.slice(1).map((p): ComandoCaminho => ({ c: 'L', p })), { c: 'Z' }];

/** Contorno deslocado para o traço `dentro`/`fora` (reaproveita o buffer do kit); `null` = fica no centro. */
function caminhoAlinhado(c: ContornoElemento, t: TracoResolvido): Caminho | null {
  if (t.alinhamento === 'centro' || c.tipo !== 'Polygon') return null;
  const d = t.alinhamento === 'fora' ? t.largura / 2 : -t.largura / 2;
  const anel = gerarBuffer({ tipo: 'Polygon', aneis: [c.aneis[0]] }, d, ESPACO_PLANO);
  return anel ? anelComoCaminho(anel) : null;
}

/** Recua a ponta da linha (só em trecho reto) para a seta cobrir o fim do traço. */
function recuar(cam: Caminho, noFim: boolean, recuo: number): void {
  if (!(recuo > 0) || cam.length < 2) return;
  const i = noFim ? cam.length - 1 : 0;
  const viz = noFim ? cam[cam.length - 2] : cam[1];
  const atual = cam[i];
  if (atual.c === 'Z' || viz.c === 'Z' || (noFim ? atual.c !== 'L' : viz.c !== 'L')) return;
  const a = atual.p;
  const b = viz.p;
  const len = Math.hypot(a[0] - b[0], a[1] - b[1]);
  if (len <= recuo * 1.01) return;
  const k = recuo / len;
  cam[i] = { ...atual, p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] } as ComandoCaminho;
}

function quadroDoGradiente(el: ElementoGrafico): Matriz2D | null {
  const l = limitesLocais(el);
  if (!l || !(l.largura > 0) || !(l.altura > 0)) return null;
  const q = compor(escala(l.largura, l.altura), translacao(l.x, l.y), matrizDoElemento(el));
  return ehSingular(q) ? null : q;
}

/** Plano de um elemento, ou `null` se oculto ou degenerado. */
export function planejarElemento(el: ElementoGrafico): ItemPintura | null {
  if (!el || typeof el !== 'object' || el.oculto) return null;
  const contorno = contornoNaFolha(el);
  if (!contorno) return null;
  const ap = aparenciaDe(el);
  const item: ItemPintura = { id: String(el.id), opacidade: ap.opacidade, preenchimento: null, hachura: null, traco: null, pontas: [], texto: null };
  const texto = el.geometria.tipo === 'texto' ? el.geometria : null;

  if (texto) {
    if (ap.preenchimento || ap.traco) {
      const fonte = fonteSegura(texto.fonte);
      const larguraMax = fin(texto.largura) && texto.largura > 0 ? texto.largura : undefined;
      item.texto = {
        linhas: quebrarLinhasTexto(String(texto.texto ?? ''), fonte, texto.tamanho, larguraMax),
        tamanho: texto.tamanho,
        fonte,
        alinhamento: texto.alinhamento === 'centro' ? 'center' : texto.alinhamento === 'direita' ? 'right' : 'left',
        cor: ap.preenchimento?.cor ?? ap.traco?.cor ?? '#000000',
        opacidade: ap.preenchimento?.opacidade ?? 0,
        preencher: !!ap.preenchimento,
        traco: ap.traco ? { cor: ap.traco.cor, largura: ap.traco.largura, opacidade: ap.traco.opacidade } : null,
        matriz: matrizDoElemento(el),
        entrelinha: 1.2
      };
    }
    efeitos(item, ap, contorno);
    return item;
  }

  const caminho = caminhoDoContorno(contorno);
  if (ap.preenchimento && contorno.tipo === 'Polygon') {
    const p = ap.preenchimento;
    item.preenchimento = { caminho, regra: p.regra, cor: p.cor, opacidade: p.opacidade };
    const quadro = p.gradiente ? quadroDoGradiente(el) : null;
    if (p.gradiente && quadro) item.preenchimento.gradiente = { def: p.gradiente.def, quadro, opacidadeDegradacao: p.gradiente.opacidadeDegradacao };
  }

  if (ap.hachura && contorno.tipo === 'Polygon') {
    const h = ap.hachura;
    const l = limitesNaFolha(el);
    if (l) {
      const x1 = l.x + l.largura, y1 = l.y + l.altura;
      const linhas = linhasDeHachura(l.x, l.y, x1, y1, h.angulo, h.espacamento);
      if (h.cruzada) linhas.push(...linhasDeHachura(l.x, l.y, x1, y1, h.angulo + Math.PI / 2, h.espacamento));
      if (linhas.length > 0) {
        item.hachura = { recorte: caminho, regra: ap.preenchimento?.regra ?? 'nonzero', linhas, cor: h.cor, largura: h.largura, opacidade: h.opacidade };
      }
    }
  }

  const t = ap.traco;
  if (t) {
    const camTraco = caminhoAlinhado(contorno, t) ?? caminho.slice();
    if (contorno.tipo === 'LineString') {
      const partes = contorno.partes && contorno.partes.length > 1 ? contorno.partes : [contorno.coordenadas];
      const extremos: Array<[boolean, typeof t.pontaInicio]> = [[false, t.pontaInicio], [true, t.pontaFim]];
      for (const [noFim, ponta] of extremos) {
        if (!ponta) continue;
        const pts = noFim ? partes[partes.length - 1] : partes[0];
        const dir = direcaoNaPonta(pts, noFim);
        const g = dir ? geometriaDaPonta(ponta, noFim ? pts[pts.length - 1] : pts[0], dir, t.largura) : null;
        if (!g) continue;
        if (partes.length === 1) recuar(camTraco, noFim, g.recuo);
        const camPonta: Caminho = [{ c: 'M', p: g.pontos[0] }, ...g.pontos.slice(1).map((p): ComandoCaminho => ({ c: 'L', p }))];
        if (g.fechada) camPonta.push({ c: 'Z' });
        item.pontas.push({ caminho: camPonta, preenchida: g.preenchida, cor: t.cor, largura: t.largura, opacidade: t.opacidade });
      }
    }
    item.traco = {
      caminho: camTraco, cor: t.cor, largura: t.largura, opacidade: t.opacidade, tracejado: t.tracejado,
      terminacao: t.terminacao, juncao: t.juncao, limitePonta: t.limitePonta
    };
  }
  efeitos(item, ap, contorno);
  planejarTecnico(el, item, caminho, ap);
  return item;
}

function caminhoPoligonoTransformado(pts: Par[], m: Matriz2D, fechado = true): Caminho {
  if (pts.length === 0) return [];
  const t = pts.map((p) => aplicar(m, p));
  const cam: Caminho = [{ c: 'M', p: t[0] }];
  for (let i = 1; i < t.length; i++) cam.push({ c: 'L', p: t[i] });
  if (fechado) cam.push({ c: 'Z' });
  return cam;
}

function caminhoRetanguloTransformado(x: number, y: number, w: number, h: number, m: Matriz2D): Caminho {
  return caminhoPoligonoTransformado([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], m, true);
}

function textoNaFolha(
  texto: string,
  x: number,
  y: number,
  tamanho: number,
  alinhamento: 'left' | 'center' | 'right',
  cor: string,
  m: Matriz2D
): TextoPlanejado {
  return {
    linhas: [texto],
    tamanho,
    fonte: FONTE_PADRAO,
    alinhamento,
    cor,
    opacidade: 1,
    preencher: true,
    traco: null,
    matriz: compor(translacao(x, y), m),
    entrelinha: 1.2
  };
}

function planejarTecnico(
  el: ElementoGrafico,
  item: ItemPintura,
  caminho: Caminho,
  ap: ReturnType<typeof aparenciaDe>
): void {
  const g = el.geometria;
  const m = matrizDoElemento(el);
  const corBase = ap.traco?.cor ?? '#111827';
  const espBase = Math.max(0.12, Math.min(ap.traco?.largura ?? 0.25, 0.6));

  if (g.tipo === 'imagem') {
    item.imagem = {
      src: g.src,
      ajuste: g.ajuste ?? 'conter',
      largura: g.largura,
      altura: g.altura,
      matriz: m,
      recorte: caminho
    };
    return;
  }

  if (g.tipo === 'viewport') {
    if (g.src) {
      item.imagem = {
        src: g.src,
        ajuste: 'conter',
        largura: g.largura,
        altura: g.altura,
        matriz: m,
        recorte: caminho
      };
    }
    const textos: TextoPlanejado[] = [];
    const tam = Math.max(1.5, Math.min(3.5, g.altura * 0.08));
    const pad = Math.max(1.2, Math.min(4, g.largura * 0.03));
    const yBase = g.altura / 2 - pad;
    if (g.titulo) textos.push(textoNaFolha(g.titulo, -g.largura / 2 + pad, yBase, tam, 'left', corBase, m));
    if (g.escalaTexto) textos.push(textoNaFolha(g.escalaTexto, g.largura / 2 - pad, yBase, tam, 'right', corBase, m));
    if (textos.length > 0) item.textosExtras = textos;
    return;
  }

  if (g.tipo === 'norte') {
    const vetores: VetorExtraPlanejado[] = [];
    const w = g.largura;
    const h = g.altura;
    const yTop = -h * 0.42;
    const yBot = h * 0.16;
    const rx = Math.min(w * 0.34, (yBot - yTop) * 0.46);
    const yEntalhe = yBot - (yBot - yTop) * 0.22;
    const variante = g.variante ?? 'classica';

    if (variante === 'rosa') {
      const cy = (yTop + yBot) / 2;
      const rOut = Math.min(w * 0.38, (yBot - yTop) * 0.48);
      const rIn = rOut * 0.28;
      const pontas: Par[] = [[0, cy - rOut], [rOut, cy], [0, cy + rOut], [-rOut, cy]];
      const diag: Par[] = [
        [rIn, cy - rIn],
        [rIn, cy + rIn],
        [-rIn, cy + rIn],
        [-rIn, cy - rIn]
      ];
      for (let i = 0; i < 4; i++) {
        const p = pontas[i];
        const dDir = diag[i];
        const dEsq = diag[(i + 3) % 4];
        vetores.push({
          caminho: caminhoPoligonoTransformado([[0, cy], p, dDir], m),
          preenchimento: { cor: corBase, opacidade: 1 },
          traco: { cor: corBase, largura: espBase, opacidade: 1 }
        });
        vetores.push({
          caminho: caminhoPoligonoTransformado([[0, cy], dEsq, p], m),
          preenchimento: { cor: '#ffffff', opacidade: 1 },
          traco: { cor: corBase, largura: espBase, opacidade: 1 }
        });
      }
    } else if (variante === 'seta') {
      vetores.push({
        caminho: caminhoPoligonoTransformado([[0, yTop], [rx, yBot], [0, yEntalhe], [-rx, yBot]], m),
        preenchimento: { cor: corBase, opacidade: 1 },
        traco: { cor: corBase, largura: espBase, opacidade: 1 }
      });
    } else {
      vetores.push({
        caminho: caminhoPoligonoTransformado([[0, yTop], [rx, yBot], [0, yEntalhe]], m),
        preenchimento: { cor: corBase, opacidade: 1 },
        traco: { cor: corBase, largura: espBase, opacidade: 1 }
      });
      vetores.push({
        caminho: caminhoPoligonoTransformado([[0, yTop], [0, yEntalhe], [-rx, yBot]], m),
        preenchimento: { cor: '#ffffff', opacidade: 1 },
        traco: { cor: corBase, largura: espBase, opacidade: 1 }
      });
    }

    const tamN = Math.max(1.5, Math.min(w * 0.4, h * 0.24));
    item.vetoresExtras = vetores;
    item.textosExtras = [textoNaFolha('N', 0, h * 0.42, tamN, 'center', corBase, m)];
    return;
  }

  if (g.tipo === 'escala') {
    const vetores: VetorExtraPlanejado[] = [];
    const textos: TextoPlanejado[] = [];
    const n = Math.min(20, Math.max(1, Math.round(g.divisoes ?? 4)));
    const unidade = g.unidade ?? 'm';
    const x0 = -g.largura * 0.44;
    const barW = g.largura * 0.88;
    const step = barW / n;
    const barH = Math.max(0.8, g.altura * 0.28);
    const yBar = g.altura * 0.04;

    for (let i = 0; i < n; i++) {
      vetores.push({
        caminho: caminhoRetanguloTransformado(x0 + i * step, yBar, step, barH, m),
        preenchimento: { cor: i % 2 === 0 ? corBase : '#ffffff', opacidade: 1 },
        traco: { cor: corBase, largura: Math.min(espBase, 0.2), opacidade: 1 }
      });
    }

    const tam = Math.max(1.2, Math.min(3.5, g.altura * 0.24));
    const yTxt = yBar - Math.max(0.8, tam * 0.4);
    const fmt = (v: number): string => String(Math.round(v * 100) / 100);
    textos.push(textoNaFolha('0', x0, yTxt, tam, 'center', corBase, m));
    if (n >= 2) {
      const passoRotulo = n <= 5 ? 1 : Math.ceil(n / 4);
      for (let i = passoRotulo; i < n; i += passoRotulo) {
        textos.push(textoNaFolha(fmt((g.distanciaTotal * i) / n), x0 + i * step, yTxt, tam, 'center', corBase, m));
      }
    }
    textos.push(textoNaFolha(`${fmt(g.distanciaTotal)}${unidade}`, x0 + barW, yTxt, tam, 'center', corBase, m));
    item.vetoresExtras = vetores;
    item.textosExtras = textos;
    return;
  }

  if (g.tipo === 'tabela') {
    const vetores: VetorExtraPlanejado[] = [];
    const textos: TextoPlanejado[] = [];
    const colunas = g.colunas ?? [];
    const linhas = g.linhas ?? [];
    const temCab = g.cabecalho !== false && colunas.length > 0;
    const numCols = Math.max(1, colunas.length, ...linhas.map((r) => r.length));
    const numLinhas = Math.max(1, (temCab ? 1 : 0) + linhas.length);
    const x0 = -g.largura / 2;
    const y0 = -g.altura / 2;
    const colW = g.largura / numCols;
    const rowH = g.altura / numLinhas;
    const tam = Math.max(1.2, Math.min(3.2, rowH * 0.5));

    if (temCab) {
      vetores.push({
        caminho: caminhoRetanguloTransformado(x0, y0, g.largura, rowH, m),
        preenchimento: { cor: '#f1f5f9', opacidade: 1 }
      });
    }

    for (let r = 1; r < numLinhas; r++) {
      const y = y0 + r * rowH;
      vetores.push({
        caminho: caminhoPoligonoTransformado([[x0, y], [x0 + g.largura, y]], m, false),
        traco: { cor: corBase, largura: Math.min(espBase, 0.2), opacidade: 1 }
      });
    }
    for (let c = 1; c < numCols; c++) {
      const x = x0 + c * colW;
      vetores.push({
        caminho: caminhoPoligonoTransformado([[x, y0], [x, y0 + g.altura]], m, false),
        traco: { cor: corBase, largura: Math.min(espBase, 0.2), opacidade: 1 }
      });
    }

    if (temCab) {
      for (let c = 0; c < colunas.length; c++) {
        const txt = colunas[c];
        if (txt) textos.push(textoNaFolha(txt, x0 + (c + 0.5) * colW, y0 + rowH * 0.5 + tam * 0.35, tam, 'center', corBase, m));
      }
    }
    const offset = temCab ? 1 : 0;
    for (let r = 0; r < linhas.length; r++) {
      const linha = linhas[r] ?? [];
      for (let c = 0; c < linha.length; c++) {
        const txt = linha[c];
        if (txt) textos.push(textoNaFolha(txt, x0 + (c + 0.5) * colW, y0 + (offset + r + 0.5) * rowH + tam * 0.35, tam, 'center', corBase, m));
      }
    }

    if (vetores.length > 0) item.vetoresExtras = vetores;
    if (textos.length > 0) item.textosExtras = textos;
  }
}

/**
 * Silhueta da sombra, numa passada só onde possível (sem sobrepor partes semitransparentes): forma fechada com
 * preenchimento e traço de um anel vira a área do contorno alargado pelo traço (o buffer do kit); com vários anéis, o
 * preenchimento e o traço; só traço ou linha aberta, o traço (e as pontas de seta).
 */
function silhueta(item: ItemPintura, t: TracoResolvido | null, contorno: ContornoElemento): ParteSombra[] {
  const encher = (caminho: Caminho, regra: 'nonzero' | 'evenodd'): ParteSombra =>
    ({ caminho, modo: 'encher', regra, largura: 0, tracejado: [], terminacao: 'butt', juncao: 'miter' });
  const partes: ParteSombra[] = [];
  const area = item.preenchimento ?? (item.hachura ? { caminho: item.hachura.recorte, regra: item.hachura.regra } : null);
  const tr = item.traco;
  if (area && tr && t && contorno.tipo === 'Polygon' && contorno.aneis.length === 1 && t.alinhamento !== 'dentro' && tr.tracejado.length === 0) {
    const anel = gerarBuffer({ tipo: 'Polygon', aneis: [contorno.aneis[0]] }, t.alinhamento === 'fora' ? t.largura : t.largura / 2, ESPACO_PLANO);
    if (anel) return [encher(anelComoCaminho(anel), 'nonzero')];
  }
  if (area) partes.push(encher(area.caminho, area.regra));
  if (tr) partes.push({ caminho: tr.caminho, modo: 'tracar', regra: 'nonzero', largura: tr.largura, tracejado: tr.tracejado, terminacao: tr.terminacao, juncao: tr.juncao });
  for (const p of item.pontas) {
    partes.push(p.preenchida ? encher(p.caminho, 'nonzero') : { caminho: p.caminho, modo: 'tracar', regra: 'nonzero', largura: p.largura, tracejado: [], terminacao: 'butt', juncao: 'miter' });
  }
  return partes;
}

/** Mesclagem e sombra (Fase 5) no item já planejado. */
function efeitos(item: ItemPintura, ap: ReturnType<typeof aparenciaDe>, contorno: ContornoElemento): void {
  if (ap.mesclagem) item.mesclagem = ap.mesclagem;
  const s = ap.sombra;
  if (!s) return;
  const partes = item.texto ? [] : silhueta(item, ap.traco, contorno);
  if (partes.length === 0 && !item.texto) return;
  item.sombra = { dx: s.dx, dy: s.dy, desfoque: s.desfoque, cor: s.cor, opacidade: s.opacidade, partes, texto: item.texto };
}

const cachePlano = new WeakMap<ElementoGrafico, ItemPintura | null>();

/** `planejarElemento` em cache pelo objeto do elemento. */
export function planoDe(el: ElementoGrafico): ItemPintura | null {
  if (!el || typeof el !== 'object') return null;
  if (cachePlano.has(el)) return cachePlano.get(el)!;
  let p: ItemPintura | null = null;
  try {
    p = planejarElemento(el);
  } catch {
    p = null;
  }
  cachePlano.set(el, p);
  return p;
}

/** Planos na ordem de pintura (de trás para a frente), sem ocultos nem degenerados. */
/**
 * Planos na ordem de pintura (de trás para a frente), sem ocultos nem degenerados. Com `camadas`: ordem por camada,
 * camadas ocultas fora e a opacidade da camada multiplicada. Formas-máscara não são pintadas; quem as aponta em
 * `recorteId` ganha o recorte (o contorno da máscara).
 */
export function planejarElementos(elementos: readonly ElementoGrafico[], camadas?: readonly CamadaPrancha[]): ItemPintura[] {
  if (!Array.isArray(elementos)) return [];
  const validos = elementos.filter((e) => e && typeof e === 'object');
  const mapa = mapaDeCamadas(camadas);
  const porId = new Map(validos.map((e) => [e.id, e]));
  const saida: ItemPintura[] = [];
  for (const el of ordenarPorEmpilhamento(validos, mapa)) {
    if (el.mascara || !mapa.visivel(el)) continue;
    const p = planoDe(el);
    if (!p) continue;
    let item = p;
    const opCamada = mapa.opacidade(el);
    if (opCamada < 1) item = { ...item, opacidade: item.opacidade * opCamada };
    const masc = el.recorteId ? porId.get(el.recorteId) : undefined;
    const cm = masc && masc.mascara ? contornoNaFolha(masc) : null;
    if (cm && cm.tipo === 'Polygon') item = { ...item, recorte: { caminho: caminhoDoContorno(cm), regra: cm.aneis.length > 1 ? 'evenodd' : 'nonzero' } };
    saida.push(item);
  }
  return saida;
}

/** Todos os pontos do caminho são finitos? (O pintor descarta o que não for.) */
export const caminhoFinito = (cam: Caminho): boolean =>
  cam.every((k) => k.c === 'Z' || (fin(k.p[0]) && fin(k.p[1]) && (k.c !== 'C' || (fin(k.c1[0]) && fin(k.c1[1]) && fin(k.c2[0]) && fin(k.c2[1])))));
