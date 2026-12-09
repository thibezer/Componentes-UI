/**
 * Prévia do bloco em edição (L4, puro, sem DOM): valida o rascunho, gera o bloco com uma guia de exemplo e devolve as
 * figuras em metros, prontas para o SVG. Nunca lança; definição inválida volta como `ok: false` com os erros.
 */
import { avaliarBloco, validarDefinicao, type DefinicaoBloco } from '../../gerencigeo-canvas/blocos';
import type { GeometriaFeicao, Par } from '../../gerencigeo-canvas/feature_types';
import { ESPACO_GEOGRAFICO } from '../../gerencigeo-canvas/espaco/espaco_geografico';
import type { FormaPrevia, ResultadoPrevia } from './tipos';

const REFERENCIA: Par = [-23.55, -46.63];
const COR_SEGURA = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\))$/i;

/** Guia de exemplo (em metros): o ponto de inserção, uma linha de 20 m ou um retângulo de 20 × 12 m. */
function guiaDeExemplo(guia: DefinicaoBloco['guia']): GeometriaFeicao {
  const pl = ESPACO_GEOGRAFICO.planoLocal(REFERENCIA);
  const p = (x: number, y: number): Par => pl.deXY([x, y]);
  if (guia === 'ponto') return { tipo: 'Point', coordenada: p(0, 0) };
  if (guia === 'linha') return { tipo: 'LineString', coordenadas: [p(0, 0), p(20, 0)] };
  return { tipo: 'Polygon', aneis: [[p(0, 0), p(20, 0), p(20, 12), p(0, 12)]] };
}

/** Cor do traço do elemento se for uma cor simples e segura (nunca vira CSS arbitrário); senão `undefined`. */
function corSegura(v: unknown): string | undefined {
  return typeof v === 'string' && v.length <= 40 && COR_SEGURA.test(v.trim()) ? v.trim() : undefined;
}

const VAZIA: [number, number, number, number] = [-5, -5, 5, 5];

function caixaDe(formas: readonly FormaPrevia[]): [number, number, number, number] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const ponto = (x: number, y: number, r = 0): void => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    x0 = Math.min(x0, x - r);
    y0 = Math.min(y0, y - r);
    x1 = Math.max(x1, x + r);
    y1 = Math.max(y1, y + r);
  };
  for (const f of formas) {
    if (f.tipo === 'circulo' && f.pontos[0]) ponto(f.pontos[0][0], f.pontos[0][1], f.raio ?? 0);
    else for (const p of f.pontos) ponto(p[0], p[1]);
  }
  if (!(x1 >= x0) || !(y1 >= y0)) return [...VAZIA];
  // nunca uma caixa degenerada (um ponto só): garante um respiro mínimo
  const lx = Math.max(x1 - x0, 2);
  const ly = Math.max(y1 - y0, 2);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return [cx - lx / 2, cy - ly / 2, cx + lx / 2, cy + ly / 2];
}

/**
 * `valores` são os parâmetros de teste (saneados pelo motor). `xf` é a transformação de exemplo da instância (guia de ponto).
 */
export function gerarPrevia(rascunho: unknown, valores?: Record<string, unknown>, xf?: Record<string, unknown>): ResultadoPrevia {
  const vazio = (erros: string[]): ResultadoPrevia => ({ ok: false, formas: [], caixa: [...VAZIA], erros, avisos: [] });
  try {
    const v = validarDefinicao(rascunho);
    if (!v.ok || !v.definicao) return vazio(v.erros);
    const def = v.definicao;
    const a = avaliarBloco(def, { guia: guiaDeExemplo(def.guia), parametros: valores, xf });
    if (!a.ok) return vazio([`${a.motivo}: ${a.detalhe}`]);
    const pl = ESPACO_GEOGRAFICO.planoLocal(REFERENCIA);
    const cores = new Map(def.elementos.map((e) => [e.id, corSegura(e.estilo?.corTraco) ?? corSegura(e.estilo?.corPreenchimento)]));
    const formas: FormaPrevia[] = [];
    for (const m of a.membros) {
      const g = m.geometria;
      const cor = cores.get(m.elemento);
      const base = { elemento: m.elemento, ...(cor ? { cor } : {}) };
      switch (g.tipo) {
        case 'Point': formas.push({ ...base, tipo: 'ponto', pontos: [pl.paraXY(g.coordenada)] }); break;
        case 'Text': formas.push({ ...base, tipo: 'texto', pontos: [pl.paraXY(g.coordenada)], texto: g.texto }); break;
        case 'Circle': formas.push({ ...base, tipo: 'circulo', pontos: [pl.paraXY(g.centro)], raio: g.raioMetros }); break;
        case 'LineString': formas.push({ ...base, tipo: 'linha', pontos: g.coordenadas.map((c) => pl.paraXY(c)) }); break;
        case 'Polygon': formas.push({ ...base, tipo: 'poligono', pontos: (g.aneis[0] ?? []).map((c) => pl.paraXY(c)) }); break;
      }
    }
    return { ok: true, formas, caixa: caixaDe(formas), erros: [], avisos: a.avisos };
  } catch (e) {
    return vazio([e instanceof Error ? e.message : String(e)]);
  }
}
