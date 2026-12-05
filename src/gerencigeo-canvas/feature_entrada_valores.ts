import type { LatLonPar } from './feature_types';
import type { Espaco } from './espaco/espaco_tipos';

/*
 * Entrada de valores digitados na criação de formas (L2, puro, sem DOM). Como o "dynamic input" dos CAD: depois do
 * primeiro ponto, o usuário digita comprimento/ângulo (linha, polígono), largura/altura (retângulo), raio (círculo,
 * polígono regular, estrela) ou raios X/Y (elipse). Os campos digitados "travam"; os demais seguem o cursor.
 *
 * Antes do primeiro ponto os campos são `x` e `y` (coordenada do ponto: longitude/latitude em graus no geográfico,
 * x/y na unidade do plano).
 *
 * Convenções (iguais nos dois espaços): ângulo em graus, 0° = direita/leste, positivo = anti-horário na tela;
 * `altura` e `raioY` positivos = para cima na tela (norte no geográfico, y negativo no plano); `largura` e `raioX`
 * positivos = para a direita. Medidas na unidade do espaço (m ou mm).
 */

export type IdCampoEntrada = 'x' | 'y' | 'comprimento' | 'angulo' | 'raio' | 'largura' | 'altura' | 'raioX' | 'raioY';

/** Valores digitados, por campo. Só ids válidos e números finitos entram (ver `sanearValores`). */
export type ValoresEntrada = Partial<Record<IdCampoEntrada, number>>;

export interface CampoEntrada {
  id: IdCampoEntrada;
  rotulo: string;
  /** `'m'`, `'mm'` ou `'°'`. */
  unidade: string;
  /** Valor atual: o digitado (`fixo`) ou o medido no cursor. `null` se ainda não dá para medir. */
  valor: number | null;
  /** O usuário digitou este campo (ele não segue mais o cursor). */
  fixo: boolean;
}

const ROTULO: Record<IdCampoEntrada, string> = {
  x: 'X', y: 'Y', comprimento: 'Comprimento', angulo: 'Ângulo', raio: 'Raio', largura: 'Largura', altura: 'Altura', raioX: 'Raio X', raioY: 'Raio Y'
};

/** Ids que não aceitam valor negativo (a direção vai no ângulo). */
const SEM_NEGATIVO: ReadonlySet<IdCampoEntrada> = new Set(['comprimento', 'raio']);

const POLAR = ['comprimento', 'angulo'] as const;
const RAIO_ANGULO = ['raio', 'angulo'] as const;
const CAIXA = ['largura', 'altura'] as const;
const ELIPSE = ['raioX', 'raioY'] as const;
const SO_RAIO = ['raio'] as const;

const ehDesenho = (f: string): boolean => FERRAMENTAS_COM_ENTRADA.has(f);
const FERRAMENTAS_COM_ENTRADA: ReadonlySet<string> = new Set([
  'ponto', 'linha', 'poligono', 'retangulo', 'elipse', 'poligono-regular', 'estrela', 'circulo', 'texto', 'caneta',
  'medir-distancia', 'medir-area', 'dividir', 'selecao-laco'
]);

/** Campos digitáveis da ferramenta: `x`/`y` antes do primeiro ponto; depois, as medidas a partir dele (vazio sem entrada numérica). */
const PONTO_INICIAL = ['x', 'y'] as const;
const SEM_PONTO_INICIAL: ReadonlySet<string> = new Set(['conta-gotas', 'offset']);

export function idsCamposDaFerramenta(ferramenta: string, temAncora = true): readonly IdCampoEntrada[] {
  if (!temAncora) return SEM_PONTO_INICIAL.has(ferramenta) || !ehDesenho(ferramenta) ? [] : PONTO_INICIAL;
  switch (ferramenta) {
    case 'linha': case 'poligono': case 'caneta': case 'medir-distancia': case 'medir-area': case 'dividir': case 'selecao-laco':
      return POLAR;
    case 'retangulo': return CAIXA;
    case 'elipse': return ELIPSE;
    case 'circulo': return SO_RAIO;
    case 'poligono-regular': case 'estrela': return RAIO_ANGULO;
    default: return [];
  }
}

const finito = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Entrada hostil → só os campos permitidos, com número finito (negativo vira ignorado onde não cabe; ângulo em [0, 360)). */
export function sanearValores(ids: readonly IdCampoEntrada[], entrada: unknown, espaco?: Espaco): ValoresEntrada {
  const saida: ValoresEntrada = {};
  if (!entrada || typeof entrada !== 'object') return saida;
  const bruto = entrada as Record<string, unknown>;
  for (const id of ids) {
    if (!Object.prototype.hasOwnProperty.call(bruto, id)) continue;
    const v = bruto[id];
    if (!finito(v)) continue;
    if (SEM_NEGATIVO.has(id) && v < 0) continue;
    if (espaco?.tipo === 'geografico' && ((id === 'y' && Math.abs(v) > 90) || (id === 'x' && Math.abs(v) > 180))) continue;
    saida[id] = id === 'angulo' ? ((v % 360) + 360) % 360 : v;
  }
  return saida;
}

const deg = (rad: number): number => (rad * 180) / Math.PI;
const rad = (graus: number): number => (graus * Math.PI) / 180;

/**
 * Deslocamento (direita, cima) de `ponto` em relação a `ancora`, na unidade do espaço. Inverte `deslocar` sem supor a ordem
 * das coordenadas: mede os eixos com dois passos unitários e resolve o sistema 2x2.
 */
export function deslocamentoDoPonto(espaco: Espaco, ancora: LatLonPar, ponto: LatLonPar): { dx: number; dy: number } {
  const px = espaco.deslocar(ancora, 1, 0);
  const py = espaco.deslocar(ancora, 0, 1);
  const ax = px[0] - ancora[0], ay = px[1] - ancora[1];
  const bx = py[0] - ancora[0], by = py[1] - ancora[1];
  const det = ax * by - ay * bx;
  if (!finito(det) || det === 0) return { dx: 0, dy: 0 };
  const rx = ponto[0] - ancora[0], ry = ponto[1] - ancora[1];
  const dx = (rx * by - ry * bx) / det;
  const dyEixo = (ax * ry - ay * rx) / det;
  if (!finito(dx) || !finito(dyEixo)) return { dx: 0, dy: 0 };
  return { dx, dy: espaco.tipo === 'plano' ? -dyEixo : dyEixo };
}

/** Todos os campos medidos entre a âncora e o ponto (cursor). */
export function medirCampos(espaco: Espaco, ancora: LatLonPar | null, ponto: LatLonPar | null): Record<IdCampoEntrada, number> {
  const { dx, dy } = ponto && ancora ? deslocamentoDoPonto(espaco, ancora, ponto) : { dx: 0, dy: 0 };
  const geo = espaco.tipo === 'geografico';
  const x = ponto ? (geo ? ponto[1] : ponto[0]) : 0;
  const y = ponto ? (geo ? ponto[0] : ponto[1]) : 0;
  const c = Math.hypot(dx, dy);
  const a = c === 0 ? 0 : (deg(Math.atan2(dy, dx)) + 360) % 360;
  return { x, y, comprimento: c, angulo: a, raio: c, largura: dx, altura: dy, raioX: dx, raioY: dy };
}

/**
 * Ponto resultante dos valores digitados: o que não foi digitado vem do `cursor` (ou zero, sem cursor). `null` se o resultado
 * não for finito.
 */
export function pontoPorValores(
  espaco: Espaco, ferramenta: string, ancora: LatLonPar | null, cursor: LatLonPar | null, fixos: ValoresEntrada
): LatLonPar | null {
  const ids = idsCamposDaFerramenta(ferramenta, !!ancora);
  const m = medirCampos(espaco, ancora, cursor);
  const v = (id: IdCampoEntrada): number => fixos[id] ?? m[id];
  if (ids === PONTO_INICIAL) {
    const x = v('x');
    const y = v('y');
    return finito(x) && finito(y) ? (espaco.tipo === 'geografico' ? [y, x] : [x, y]) : null;
  }
  if (!ancora) return null;
  let dx: number;
  let dy: number;
  if (ids === POLAR || ids === RAIO_ANGULO || ids === SO_RAIO) {
    const r = ids === POLAR ? v('comprimento') : v('raio');
    const a = ids === SO_RAIO ? m.angulo : v('angulo');
    dx = r * Math.cos(rad(a));
    dy = r * Math.sin(rad(a));
  } else if (ids === CAIXA) {
    dx = v('largura');
    dy = v('altura');
  } else if (ids === ELIPSE) {
    dx = v('raioX');
    dy = v('raioY');
  } else {
    return null;
  }
  const p = espaco.deslocar(ancora, dx, espaco.tipo === 'plano' ? -dy : dy);
  return finito(p[0]) && finito(p[1]) ? [p[0], p[1]] : null;
}

/** Descritores dos campos da ferramenta com o valor atual (digitado ou medido no cursor). */
export function descreverCampos(
  espaco: Espaco, ferramenta: string, ancora: LatLonPar | null, cursor: LatLonPar | null, fixos: ValoresEntrada
): CampoEntrada[] {
  const m = medirCampos(espaco, ancora, cursor);
  return idsCamposDaFerramenta(ferramenta, !!ancora).map((id) => ({
    id,
    rotulo: ROTULO[id],
    unidade: id === 'angulo' || (espaco.tipo === 'geografico' && (id === 'x' || id === 'y')) ? '°' : espaco.unidade,
    valor: fixos[id] ?? (cursor ? m[id] : null),
    fixo: fixos[id] !== undefined
  }));
}
