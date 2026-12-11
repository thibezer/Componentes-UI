import type { Par } from '../feature_types';
import { pontoNoAnel } from '../booleanas/montagem';
import type { PoligonoBooleano } from '../booleanas/tipos';
import type { FaixaRede, RamoNo, RecuoRamo } from './tipos';

/*
 * Fim da esquina de cada braço (L2, puro). Andando pelo eixo a partir do nó, procura o primeiro ponto em que a seção
 * transversal da cobertura de um papel é só a faixa do próprio eixo: logo além das bordas dela, dos dois lados, não há
 * mais superfície (nem a rua transversal, nem o arco da esquina). É ali que o app põe faixa de pedestres e retenção.
 */

const PASSO = 0.25;
const FOLGA = 0.05;
/** Trecho limpo mínimo (m) depois do recuo: braço que não tem isso fica sem recuo. */
const ESTAVEL = 1;

/** Ponto e direção (unitária, no sentido pedido) a `s` m do início do eixo. */
function pontoNoEixo(pontos: readonly Par[], acum: readonly number[], s: number, sentido: 'adiante' | 'atras'): { p: Par; d: Par } | null {
  const total = acum[acum.length - 1];
  if (s < 0 || s > total) return null;
  let i = 0;
  while (i < pontos.length - 2 && acum[i + 1] < s) i++;
  const a = pontos[i];
  const b = pontos[i + 1];
  const comp = acum[i + 1] - acum[i];
  if (!(comp > 0)) return null;
  const t = (s - acum[i]) / comp;
  const dx = (b[0] - a[0]) / comp;
  const dy = (b[1] - a[1]) / comp;
  const p: Par = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return { p, d: sentido === 'adiante' ? [dx, dy] : [-dx, -dy] };
}

function dentro(x: number, y: number, cobertura: readonly PoligonoBooleano[]): boolean {
  for (const pol of cobertura) {
    if (!pontoNoAnel(x, y, pol.exterior)) continue;
    if (!pol.furos.some((f) => pontoNoAnel(x, y, f))) return true;
  }
  return false;
}

/** Bordas `[min, max]` (m, normal esquerda do eixo) das faixas de um papel; `null` se o eixo não tiver esse papel. */
export function limitesDoPapel(faixas: ReadonlyArray<FaixaRede>, papel: string): [number, number] | null {
  let min = Infinity;
  let max = -Infinity;
  for (const f of faixas) {
    if (!f || f.papel !== papel || !Number.isFinite(f.largura) || !(f.largura > 0)) continue;
    const c = Number.isFinite(f.deslocamento) ? (f.deslocamento as number) : 0;
    min = Math.min(min, c - f.largura / 2);
    max = Math.max(max, c + f.largura / 2);
  }
  return Number.isFinite(min) && Number.isFinite(max) ? [min, max] : null;
}

/**
 * Recuo de um braço para um papel. `limites` vêm no sentido do eixo; no braço `'atras'` a esquerda vira direita.
 * `null` se não achar um trecho limpo até `maximo` m (ou o fim do eixo).
 */
export function recuoDoRamo(
  pontos: readonly Par[], ramo: RamoNo, papel: string, limites: [number, number], cobertura: readonly PoligonoBooleano[], maximo: number
): RecuoRamo | null {
  if (!cobertura.length) return null;
  const acum = [0];
  for (let i = 1; i < pontos.length; i++) acum.push(acum[i - 1] + Math.hypot(pontos[i][0] - pontos[i - 1][0], pontos[i][1] - pontos[i - 1][1]));
  const lim: [number, number] = ramo.sentido === 'adiante' ? limites : [-limites[1], -limites[0]];
  const s0 = ramo.distancia;
  const passoS = ramo.sentido === 'adiante' ? 1 : -1;
  const alcance = Math.min(maximo, ramo.sentido === 'adiante' ? acum[acum.length - 1] - s0 : s0);
  const limpo = (k: number): boolean => {
    const q = pontoNoEixo(pontos, acum, s0 + passoS * k, ramo.sentido);
    if (!q) return false;
    const n: Par = [-q.d[1], q.d[0]];
    const fora = (m: number) => !dentro(q.p[0] + n[0] * m, q.p[1] + n[1] * m, cobertura);
    return fora(lim[0] - FOLGA) && fora(lim[1] + FOLGA) && !fora((lim[0] + lim[1]) / 2);
  };
  for (let k = PASSO; k + ESTAVEL <= alcance; k += PASSO) {
    if (!limpo(k)) continue;
    let estavel = true;
    for (let j = k + PASSO; j <= k + ESTAVEL; j += PASSO) {
      if (!limpo(j)) {
        estavel = false;
        break;
      }
    }
    if (!estavel) continue;
    // refina entre o último ponto sujo e o primeiro limpo
    let a = k - PASSO;
    let b = k;
    for (let it = 0; it < 12; it++) {
      const m = (a + b) / 2;
      if (limpo(m)) b = m;
      else a = m;
    }
    const q = pontoNoEixo(pontos, acum, s0 + passoS * b, ramo.sentido);
    if (!q) return null;
    return { papel, distancia: b, posicao: s0 + passoS * b, ponto: q.p, direcao: q.d, limites: lim };
  }
  return null;
}

/**
 * O trecho da linha entre `de` e `ate` m do início (ordem livre; recortado aos limites da linha). `null` se o trecho
 * tiver menos de 1 mm ou a linha for degenerada.
 */
export function trechoDaLinha(pontos: readonly Par[], de: number, ate: number): Par[] | null {
  if (!Array.isArray(pontos) || pontos.length < 2 || !Number.isFinite(de) || !Number.isFinite(ate)) return null;
  const acum = [0];
  for (let i = 1; i < pontos.length; i++) acum.push(acum[i - 1] + Math.hypot(pontos[i][0] - pontos[i - 1][0], pontos[i][1] - pontos[i - 1][1]));
  const total = acum[acum.length - 1];
  const a = Math.max(0, Math.min(de, ate));
  const b = Math.min(total, Math.max(de, ate));
  if (!(b - a > 1e-3)) return null;
  const em = (s: number): Par => pontoNoEixo(pontos, acum, s, 'adiante')?.p ?? [pontos[0][0], pontos[0][1]];
  const saida: Par[] = [em(a)];
  for (let i = 1; i < pontos.length - 1; i++) if (acum[i] > a && acum[i] < b) saida.push([pontos[i][0], pontos[i][1]]);
  saida.push(em(b));
  return saida;
}
