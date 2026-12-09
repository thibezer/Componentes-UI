/*
 * Pontos de controle (L2, puro): os parâmetros compostos Point, Polar e XY. Na definição eles viram dois parâmetros escalares
 * (então tabela, fórmulas, inspetor e assinatura funcionam sem mudança) mais um `ControleBloco` que diz como os dois formam um
 * ponto. Aqui ficam a expansão (usada por `validarDefinicao`) e as contas de posição, para o app/canvas desenhar o grip e
 * traduzir o arraste em valores. Nunca lança.
 */
import type { GeometriaFeicao, Par } from '../feature_types';
import { ESPACO_GEOGRAFICO } from '../espaco/espaco_geografico';
import type { Espaco } from '../espaco/espaco_tipos';
import { aplicar, inverter } from '../espaco/espaco_matriz';
import { sanearParametros } from './esquema';
import { origemDaGuia } from './gesto';
import { metrosPorUnidade } from './unidade';
import { localParaMapa, mapaParaLocal, matrizDaInstancia } from './transformacao';
import type { ControleBloco, DefinicaoBloco, TransformacaoInstancia, ValoresParametros } from './tipos';

const GRAU = Math.PI / 180;
const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
export interface ControleNoMapa {
  id: string;
  tipo: ControleBloco['tipo'];
  rotulo?: string;
  /** Onde desenhar o grip, no espaço do mapa. */
  coordenada: Par;
}

export interface ContextoControles {
  parametros?: unknown;
  xf?: TransformacaoInstancia;
  espaco?: Espaco;
}

/** Posição local (referencial da definição) do ponto que o controle representa. */
function localDoControle(c: ControleBloco, v: ValoresParametros, def: DefinicaoBloco): Par | null {
  const a = v[c.ids[0]];
  const b = v[c.ids[1]];
  if (!fin(a) || !fin(b)) return null;
  if (c.tipo === 'polar') return [def.pontoBase[0] + a * Math.cos(b * GRAU), def.pontoBase[1] + a * Math.sin(b * GRAU)];
  return [def.pontoBase[0] + a, def.pontoBase[1] + b];
}

/** Onde estão os controles da instância no mapa (para o app ou o canvas desenhar os grips). `[]` se algo for inválido. */
export function controlesDoBloco(def: DefinicaoBloco, guia: GeometriaFeicao, ctx: ContextoControles = {}): ControleNoMapa[] {
  try {
    const origem = origemDaGuia(guia);
    if (!origem || !def.controles?.length) return [];
    const espaco = ctx.espaco ?? ESPACO_GEOGRAFICO;
    const { valores } = sanearParametros(def, ctx.parametros);
    const M = matrizDaInstancia(def, ctx.xf);
    const saida: ControleNoMapa[] = [];
    for (const c of def.controles) {
      const l = localDoControle(c, valores, def);
      if (!l) continue;
      const [x, y] = aplicar(M, l);
      const g = localParaMapa({ tipo: 'Point', coordenada: [x * metrosPorUnidade(def.unidade), y * metrosPorUnidade(def.unidade)] }, origem, espaco);
      if (g.tipo === 'Point') saida.push({ id: c.id, tipo: c.tipo, ...(c.rotulo ? { rotulo: c.rotulo } : {}), coordenada: g.coordenada });
    }
    return saida;
  } catch {
    return [];
  }
}

/**
 * Valores dos dois parâmetros do controle `controleId` para o grip arrastado até `ponto` (no mapa). `null` se o controle não
 * existe, o ponto é inválido ou (polar) o ponto cai sobre a base, sem direção. Os valores ainda passam pelo saneamento
 * (min/max) ao editar o bloco.
 */
export function valoresDoControle(
  def: DefinicaoBloco, controleId: string, guia: GeometriaFeicao, ponto: Par, ctx: ContextoControles = {}
): ValoresParametros | null {
  try {
    const c = def.controles?.find((k) => k.id === controleId);
    const origem = origemDaGuia(guia);
    if (!c || !origem || !Array.isArray(ponto) || !fin(ponto[0]) || !fin(ponto[1])) return null;
    const espaco = ctx.espaco ?? ESPACO_GEOGRAFICO;
    const inv = inverter(matrizDaInstancia(def, ctx.xf));
    if (!inv) return null;
    const m = mapaParaLocal({ tipo: 'Point', coordenada: ponto }, origem, espaco);
    if (m.tipo !== 'Point') return null;
    const f = metrosPorUnidade(def.unidade);
    const [x, y] = aplicar(inv, [m.coordenada[0] / f, m.coordenada[1] / f]);
    const dx = x - def.pontoBase[0];
    const dy = y - def.pontoBase[1];
    const r6 = (n: number): number => Math.round(n * 1e6) / 1e6; // tira o ruído de ponto flutuante da ida e volta
    if (c.tipo !== 'polar') return { [c.ids[0]]: r6(dx), [c.ids[1]]: r6(dy) };
    const d = Math.hypot(dx, dy);
    if (!(d > 1e-9)) return null;
    return { [c.ids[0]]: r6(d), [c.ids[1]]: r6((((Math.atan2(dy, dx) / GRAU) % 360) + 360) % 360) };
  } catch {
    return null;
  }
}
