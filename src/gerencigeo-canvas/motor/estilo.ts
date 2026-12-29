import type { Feicao } from '../feature_types';
import type { LayerStyleDef } from '../types';
import { statusDe } from '../feature_versoes';
import { resolverHachura, type HachuraResolvida } from './hachura';
import { dashTipoLinha, juncaoCanvas, normalizarTipoLinha, terminacaoCanvas } from './tipos-linha';
import { metrosPorPixel } from './geometria-px';

/*
 * Estilo visual de uma feição, resolvido em valores simples (sem Leaflet). O renderizador Leaflet monta as opções de
 * `L.Path` a partir disto e o renderizador Canvas pinta direto: os dois caminhos concordam por construção.
 */

export const COR_PADRAO = '#38bdf8';
export const COR_SELECAO = '#38bdf8';
const COR_SEGURA = /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([0-9.,%\s\/-]+\)|[a-z]{3,20})$/i;

/** Cores vão para atributos style/canvas; só passam formatos conhecidos (hex, rgb/hsl, nome). */
export function corSegura(cor: string | undefined, padrao: string): string {
  return typeof cor === 'string' && COR_SEGURA.test(cor.trim()) ? cor.trim() : padrao;
}

const numeroFinito = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export interface EstiloVetor {
  /** Cor do traço (contorno). */
  cor: string;
  /** Desenha o traço? (`espessuraContorno: 0` em ponto o desliga). */
  traco: boolean;
  peso: number;
  /** `dashArray` do Leaflet/SVG ("6 4"), ou `undefined` para linha contínua. */
  dash: string | undefined;
  /** Tracejado em metros do mundo ("3 2"); o pintor converte em px a cada zoom. Quando existe, vence `dash`. */
  dashMetros?: string;
  /** Espessura em metros do mundo; o pintor converte em px a cada zoom (`peso` é o reserva). */
  pesoMetros?: number;
  /** Setas de sentido da linha (intervalo entre elas e tamanho, em px de tela). */
  setas?: { intervaloPx: number; tamanhoPx: number };
  /** Px somados à espessura em metros (seleção). */
  pesoExtraPx?: number;
  /** Opacidade do traço, de 0 a 1 (ausente = 1). */
  opacidadeTraco?: number;
  /** Pontas do traço (ausente = `'round'`). */
  terminacao?: CanvasLineCap;
  /** Cantos do traço (ausente = `'round'`). */
  juncao?: CanvasLineJoin;
  /** Deslocamento do tracejado em px (ausente = 0). */
  deslocamentoDash?: number;
  /** Só em áreas. */
  hachura?: HachuraResolvida;
  preencher: boolean;
  corPreenchimento: string;
  opacidadePreenchimento: number;
}

/** Estilo de uma feição vetorial (polígono, círculo, linha ou ponto sem ícone). */
export function estiloVetorDe(f: Feicao, camada: LayerStyleDef, selecionada = false, corSelecao: string = COR_SELECAO): EstiloVetor {
  const e = f.estilo ?? {};
  const cor = corSegura(e.corTraco ?? camada.corPrimaria, COR_PADRAO);
  const tipo = f.geometria.tipo;
  const area = tipo === 'Polygon' || tipo === 'Circle';
  const ponto = tipo === 'Point';
  // ponto sem ícone: o contorno pode ter cor e espessura próprias
  const corContorno = ponto ? corSegura(e.corContorno, '') || cor : cor;
  const pesoContorno = ponto && numeroFinito(e.espessuraContorno) && e.espessuraContorno >= 0 ? e.espessuraContorno : undefined;
  const pesoBase = pesoContorno ?? (numeroFinito(e.espessuraTraco) ? e.espessuraTraco : undefined) ?? (numeroFinito(camada.espessuraLinha) ? camada.espessuraLinha : 2);
  const opacidade = numeroFinito(e.opacidadePreenchimento) ? e.opacidadePreenchimento : area ? 0.2 : 0.85;
  const peso = selecionada ? pesoBase + 2 : pesoBase;
  const terminacao = terminacaoCanvas(e.terminacaoTraco) ?? terminacaoCanvas(camada.terminacaoLinha) ?? 'round';
  const opTraco = numeroFinito(e.opacidadeTraco) ? e.opacidadeTraco : numeroFinito(camada.opacidadeLinha) ? camada.opacidadeLinha : 1;
  const hachura = area ? resolverHachura(e.hachura === undefined ? camada.hachura : e.hachura, cor, corSegura) : null;
  return {
    ...(hachura ? { hachura } : {}),
    cor: selecionada ? corSelecao : corContorno,
    traco: !(pesoContorno === 0 && !selecionada),
    peso,
    dash: dashDe(f, camada, peso, terminacao),
    ...dashMetrosDe(f, camada),
    ...setasDe(e.setasSentido),
    ...(numeroFinito(e.espessuraMetros) && e.espessuraMetros > 0 && !(ponto && pesoContorno !== undefined)
      ? { pesoMetros: e.espessuraMetros, pesoExtraPx: selecionada ? 2 : 0 } : {}),
    // selecionada fica opaca: a seleção precisa aparecer mesmo numa linha quase transparente
    opacidadeTraco: selecionada ? 1 : Math.min(1, Math.max(0, opTraco)),
    terminacao,
    juncao: juncaoCanvas(e.juncaoTraco) ?? juncaoCanvas(camada.juncaoLinha) ?? 'round',
    deslocamentoDash: numeroFinito(e.deslocamentoTracejado) ? e.deslocamentoTracejado : 0,
    preencher: area || ponto,
    corPreenchimento: corSegura(e.corPreenchimento, cor),
    opacidadePreenchimento: selecionada ? Math.min(1, opacidade + 0.18) : opacidade
  };
}

/**
 * Tracejado, do mais específico ao mais geral: `dashArray` da feição, `tipoLinha` da feição, o tracejado de prévia,
 * `dashArray` da camada e `tipoLinha` da camada. `'continua'` na feição força a linha cheia (até na prévia).
 */
function dashDe(f: Feicao, camada: LayerStyleDef, peso: number, terminacao: CanvasLineCap): string | undefined {
  const e = f.estilo ?? {};
  if (e.dashArray) return e.dashArray;
  if (e.tipoLinha !== undefined && e.tipoLinha !== null) {
    const d = dashTipoLinha(e.tipoLinha, peso, e.escalaTipoLinha ?? camada.escalaTipoLinha, terminacao);
    if (d || normalizarTipoLinha(e.tipoLinha) === 'continua') return d;
  }
  if (statusDe(f) === 'previa') return '6 4';
  if (camada.dashArray) return camada.dashArray;
  return dashTipoLinha(camada.tipoLinha, peso, camada.escalaTipoLinha, terminacao);
}

/** Setas de sentido: `true` ou objeto (valores limitados a faixas razoáveis); qualquer outra coisa desliga. */
function setasDe(v: unknown): { setas?: { intervaloPx: number; tamanhoPx: number } } {
  if (v === true) return { setas: { intervaloPx: 90, tamanhoPx: 5 } };
  if (!v || typeof v !== 'object') return {};
  const o = v as { intervaloPx?: unknown; tamanhoPx?: unknown };
  const lim = (x: unknown, padrao: number, min: number, max: number): number => (numeroFinito(x) ? Math.min(max, Math.max(min, x)) : padrao);
  return { setas: { intervaloPx: lim(o.intervaloPx, 90, 20, 1000), tamanhoPx: lim(o.tamanhoPx, 5, 2, 30) } };
}

/** `dashMetros` da feição, ou o da camada quando a feição não define tracejado próprio nem é prévia. */
function dashMetrosDe(f: Feicao, camada: LayerStyleDef): { dashMetros?: string } {
  const e = f.estilo ?? {};
  if (e.dashMetros) return { dashMetros: e.dashMetros };
  const proprio = !!e.dashArray || (e.tipoLinha !== undefined && e.tipoLinha !== null);
  if (camada.dashMetros && !proprio && statusDe(f) !== 'previa') return { dashMetros: camada.dashMetros };
  return {};
}

/**
 * Raio, em px, do círculo de um ponto sem ícone. Com `estilo.tamanhoIconeMaxM` e o zoom da vista, o diâmetro nunca passa
 * desses metros: de longe o ponto encolhe junto com o desenho em vez de cobrir o que está em volta.
 */
export function raioPontoPx(f: Feicao, camada: LayerStyleDef, lat?: number, zoom?: number): number {
  const bruto = f.estilo?.tamanhoIcone ?? camada.tamanhoMarcador ?? 8;
  const raio = (numeroFinito(bruto) && bruto > 0 ? bruto : 8) / 2;
  const tetoM = f.estilo?.tamanhoIconeMaxM;
  if (!numeroFinito(tetoM) || tetoM <= 0 || !numeroFinito(lat) || !numeroFinito(zoom)) return raio;
  const tetoPx = tetoM / 2 / metrosPorPixel(lat, zoom);
  return numeroFinito(tetoPx) && tetoPx >= 0 ? Math.min(raio, tetoPx) : raio;
}

/** Interna estilos iguais: o renderizador agrupa por identidade do objeto (um fill/stroke por estilo). */
export class InternadorEstilos {
  private porChave = new Map<string, EstiloVetor>();

  public interno(e: EstiloVetor): EstiloVetor {
    const k = `${e.cor}|${e.traco ? 1 : 0}|${e.peso}|${e.dash ?? ''}|${e.dashMetros ?? ''}|${e.pesoMetros ?? ''}|${e.setas ? `${e.setas.intervaloPx}/${e.setas.tamanhoPx}` : ''}|${e.pesoExtraPx ?? 0}|${e.opacidadeTraco ?? 1}|${e.terminacao ?? ''}|${e.juncao ?? ''}|${e.deslocamentoDash ?? 0}|` +
      `${e.hachura ? Object.values(e.hachura).join('/') : ''}|${e.preencher ? 1 : 0}|${e.corPreenchimento}|${e.opacidadePreenchimento}`;
    const atual = this.porChave.get(k);
    if (atual) return atual;
    this.porChave.set(k, e);
    return e;
  }

  public limpar(): void {
    this.porChave.clear();
  }
}
