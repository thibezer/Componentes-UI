/*
 * Avaliação da definição (L2, puro): (definição + guia + valores dos parâmetros + transformação) → membros gerados.
 * É determinística (sem relógio nem aleatório na geometria) e NUNCA lança: qualquer falha vira `{ ok: false, motivo }` e o
 * chamador deixa o bloco como está. O prazo é cooperativo: JavaScript síncrono não é interrompível, então ele é conferido
 * entre as ações e a cada lote de itens.
 */
import type { GeometriaFeicao, Par } from '../feature_types';
import { ESPACO_GEOGRAFICO } from '../espaco/espaco_geografico';
import type { Espaco } from '../espaco/espaco_tipos';
import { aplicar, aplicarVetor, compor, emTornoDe, escala, espelhamento, inverter, rotacao, translacao, type Matriz2D } from '../espaco/espaco_matriz';
import { dividirPoligonoComLinha, offsetParalelo } from '../feature_algoritmos';
import { faixaDeLinha } from './corredor';
import { sanearParametros } from './esquema';
import { avaliarExpr, interpolarTexto } from './formula';
import { direcaoMaiorLado, variaveisDaGuia } from './medidas';
import { metrosPorUnidade } from './unidade';
import { fatorDaMatriz, localParaMapa, mapaParaLocal, mapearGeometria, matrizDaInstancia, rotacaoDaInstancia } from './transformacao';
import type {
  AcaoBloco, DefinicaoBloco, ElementoBloco, EntradaAvaliacao, Expr, MembroGerado, MotivoErroBloco, OpcoesAvaliacao, ResultadoAvaliacao,
  ValorParametro
} from './tipos';

export const MAX_MEMBROS_PADRAO = 5000;
export const PRAZO_MS_PADRAO = 2000;
const GRAU = Math.PI / 180;
const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

class FalhaBloco extends Error {
  constructor(public readonly motivo: MotivoErroBloco, public readonly detalhe: string) {
    super(detalhe);
  }
}

/** Um objeto em andamento: geometria em metros no referencial local do mapa (origem = 1ª coordenada da guia). */
interface Item {
  chave: string;
  geo: GeometriaFeicao;
}

const pad = (k: number, maximo: number): string => String(k).padStart(Math.max(2, String(maximo).length), '0');

function vertices(g: GeometriaFeicao): Par[] {
  switch (g.tipo) {
    case 'Point': case 'Text': return [g.coordenada];
    case 'Circle': return [g.centro];
    case 'LineString': return g.coordenadas;
    case 'Polygon': return g.aneis.flat();
  }
}

/** A guia bate com o tipo da definição e tem coordenadas finitas? `null` se não. */
function guiaValida(def: DefinicaoBloco, g: GeometriaFeicao | undefined): GeometriaFeicao | null {
  if (!g || typeof g !== 'object') return null;
  const ok = (ps: Par[], min: number): boolean => ps.length >= min && ps.every((p) => Array.isArray(p) && fin(p[0]) && fin(p[1]));
  if (def.guia === 'ponto') return g.tipo === 'Point' && ok([g.coordenada], 1) ? g : null;
  if (def.guia === 'linha') return g.tipo === 'LineString' && ok(g.coordenadas, 2) ? { tipo: 'LineString', coordenadas: g.coordenadas } : null;
  return g.tipo === 'Polygon' && g.aneis.length >= 1 && ok(g.aneis[0], 3) && g.aneis.every((a) => ok(a, 3)) ? g : null;
}

function areaAnel(a: Par[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const [x1, y1] = a[i];
    const [x2, y2] = a[(i + 1) % a.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

function saidaValida(g: GeometriaFeicao): boolean {
  if (!vertices(g).every((p) => fin(p[0]) && fin(p[1]))) return false;
  switch (g.tipo) {
    case 'Circle': return fin(g.raioMetros) && g.raioMetros > 0;
    case 'LineString': return g.coordenadas.length >= 2;
    case 'Polygon': return g.aneis.length >= 1 && g.aneis.every((a) => a.length >= 3);
    default: return true;
  }
}

class Execucao {
  readonly itens = new Map<string, Item[]>();
  readonly avisos: string[] = [];
  private contador = 0;
  private readonly inicio: number;
  readonly plano: ReturnType<Espaco['planoLocal']>;
  readonly M: Matriz2D;
  readonly rot: number;
  readonly fixos: ReadonlySet<string>;

  constructor(
    readonly def: DefinicaoBloco,
    readonly espaco: Espaco,
    readonly origem: Par,
    readonly numeros: Record<string, number>,
    readonly guiaXY: GeometriaFeicao,
    /** Metros por unidade da definição: a avaliação toda acontece na unidade do bloco. */
    readonly fm: number,
    xf: EntradaAvaliacao['xf'],
    readonly maxMembros: number,
    private readonly prazoMs: number,
    private readonly agora: () => number
  ) {
    this.inicio = agora();
    const base = espaco.planoLocal(origem);
    this.plano = fm === 1 ? base : {
      ...base,
      deXY: (p: Par): Par => base.deXY([p[0] * fm, p[1] * fm]),
      paraXY: (p: Par): Par => { const q = base.paraXY(p); return [q[0] / fm, q[1] / fm]; }
    };
    this.M = matrizDaInstancia(def, xf);
    this.rot = rotacaoDaInstancia(def.guia, xf);
    this.fixos = new Set(def.elementos.filter((e) => e.fixo).map((e) => e.id));
  }

  /** Confere o prazo (de tempos em tempos, para não pagar o relógio a cada item). */
  checar(): void {
    if ((++this.contador & 127) !== 0) return;
    if (this.agora() - this.inicio > this.prazoMs) throw new FalhaBloco('prazo-estourado', `passou de ${this.prazoMs} ms`);
  }

  total(): number {
    let n = 0;
    for (const l of this.itens.values()) n += l.length;
    return n;
  }

  limite(n: number, onde: string): void {
    if (n > this.maxMembros) throw new FalhaBloco('limite-membros', `${onde}: ${n} itens passam do limite de ${this.maxMembros}`);
  }

  expr(e: Expr | undefined, padrao: number | null, nome: string): number | null {
    if (e === undefined) return padrao;
    const v = avaliarExpr(e, this.numeros);
    if (v === null) {
      this.avisos.push(`${nome}: expressão inválida`);
      return padrao;
    }
    return v;
  }

  base(b: Par | undefined): Par {
    return aplicar(this.M, b ?? this.def.pontoBase);
  }

  transformar(ids: readonly string[], m: Matriz2D): void {
    const fr = fatorDaMatriz(m);
    for (const id of ids) {
      if (this.fixos.has(id)) continue; // Fix: o elemento travado ignora as ações
      for (const it of this.itens.get(id) ?? []) {
        this.checar();
        it.geo = mapearGeometria(it.geo, (p) => aplicar(m, p), fr);
      }
    }
  }

  paraMapa(g: GeometriaFeicao): GeometriaFeicao {
    return mapearGeometria(g, (p) => this.plano.deXY(p));
  }

  doMapa(g: GeometriaFeicao): GeometriaFeicao {
    return mapearGeometria(g, (p) => this.plano.paraXY(p));
  }
}

// ---------- ações ----------

function acaoMover(x: Execucao, a: Extract<AcaoBloco, { tipo: 'mover' }>): void {
  const v = x.numeros[a.parametro] ?? 0;
  const [dx, dy] = aplicarVetor(x.M, a.direcao);
  x.transformar(a.elementos, translacao(dx * v, dy * v));
}

function acaoEscalar(x: Execucao, a: Extract<AcaoBloco, { tipo: 'escalar' }>): void {
  const f = x.numeros[a.parametro];
  if (!(fin(f) && f > 0 && f <= 1000)) {
    x.avisos.push(`escalar: fator inválido em "${a.parametro}", ignorei a ação`);
    return;
  }
  x.transformar(a.elementos, escala(f, f, x.base(a.base)));
}

function acaoGirar(x: Execucao, a: Extract<AcaoBloco, { tipo: 'girar' }>): void {
  x.transformar(a.elementos, rotacao((x.numeros[a.parametro] ?? 0) * GRAU, x.base(a.base)));
}

function acaoInverter(x: Execucao, a: Extract<AcaoBloco, { tipo: 'inverter' }>): void {
  if (x.numeros[a.parametro] !== 1) return;
  // o eixo é do bloco: leva o mundo ao referencial do bloco, espelha e volta
  const m = emTornoDe(compor(rotacao(-x.rot), espelhamento(a.eixo), rotacao(x.rot)), x.base(a.base));
  x.transformar(a.elementos, m);
}

function acaoMatriz(x: Execucao, a: Extract<AcaoBloco, { tipo: 'matriz' }>): void {
  const fonte = x.itens.get(a.elemento) ?? [];
  if (fonte.length === 0) return;
  const passo = x.expr(a.passo, 0, 'matriz.passo') ?? 0;
  const novos: Item[] = [];

  if (a.modo === 'retangular') {
    const n = Math.max(0, Math.floor(x.expr(a.contagem, 1, 'matriz.contagem') ?? 1));
    const linhas = Math.max(0, Math.floor(x.expr(a.linhas, 1, 'matriz.linhas') ?? 1));
    const passoLinha = x.expr(a.passoLinha, 0, 'matriz.passoLinha') ?? 0;
    x.limite(n * linhas * fonte.length, 'matriz');
    const [vx, vy] = aplicarVetor(x.M, [passo, 0]);
    const [wx, wy] = aplicarVetor(x.M, [0, passoLinha]);
    for (let j = 0; j < linhas; j++) {
      for (let i = 0; i < n; i++) {
        const m = translacao(i * vx + j * wx, i * vy + j * wy);
        for (const it of fonte) {
          x.checar();
          const k = linhas > 1 ? `${pad(j + 1, linhas)}-${pad(i + 1, n)}` : pad(i + 1, n);
          novos.push({ chave: fonte.length === 1 ? k : `${it.chave}.${k}`, geo: mapearGeometria(it.geo, (p) => aplicar(m, p)) });
        }
      }
    }
  } else {
    const linha = x.guiaXY.tipo === 'LineString' ? x.guiaXY.coordenadas : [];
    if (!(passo > 0)) {
      x.avisos.push('matriz ao longo da guia: passo precisa ser maior que zero, ignorei a ação');
      return;
    }
    const inicio = Math.max(0, x.expr(a.inicio, 0, 'matriz.inicio') ?? 0);
    const acum: number[] = [0];
    for (let i = 1; i < linha.length; i++) acum.push(acum[i - 1] + Math.hypot(linha[i][0] - linha[i - 1][0], linha[i][1] - linha[i - 1][1]));
    const comprimento = acum[acum.length - 1];
    const n = inicio > comprimento ? 0 : Math.floor((comprimento - inicio) / passo + 1e-9) + 1;
    x.limite(n * fonte.length, 'matriz');
    let seg = 0;
    for (let k = 0; k < n; k++) {
      const s = Math.min(comprimento, inicio + k * passo);
      while (seg < linha.length - 2 && acum[seg + 1] < s) seg++;
      const [p, q] = [linha[seg], linha[seg + 1]];
      const lenSeg = acum[seg + 1] - acum[seg];
      const t = lenSeg > 0 ? (s - acum[seg]) / lenSeg : 0;
      const ponto: Par = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
      const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const m = a.alinhar === false ? translacao(ponto[0], ponto[1]) : compor(rotacao(ang), translacao(ponto[0], ponto[1]));
      for (const it of fonte) {
        x.checar();
        const kk = pad(k + 1, n);
        novos.push({ chave: fonte.length === 1 ? kk : `${it.chave}.${kk}`, geo: mapearGeometria(it.geo, (pt) => aplicar(m, pt)) });
      }
    }
  }
  x.itens.set(a.elemento, novos);
}

function fontesDe(x: Execucao, de: string): Item[] {
  return de === '@guia' ? [{ chave: '1', geo: x.guiaXY }] : (x.itens.get(de) ?? []);
}

function acaoDeslocar(x: Execucao, a: Extract<AcaoBloco, { tipo: 'deslocar-paralelo' }>): void {
  const d = x.expr(a.distancia, null, 'deslocar-paralelo.distancia');
  if (d === null || !(d > 0)) {
    x.avisos.push('deslocar-paralelo: distância precisa ser maior que zero, ignorei a ação');
    return;
  }
  const fontes = fontesDe(x, a.de);
  const novos: Item[] = [];
  for (const lado of a.lados) {
    for (const f of fontes) {
      x.checar();
      const r = offsetParalelo(x.paraMapa(f.geo), d * x.fm, lado, x.espaco);
      if (!r) {
        x.avisos.push(`deslocar-paralelo: não foi possível o lado "${lado}" (distância grande demais ou geometria sem paralela)`);
        continue;
      }
      novos.push({ chave: fontes.length === 1 ? lado : `${f.chave}.${lado}`, geo: x.doMapa(r) });
    }
  }
  x.itens.set(a.gera, novos);
}

function centroide(a: Par[]): Par {
  let sx = 0;
  let sy = 0;
  for (const p of a) {
    sx += p[0];
    sy += p[1];
  }
  return [sx / a.length, sy / a.length];
}

/** Divide o anel em faixas perpendiculares ao eixo `u`, em `n` partes iguais ou a cada `c` metros. */
function dividirAnel(x: Execucao, anel: Par[], u: Par, partes: number | null, comprimento: number | null): Par[][] {
  const v: Par = [-u[1], u[0]];
  const pu = (p: Par): number => p[0] * u[0] + p[1] * u[1];
  const pv = (p: Par): number => p[0] * v[0] + p[1] * v[1];
  const us = anel.map(pu);
  const vs = anel.map(pv);
  const umin = Math.min(...us);
  const umax = Math.max(...us);
  const vmin = Math.min(...vs) - 1;
  const vmax = Math.max(...vs) + 1;
  const extensao = umax - umin;
  if (!(extensao > 1e-9)) return [anel];

  let n: number;
  let passo: number;
  if (partes !== null) {
    n = Math.max(1, Math.floor(partes));
    passo = extensao / n;
  } else {
    passo = comprimento as number;
    n = Math.max(1, Math.ceil(extensao / passo - 1e-9));
  }
  x.limite(n, 'dividir');

  const faixa = (p: Par[]): [number, number] => {
    let mn = Infinity;
    let mx = -Infinity;
    for (const q of p) {
      const t = pu(q);
      if (t < mn) mn = t;
      if (t > mx) mx = t;
    }
    return [mn, mx];
  };
  // as faixas à esquerda do corte já estão prontas e não são mais revisitadas: o custo fica proporcional ao nº de partes
  const prontas: Par[][] = [];
  let pendentes: Par[][] = [anel];
  for (let k = 1; k < n; k++) {
    const uk = umin + k * passo;
    if (uk >= umax - 1e-9) break;
    const linha = [
      x.plano.deXY([uk * u[0] + vmin * v[0], uk * u[1] + vmin * v[1]]),
      x.plano.deXY([uk * u[0] + vmax * v[0], uk * u[1] + vmax * v[1]])
    ];
    const proximas: Par[][] = [];
    const classificar = (p: Par[]): void => {
      if (faixa(p)[1] <= uk + 1e-9) prontas.push(p);
      else proximas.push(p);
    };
    for (const p of pendentes) {
      x.checar();
      const [mn, mx] = faixa(p);
      if (mx <= uk + 1e-9) prontas.push(p);
      else if (mn >= uk - 1e-9) proximas.push(p);
      else {
        const cortadas = dividirPoligonoComLinha(p.map((q) => x.plano.deXY(q)), linha, x.espaco);
        if (!cortadas) proximas.push(p);
        else for (const c of cortadas) classificar(c.map((q) => x.plano.paraXY(q)));
      }
    }
    pendentes = proximas;
    x.limite(prontas.length + pendentes.length, 'dividir');
  }
  const pecas = [...prontas, ...pendentes];
  return pecas
    .filter((p) => areaAnel(p) > 1e-6)
    .map((p) => ({ p, c: centroide(p) }))
    .sort((a, b) => pu(a.c) - pu(b.c) || pv(a.c) - pv(b.c))
    .map((e) => e.p);
}

function acaoDividir(x: Execucao, a: Extract<AcaoBloco, { tipo: 'dividir' }>): void {
  const partes = a.partes !== undefined ? x.expr(a.partes, null, 'dividir.partes') : null;
  const comprimento = partes === null && a.comprimento !== undefined ? x.expr(a.comprimento, null, 'dividir.comprimento') : null;
  if ((partes === null || !(partes >= 1)) && (comprimento === null || !(comprimento > 0))) {
    x.avisos.push('dividir: partes ou comprimento inválido, ignorei a ação');
    return;
  }
  let maximo: number | null = null;
  if (a.maximo !== undefined) {
    const m = x.expr(a.maximo, null, 'dividir.maximo');
    if (m !== null) {
      if (Number.isFinite(m) && m >= 1) maximo = Math.floor(m);
      else x.avisos.push('dividir: maximo inválido (< 1), ignorei o teto');
    }
  }
  const fontes = fontesDe(x, a.de);
  const novos: Item[] = [];
  for (const f of fontes) {
    if (maximo !== null && novos.length >= maximo) break;
    if (f.geo.tipo !== 'Polygon') {
      x.avisos.push('dividir: só polígonos podem ser divididos');
      continue;
    }
    const anel = f.geo.aneis[0];
    const ang = a.angulo !== undefined ? x.expr(a.angulo, null, 'dividir.angulo') : null;
    const u: Par = ang !== null ? [Math.cos(ang * GRAU), Math.sin(ang * GRAU)] : direcaoMaiorLado(anel);
    const pecas = dividirAnel(x, anel, u, partes !== null && partes >= 1 ? partes : null, comprimento);
    const total = pecas.length;
    const limiteFonte = maximo !== null ? Math.min(total, maximo - novos.length) : total;
    for (let i = 0; i < limiteFonte; i++) {
      const k = pad(i + 1, total);
      novos.push({ chave: fontes.length === 1 ? k : `${f.chave}.${k}`, geo: { tipo: 'Polygon', aneis: [pecas[i]] } });
    }
  }
  x.itens.set(a.gera, novos);
}

/** Move só os vértices que caem na janela (no referencial da definição); `mover` recebe o ponto da definição e devolve o novo. */
function esticarJanela(x: Execucao, ids: readonly string[], janela: readonly number[], mover: (q: Par) => Par): void {
  const inv = inverter(x.M);
  if (!inv) {
    x.avisos.push('esticar: transformação da instância sem inversa, ignorei a ação');
    return;
  }
  const [x0, y0, x1, y1] = janela;
  const eps = 1e-9;
  for (const id of ids) {
    if (x.fixos.has(id)) continue;
    for (const it of x.itens.get(id) ?? []) {
      x.checar();
      it.geo = mapearGeometria(it.geo, (p) => {
        const q = aplicar(inv, p);
        if (q[0] < x0 - eps || q[0] > x1 + eps || q[1] < y0 - eps || q[1] > y1 + eps) return p;
        const n = mover(q);
        return fin(n[0]) && fin(n[1]) ? aplicar(x.M, n) : p;
      });
    }
  }
}

function acaoEsticar(x: Execucao, a: Extract<AcaoBloco, { tipo: 'esticar' }>): void {
  const dx = x.expr(a.dx, 0, 'esticar.dx') ?? 0;
  const dy = x.expr(a.dy, 0, 'esticar.dy') ?? 0;
  esticarJanela(x, a.elementos, a.janela, (q) => [q[0] + dx, q[1] + dy]);
}

function acaoEsticarPolar(x: Execucao, a: Extract<AcaoBloco, { tipo: 'esticar-polar' }>): void {
  const dist = x.expr(a.distancia, 0, 'esticar-polar.distancia') ?? 0;
  const ang = (x.expr(a.angulo, 0, 'esticar-polar.angulo') ?? 0) * GRAU;
  const b = a.base ?? x.def.pontoBase;
  esticarJanela(x, a.elementos, a.janela, (q) => {
    const rx = q[0] - b[0];
    const ry = q[1] - b[1];
    const r = Math.hypot(rx, ry);
    const theta = r > 1e-9 ? Math.atan2(ry, rx) : 0;
    const novoR = Math.max(0, r + dist);
    return [b[0] + novoR * Math.cos(theta + ang), b[1] + novoR * Math.sin(theta + ang)];
  });
}

function acaoCorredor(x: Execucao, a: Extract<AcaoBloco, { tipo: 'corredor' }>): void {
  const largura = x.expr(a.largura, null, 'corredor.largura');
  if (largura === null || !(largura > 0)) {
    x.avisos.push('corredor: a largura precisa ser maior que zero, ignorei a ação');
    return;
  }
  const deslocamento = x.expr(a.deslocamento, 0, 'corredor.deslocamento') ?? 0;
  const limite = x.expr(a.limiteMitra, 4, 'corredor.limiteMitra') ?? 4;
  const fontes = fontesDe(x, a.de);
  const novos: Item[] = [];
  for (const f of fontes) {
    x.checar();
    if (f.geo.tipo !== 'LineString') {
      x.avisos.push('corredor: só linhas geram corredor');
      continue;
    }
    const anel = faixaDeLinha(f.geo.coordenadas, deslocamento, largura, limite);
    if (!anel) {
      x.avisos.push('corredor: não foi possível gerar a faixa (linha degenerada ou sem área)');
      continue;
    }
    novos.push({ chave: fontes.length === 1 ? '1' : f.chave, geo: { tipo: 'Polygon', aneis: [anel] } });
  }
  x.itens.set(a.gera, novos);
}

const EXECUTORES: { [K in AcaoBloco['tipo']]: (x: Execucao, a: Extract<AcaoBloco, { tipo: K }>) => void } = {
  esticar: acaoEsticar,
  'esticar-polar': acaoEsticarPolar,
  mover: acaoMover,
  escalar: acaoEscalar,
  girar: acaoGirar,
  inverter: acaoInverter,
  matriz: acaoMatriz,
  'deslocar-paralelo': acaoDeslocar,
  dividir: acaoDividir,
  corredor: acaoCorredor
};

/** Cópia de `v` com os textos interpolados (objetos e listas aninhados, até 6 níveis). */
function interpolarProfundo(
  v: unknown,
  valorDe: (nome: string) => ValorParametro | undefined,
  nivel: number,
  opcoes?: { parametroN?: boolean }
): unknown {
  if (typeof v === 'string') return interpolarTexto(v, valorDe, opcoes);
  if (nivel >= 6) return v;
  if (Array.isArray(v)) return v.map((x) => interpolarProfundo(x, valorDe, nivel + 1, opcoes));
  if (v && typeof v === 'object') {
    const saida: Record<string, unknown> = {};
    for (const k of Object.keys(v)) saida[k] = interpolarProfundo((v as Record<string, unknown>)[k], valorDe, nivel + 1, opcoes);
    return saida;
  }
  return v;
}

function visivel(def: DefinicaoBloco, el: ElementoBloco, valores: Record<string, unknown>): boolean {
  if (!el.estado) return true;
  return def.parametros.some((p) => p.tipo === 'visibilidade' && el.estado!.includes(String(valores[p.id])));
}

/**
 * Avalia a definição para uma guia e valores de parâmetros. A definição já deve ter passado por `validarDefinicao`
 * (o registro garante). Nunca lança.
 */
export function avaliarBloco(def: DefinicaoBloco, entrada: EntradaAvaliacao, opcoes: OpcoesAvaliacao = {}): ResultadoAvaliacao {
  try {
    return avaliar(def, entrada, opcoes);
  } catch (e) {
    if (e instanceof FalhaBloco) return { ok: false, motivo: e.motivo, detalhe: e.detalhe };
    return { ok: false, motivo: 'erro-inesperado', detalhe: e instanceof Error ? e.message : String(e) };
  }
}

function avaliar(def: DefinicaoBloco, entrada: EntradaAvaliacao, opcoes: OpcoesAvaliacao): ResultadoAvaliacao {
  const guia = guiaValida(def, entrada?.guia);
  if (!guia) return { ok: false, motivo: 'guia-invalida', detalhe: `a guia precisa ser ${def.guia === 'ponto' ? 'um ponto' : def.guia === 'linha' ? 'uma linha' : 'um polígono'} com coordenadas finitas` };

  const espaco = opcoes.espaco ?? ESPACO_GEOGRAFICO;
  const maxMembros = fin(opcoes.maxMembros) && opcoes.maxMembros >= 1 ? Math.min(100000, Math.floor(opcoes.maxMembros)) : MAX_MEMBROS_PADRAO;
  const prazoMs = fin(opcoes.prazoMs) && opcoes.prazoMs > 0 ? opcoes.prazoMs : PRAZO_MS_PADRAO;
  const origem = vertices(guia)[0];
  const fm = metrosPorUnidade(def.unidade);
  // a avaliação inteira roda na unidade do bloco: a guia sai do referencial em metros para a unidade da definição
  const guiaLocal = fm === 1 ? mapaParaLocal(guia, origem, espaco) : mapearGeometria(mapaParaLocal(guia, origem, espaco), (p) => [p[0] / fm, p[1] / fm], 1 / fm);
  const medidas = variaveisDaGuia(def.guia, guiaLocal);
  const { valores, numeros: numerosParametros, avisos: avisosParametros } = sanearParametros(def, entrada.parametros, medidas);
  // as variáveis da guia levam `@` no nome: não colidem com o id de nenhum parâmetro
  const numeros = { ...numerosParametros, ...medidas };
  const x = new Execucao(def, espaco, origem, numeros, guiaLocal, fm, entrada.xf, maxMembros, prazoMs, opcoes.agora ?? Date.now);
  x.avisos.push(...avisosParametros);

  for (const el of def.elementos) {
    if (!visivel(def, el, valores) || el.geometria === '@acao') x.itens.set(el.id, []);
    else if (el.geometria === '@guia') x.itens.set(el.id, [{ chave: '1', geo: x.guiaXY }]);
    else {
      const g = el.geometria;
      x.itens.set(el.id, [{ chave: '1', geo: mapearGeometria(g, (p) => aplicar(x.M, p), fatorDaMatriz(x.M)) }]);
    }
  }

  for (const a of def.acoes) {
    x.checar();
    try {
      (EXECUTORES[a.tipo] as (x: Execucao, a: AcaoBloco) => void)(x, a);
    } catch (e) {
      if (e instanceof FalhaBloco) throw e;
      throw new FalhaBloco('acao-falhou', `${a.tipo}: ${e instanceof Error ? e.message : String(e)}`);
    }
    x.limite(x.total(), a.tipo);
  }

  const temParametroN = Object.prototype.hasOwnProperty.call(valores, 'n');
  const opcoesTexto = temParametroN ? { parametroN: true } : undefined;
  const textoDe = (it: Item, indice: number): ((nome: string) => ValorParametro | undefined) => (nome) => {
    if (nome === 'chave') return it.chave;
    if (nome === 'n' && !temParametroN) return indice;
    if (nome.startsWith('@')) return Object.prototype.hasOwnProperty.call(medidas, nome) ? medidas[nome] : undefined;
    return Object.prototype.hasOwnProperty.call(valores, nome) ? valores[nome] : undefined;
  };
  const membros: MembroGerado[] = [];
  for (const el of def.elementos) {
    if (el.auxiliar) continue; // elemento de trabalho: serviu às ações, não vira feição
    const vistas = new Set<string>();
    let indice = 0;
    for (const it of x.itens.get(el.id) ?? []) {
      indice++;
      x.checar();
      if (vistas.has(it.chave)) throw new FalhaBloco('chave-duplicada', `elemento "${el.id}": chave "${it.chave}" repetida`);
      vistas.add(it.chave);
      const valorDe = textoDe(it, indice);
      const emMetros = fm === 1 ? it.geo : mapearGeometria(it.geo, (p) => [p[0] * fm, p[1] * fm], fm);
      let geometria = localParaMapa(emMetros, origem, espaco);
      if (geometria.tipo === 'Text') geometria = { ...geometria, texto: interpolarTexto(geometria.texto, valorDe, opcoesTexto) };
      if (!saidaValida(geometria)) throw new FalhaBloco('saida-invalida', `elemento "${el.id}", chave "${it.chave}": geometria inválida`);
      const m: MembroGerado = { elemento: el.id, chave: it.chave, geometria };
      if (el.camadaId) m.camadaId = el.camadaId;
      const nomeFinal = el.nome ? interpolarTexto(el.nome, valorDe, opcoesTexto).trim() : '';
      if (nomeFinal) m.nome = nomeFinal;
      if (el.estilo) m.estilo = { ...el.estilo };
      if (el.propriedades) m.propriedades = interpolarProfundo(el.propriedades, valorDe, 0, opcoesTexto) as Record<string, unknown>;
      if (el.bloqueada) m.bloqueada = true;
      membros.push(m);
    }
  }
  x.limite(membros.length, 'bloco');
  return { ok: true, membros, valores, avisos: x.avisos };
}
