/*
 * Traçado da cota num plano de tela (x para a direita, y para baixo, mesma unidade do estilo já convertido).
 * L2, puro: quem desenha projeta os pontos antes e desprojeta o resultado.
 */

import type { EstiloCota, TipoCota } from './tipos';

export interface XY { x: number; y: number }

export interface TracadoCota {
  /** Linhas de chamada, linha (ou arco) de cota e traços de seta. */
  linhas: XY[][];
  /** Setas cheias. */
  setas: XY[][];
  /** Centros das marcas em ponto (raio = metade do tamanho da seta). */
  pontos: XY[];
  texto: { x: number; y: number; anguloGraus: number };
  /** Ângulo medido (só na angular). */
  graus?: number;
}

const soma = (a: XY, b: XY, k = 1): XY => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const menos = (a: XY, b: XY): XY => ({ x: a.x - b.x, y: a.y - b.y });
const escalar = (a: XY, b: XY): number => a.x * b.x + a.y * b.y;
const norma = (a: XY): number => Math.hypot(a.x, a.y);
const unitario = (a: XY): XY => {
  const n = norma(a);
  return n > 0 ? { x: a.x / n, y: a.y / n } : { x: 0, y: 0 };
};

/** Ângulo de leitura do texto: nunca de cabeça para baixo (vertical lê de baixo para cima). */
function anguloLegivel(d: XY): number {
  let a = (Math.atan2(d.y, d.x) * 180) / Math.PI;
  if (a >= 90 - 1e-9) a -= 180;
  else if (a < -90 - 1e-9) a += 180;
  return a;
}

/** "Para cima" no referencial do texto girado. */
function acimaDoTexto(anguloGraus: number): XY {
  const a = (anguloGraus * Math.PI) / 180;
  return { x: Math.sin(a), y: -Math.cos(a) };
}

/** Marca na ponta `p`; `dentro` aponta da ponta para o corpo da seta. */
function marcar(t: TracadoCota, p: XY, dentro: XY, e: EstiloCota): void {
  const s = e.tamanhoSeta;
  const n = { x: -dentro.y, y: dentro.x };
  if (e.tipoSeta === 'seta') t.setas.push([p, soma(soma(p, dentro, s), n, s / 6), soma(soma(p, dentro, s), n, -s / 6)]);
  else if (e.tipoSeta === 'ponto') t.pontos.push(p);
  else if (e.tipoSeta === 'traco') {
    const d = unitario(soma(dentro, n));
    t.linhas.push([soma(p, d, -s / 2), soma(p, d, s / 2)]);
  }
}

/** Largura aproximada do texto (sem medir na tela). */
export const larguraTexto = (texto: string, altura: number): number => texto.length * altura * 0.6;

/**
 * Cota alinhada, horizontal ou vertical. `null` se os pontos coincidem na direção medida.
 * `larguraDoTexto` decide se as setas cabem entre as chamadas e o vão do texto `centro`.
 */
export function tracarLinear(
  tipo: Exclude<TipoCota, 'angular'>, p1: XY, p2: XY, posicao: XY, e: EstiloCota, larguraDoTexto = 0
): TracadoCota | null {
  const u = tipo === 'horizontal' ? { x: 1, y: 0 } : tipo === 'vertical' ? { x: 0, y: 1 } : unitario(menos(p2, p1));
  if (norma(u) === 0 || Math.abs(escalar(menos(p2, p1), u)) < 1e-9) return null;
  const n = { x: -u.y, y: u.x };
  const altura2 = escalar(menos(p2, p1), n);
  let d = escalar(menos(posicao, p1), n);
  if (e.distancia !== null) {
    const lado = d < 0 ? -1 : 1;
    d = (lado > 0 ? Math.max(0, altura2) : Math.min(0, altura2)) + lado * e.distancia;
  }
  const t: TracadoCota = { linhas: [], setas: [], pontos: [], texto: { x: 0, y: 0, anguloGraus: 0 } };
  const pes = [p1, p2].map((p) => {
    const pe = soma(p, n, d - escalar(menos(p, p1), n));
    const sentido = unitario(menos(pe, p));
    if (norma(menos(pe, p)) > e.folgaChamada) t.linhas.push([soma(p, sentido, e.folgaChamada), soma(pe, sentido, e.sobraChamada)]);
    return pe;
  });
  const [a, b] = pes;
  const comprimento = norma(menos(b, a));
  const ao = unitario(menos(b, a));
  const cabe = comprimento >= 2.5 * e.tamanhoSeta;
  marcar(t, a, cabe ? ao : soma({ x: 0, y: 0 }, ao, -1), e);
  marcar(t, b, cabe ? soma({ x: 0, y: 0 }, ao, -1) : ao, e);
  if (!cabe) t.linhas.push([soma(a, ao, -2 * e.tamanhoSeta), a], [b, soma(b, ao, 2 * e.tamanhoSeta)]);

  const meio = soma(a, ao, comprimento / 2);
  const anguloGraus = anguloLegivel(ao);
  const vao = larguraDoTexto + 2 * e.afastamentoTexto;
  if (e.posicaoTexto === 'centro' && vao < comprimento) {
    t.linhas.push([a, soma(meio, ao, -vao / 2)], [soma(meio, ao, vao / 2), b]);
    t.texto = { ...meio, anguloGraus };
  } else {
    t.linhas.push([a, b]);
    const sobe = e.posicaoTexto === 'centro' ? 0 : e.afastamentoTexto + e.alturaTexto / 2;
    t.texto = { ...soma(meio, acimaDoTexto(anguloGraus), sobe), anguloGraus };
  }
  return t;
}

const VOLTA = 2 * Math.PI;
const positivo = (a: number): number => ((a % VOLTA) + VOLTA) % VOLTA;

/** Cota angular: o arco passa por `posicao` e mede o setor (entre os dois lados) onde ela está. */
export function tracarAngular(vertice: XY, p1: XY, p2: XY, posicao: XY, e: EstiloCota): TracadoCota | null {
  const lados = [menos(p1, vertice), menos(p2, vertice)];
  const raio = e.distancia ?? norma(menos(posicao, vertice));
  if (norma(lados[0]) === 0 || norma(lados[1]) === 0 || !(raio > 0)) return null;
  const [a1, a2] = lados.map((l) => Math.atan2(l.y, l.x));
  const onde = Math.atan2(posicao.y - vertice.y, posicao.x - vertice.x);
  let inicio = a1;
  let arco = positivo(a2 - a1);
  if (positivo(onde - a1) > arco) {
    inicio = a2;
    arco = VOLTA - arco;
  }
  if (arco < 1e-9) return null;
  const em = (a: number, r: number): XY => ({ x: vertice.x + Math.cos(a) * r, y: vertice.y + Math.sin(a) * r });
  const t: TracadoCota = { linhas: [], setas: [], pontos: [], texto: { x: 0, y: 0, anguloGraus: 0 }, graus: (arco * 180) / Math.PI };
  for (const l of lados) {
    const alcance = norma(l) + e.folgaChamada;
    const ang = Math.atan2(l.y, l.x);
    if (raio > alcance) t.linhas.push([em(ang, alcance), em(ang, raio + e.sobraChamada)]);
  }
  const passos = Math.max(2, Math.ceil(arco / (Math.PI / 60)));
  t.linhas.push(Array.from({ length: passos + 1 }, (_, i) => em(inicio + (arco * i) / passos, raio)));
  const fim = inicio + arco;
  marcar(t, em(inicio, raio), { x: -Math.sin(inicio), y: Math.cos(inicio) }, e);
  marcar(t, em(fim, raio), { x: Math.sin(fim), y: -Math.cos(fim) }, e);
  const meio = inicio + arco / 2;
  const fora = e.posicaoTexto === 'centro' ? 0 : e.afastamentoTexto + e.alturaTexto / 2;
  t.texto = { ...em(meio, raio + fora), anguloGraus: anguloLegivel({ x: -Math.sin(meio), y: Math.cos(meio) }) };
  return t;
}
