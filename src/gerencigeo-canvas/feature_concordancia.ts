/*
 * Concordância (fillet) e chanfro (L2, puro), no plano local em metros do espaço. Valem para o canto entre duas linhas
 * simples ou entre dois lados vizinhos da mesma linha/polígono (sem furo). O arco é uma curva de Bézier (`curva`), e as
 * curvas que a feição já tem ficam; só os dois lados do canto precisam ser retos. Entrada inválida devolve o motivo; nada lança.
 */

import { amostrarCurva, nosDaGeometria, pontoDaCubica, temAlcas } from './feature_curvas';
import { criarLinha, ehMultilinha, type GeometriaFeicao, type LatLonPar, type NoCurva } from './feature_types';
import type { Espaco, PlanoLocal, XY } from './espaco/espaco_tipos';
import { ESPACO_GEOGRAFICO } from './espaco/espaco_geografico';

/** Concordância com arco de `raio` metros, ou chanfro cortando `d1`/`d2` metros de cada lado. Zero só fecha o canto. */
export type Canto = { tipo: 'concordar'; raio: number } | { tipo: 'chanfrar'; d1: number; d2: number };

export type MotivoCanto = 'geometria-invalida' | 'parametro-invalido' | 'paralelas' | 'nao-cabe' | 'lados-nao-vizinhos' | 'lado-curvo';

export type ResultadoCanto =
  /** `a` substitui a primeira; `b` (só entre duas feições) a segunda; `ligacao` é o arco/chanfro a criar. */
  | { ok: true; a: GeometriaFeicao; b?: GeometriaFeicao; ligacao?: GeometriaFeicao }
  | { ok: false; motivo: MotivoCanto };

interface Traco { nos: NoCurva[]; fechado: boolean }
interface Lado { i: number; ini: XY; fim: XY; s: number; curvo: boolean }
interface NoXY { ponto: XY; entrada?: XY; saida?: XY; modo?: NoCurva['modo'] }

const EPS = 1e-6; // m
const par = (p: unknown): p is LatLonPar => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const falha = (motivo: MotivoCanto): ResultadoCanto => ({ ok: false, motivo });
const menos = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]];
const soma = (a: XY, u: XY, k: number): XY => [a[0] + u[0] * k, a[1] + u[1] * k];
const escalar = (a: XY, b: XY): number => a[0] * b[0] + a[1] * b[1];
const vetorial = (a: XY, b: XY): number => a[0] * b[1] - a[1] * b[0];
const unitario = (v: XY): XY | null => {
  const n = Math.hypot(v[0], v[1]);
  return n > EPS ? [v[0] / n, v[1] / n] : null;
};

function tracoDe(g: GeometriaFeicao): Traco | null {
  const simples = (g?.tipo === 'LineString' && !ehMultilinha(g)) || (g?.tipo === 'Polygon' && g.aneis.length === 1);
  if (!simples) return null;
  const fechado = g.tipo === 'Polygon';
  const nos = nosDaGeometria(g) ?? (g.tipo === 'LineString' ? g.coordenadas : (g as { aneis: LatLonPar[][] }).aneis[0]).map((ponto): NoCurva => ({ ponto }));
  return nos.length >= (fechado ? 3 : 2) ? { nos, fechado } : null;
}

/** Lado do traço mais próximo do clique; `s` é a posição do clique ao longo dele (0 a 1). */
function ladoEm(t: Traco, plano: PlanoLocal, clique: XY): Lado | null {
  const n = t.nos.length;
  let melhor: Lado | null = null;
  let menor = Infinity;
  const distancia = (a: XY, b: XY): { s: number; dist: number } => {
    const d = menos(b, a);
    const q = escalar(d, d);
    const s = q > 0 ? Math.max(0, Math.min(1, escalar(menos(clique, a), d) / q)) : 0;
    return { s, dist: Math.hypot(...menos(soma(a, d, s), clique)) };
  };
  for (let i = 0; i < (t.fechado ? n : n - 1); i++) {
    const [a, b] = [t.nos[i], t.nos[(i + 1) % n]];
    const [ini, fim] = [plano.paraXY(a.ponto), plano.paraXY(b.ponto)];
    if (!(Math.hypot(...menos(fim, ini)) > EPS)) continue;
    const curvo = !!(a.saida || b.entrada);
    let { s, dist } = distancia(ini, fim);
    if (curvo) {
      // mede sobre a curva, não sobre a corda
      const pontos = Array.from({ length: 17 }, (_, k) => plano.paraXY(pontoDaCubica(a.ponto, a.saida ?? a.ponto, b.entrada ?? b.ponto, b.ponto, k / 16)));
      dist = Math.min(...pontos.slice(1).map((p, k) => distancia(pontos[k], p).dist));
    }
    if (dist < menor) { menor = dist; melhor = { i, ini, fim, s, curvo }; }
  }
  return melhor;
}

/** Nós do arco/chanfro entre as direções `u` e `v` que saem do canto `x`, e quanto cada lado perde. */
function ligar(x: XY, u: XY, v: XY, canto: Canto): { corte1: number; corte2: number; nos: NoXY[] } | MotivoCanto {
  const angulo = Math.acos(Math.max(-1, Math.min(1, escalar(u, v))));
  if (angulo < 1e-4 || Math.PI - angulo < 1e-4) return 'paralelas';
  if (canto.tipo === 'chanfrar') {
    const { d1, d2 } = canto;
    if (!(d1 >= 0 && d2 >= 0 && Number.isFinite(d1) && Number.isFinite(d2))) return 'parametro-invalido';
    return { corte1: d1, corte2: d2, nos: (d1 < EPS && d2 < EPS ? [x] : [soma(x, u, d1), soma(x, v, d2)]).map((ponto) => ({ ponto })) };
  }
  const { raio } = canto;
  if (!(raio >= 0 && Number.isFinite(raio))) return 'parametro-invalido';
  if (raio < EPS) return { corte1: 0, corte2: 0, nos: [{ ponto: x }] };
  const corte = raio / Math.tan(angulo / 2);
  const bissetriz = unitario([u[0] + v[0], u[1] + v[1]])!;
  const centro = soma(x, bissetriz, raio / Math.sin(angulo / 2));
  const [t1, t2] = [soma(x, u, corte), soma(x, v, corte)];
  const inicio = Math.atan2(t1[1] - centro[1], t1[0] - centro[0]);
  const [r1, r2] = [menos(t1, centro), menos(t2, centro)];
  const giro = Math.atan2(vetorial(r1, r2), escalar(r1, r2));
  // uma cúbica por até 90°: o desvio do círculo fica abaixo de 0,03% do raio
  const n = Math.max(1, Math.ceil(Math.abs(giro) / (Math.PI / 2) - 1e-9));
  const passo = giro / n;
  const alca = (4 / 3) * Math.tan(passo / 4) * raio; // com o sinal do giro
  const nos = Array.from({ length: n + 1 }, (_, k): NoXY => {
    const a = inicio + passo * k;
    const ponto: XY = k === 0 ? t1 : k === n ? t2 : [centro[0] + raio * Math.cos(a), centro[1] + raio * Math.sin(a)];
    const tangente: XY = [-Math.sin(a), Math.cos(a)];
    return {
      ponto,
      ...(k > 0 ? { entrada: soma(ponto, tangente, -alca) } : {}),
      ...(k < n ? { saida: soma(ponto, tangente, alca) } : {}),
      // nas pontas, `livre`: editar a alça não entorta o lado reto
      modo: k === 0 || k === n ? 'livre' : 'simetrico'
    };
  });
  return { corte1: corte, corte2: corte, nos };
}

const paraMundo = (plano: PlanoLocal, n: NoXY): NoCurva => ({
  ponto: plano.deXY(n.ponto),
  ...(n.entrada ? { entrada: plano.deXY(n.entrada) } : {}),
  ...(n.saida ? { saida: plano.deXY(n.saida) } : {}),
  ...(n.modo && (n.entrada || n.saida) ? { modo: n.modo } : {})
});

const coincidem = (a: NoCurva, b: NoCurva, plano: PlanoLocal): boolean =>
  Math.hypot(...menos(plano.paraXY(a.ponto), plano.paraXY(b.ponto))) <= 1e-4;

/** Nós repetidos viram um: fica a alça de chegada do primeiro e a de saída do segundo. */
function fundir(a: NoCurva, b: NoCurva): NoCurva {
  const entrada = a.entrada ?? b.entrada;
  const saida = b.saida ?? a.saida;
  return { ponto: a.ponto, ...(entrada ? { entrada } : {}), ...(saida ? { saida } : {}), ...(entrada || saida ? { modo: 'livre' as const } : {}) };
}

function semRepetir(nos: readonly NoCurva[], plano: PlanoLocal, fechado = false): NoCurva[] {
  const limpos: NoCurva[] = [];
  for (const n of nos) {
    const ultimo = limpos[limpos.length - 1];
    if (ultimo && coincidem(ultimo, n, plano)) limpos[limpos.length - 1] = fundir(ultimo, n);
    else limpos.push(n);
  }
  if (fechado && limpos.length > 1 && coincidem(limpos[limpos.length - 1], limpos[0], plano)) {
    limpos[0] = fundir(limpos.pop()!, limpos[0]);
  }
  return limpos;
}

/** Geometria a partir dos nós: com alças, a curva é a fonte e os vértices são amostrados dela. */
function geometriaDe(nos: NoCurva[], fechado: boolean): GeometriaFeicao | null {
  const curva = temAlcas(nos) ? { curva: nos } : null;
  const pontos = curva ? amostrarCurva(nos, fechado) : nos.map((n) => n.ponto);
  if (pontos.length < (fechado ? 3 : 2)) return null;
  return fechado ? { tipo: 'Polygon', aneis: [pontos], ...curva } : { ...criarLinha([pontos]), ...curva } as GeometriaFeicao;
}

/**
 * Faz o canto entre o lado clicado de `ga` e o lado clicado de `gb`. Com `gb === null`, os dois cliques são em `ga`
 * (lados vizinhos). Entre duas feições, fica de cada linha o pedaço clicado, aparado ou prolongado até o canto.
 */
export function fazerCanto(
  ga: GeometriaFeicao, cliqueA: LatLonPar, gb: GeometriaFeicao | null, cliqueB: LatLonPar, canto: Canto,
  espaco: Espaco = ESPACO_GEOGRAFICO
): ResultadoCanto {
  if (!canto || (canto.tipo !== 'concordar' && canto.tipo !== 'chanfrar')) return falha('parametro-invalido');
  const ta = tracoDe(ga);
  const tb = gb ? tracoDe(gb) : ta;
  if (!ta || !tb || !par(cliqueA) || !par(cliqueB)) return falha('geometria-invalida');
  const plano = espaco.planoLocal(cliqueA);
  const a = ladoEm(ta, plano, plano.paraXY(cliqueA));
  const b = ladoEm(tb, plano, plano.paraXY(cliqueB));
  if (!a || !b) return falha('geometria-invalida');
  return gb ? entreDuas(plano, ta, a, tb, b, canto) : naMesma(plano, ta, a, b, canto);
}

/** Canto num vértice da própria linha/polígono: o vértice sai e entra a ligação. */
function naMesma(plano: PlanoLocal, t: Traco, a: Lado, b: Lado, canto: Canto): ResultadoCanto {
  const n = t.nos.length;
  const lados = t.fechado ? n : n - 1;
  const segue = (p: Lado, q: Lado) => (t.fechado ? (p.i + 1) % lados === q.i : p.i + 1 === q.i);
  const [antes, depois] = segue(a, b) ? [a, b] : [b, a];
  if (!segue(antes, depois)) return falha('lados-nao-vizinhos');
  if (a.curvo || b.curvo) return falha('lado-curvo');
  const x = depois.ini;
  const u = unitario(menos(antes.ini, x))!;
  const v = unitario(menos(depois.fim, x))!;
  // `d1`/`d2` seguem a ordem dos cliques, não a do traço
  const invertido = antes !== a;
  const r = ligar(x, invertido ? v : u, invertido ? u : v, canto);
  if (typeof r === 'string') return falha(r);
  const [corteAntes, corteDepois] = invertido ? [r.corte2, r.corte1] : [r.corte1, r.corte2];
  if (corteAntes > Math.hypot(...menos(antes.ini, x)) + EPS || corteDepois > Math.hypot(...menos(depois.fim, x)) + EPS) return falha('nao-cabe');
  // na ordem contrária à dos cliques, o arco é percorrido ao avesso (alças trocadas)
  const meio = (invertido ? [...r.nos].reverse().map((no) => ({ ...no, entrada: no.saida, saida: no.entrada })) : r.nos).map((no) => paraMundo(plano, no));
  const nos = [...t.nos];
  nos.splice(depois.i, 1, ...meio);
  const g = geometriaDe(semRepetir(nos, plano, t.fechado), t.fechado);
  return g ? { ok: true, a: g } : falha('nao-cabe');
}

/** Fica do lado clicado de `l` até `corte` metros antes do canto `x`. */
function aparado(plano: PlanoLocal, t: Traco, l: Lado, x: XY, corte: number): { u: XY; montar: (ponta: XY) => GeometriaFeicao | null } | MotivoCanto {
  if (l.curvo) return 'lado-curvo';
  const d = menos(l.fim, l.ini);
  const posX = escalar(menos(x, l.ini), d) / escalar(d, d);
  const guardaInicio = l.s < posX; // o clique está antes do canto: fica o começo do lado
  const u = unitario(guardaInicio ? [-d[0], -d[1]] : d)!;
  // prolongar só a ponta da linha; no meio dela, os vértices seguintes seriam apagados
  if ((posX > 1 + 1e-9 && l.i !== t.nos.length - 2) || (posX < -1e-9 && l.i !== 0)) return 'nao-cabe';
  const sobra = escalar(menos(guardaInicio ? l.ini : l.fim, x), u);
  if (corte > sobra + EPS) return 'nao-cabe';
  return {
    u,
    montar: (ponta) => {
      const p: NoCurva = { ponto: plano.deXY(ponta) };
      return geometriaDe(semRepetir(guardaInicio ? [...t.nos.slice(0, l.i + 1), p] : [p, ...t.nos.slice(l.i + 1)], plano), false);
    }
  };
}

function entreDuas(plano: PlanoLocal, ta: Traco, a: Lado, tb: Traco, b: Lado, canto: Canto): ResultadoCanto {
  if (ta.fechado || tb.fechado) return falha('geometria-invalida');
  const da = menos(a.fim, a.ini);
  const db = menos(b.fim, b.ini);
  const den = vetorial(da, db);
  if (!(Math.abs(den) > 1e-9 * Math.hypot(...da) * Math.hypot(...db))) return falha('paralelas');
  const x = soma(a.ini, da, vetorial(menos(b.ini, a.ini), db) / den);
  const primeiroA = aparado(plano, ta, a, x, 0);
  const primeiroB = aparado(plano, tb, b, x, 0);
  if (typeof primeiroA === 'string') return falha(primeiroA);
  if (typeof primeiroB === 'string') return falha(primeiroB);
  const r = ligar(x, primeiroA.u, primeiroB.u, canto);
  if (typeof r === 'string') return falha(r);
  const ca = aparado(plano, ta, a, x, r.corte1);
  const cb = aparado(plano, tb, b, x, r.corte2);
  if (typeof ca === 'string') return falha(ca);
  if (typeof cb === 'string') return falha(cb);
  const ga = ca.montar(r.nos[0].ponto);
  const gb = cb.montar(r.nos[r.nos.length - 1].ponto);
  // a medida que consome a linha inteira deixaria um ponto só
  if (!ga || !gb) return falha('nao-cabe');
  return {
    ok: true,
    a: ga,
    b: gb,
    ...(r.nos.length > 1 ? { ligacao: geometriaDe(r.nos.map((no) => paraMundo(plano, no)), false)! } : {})
  };
}
