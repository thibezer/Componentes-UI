/* Estilo padrão das cotas, saneamento de entradas externas e texto da medida. L2, puro. */

import type { LatLonPar } from '../feature_types';
import { TIPOS_COTA, type Cota, type EstiloCota, type TipoCota, type VinculoCota } from './tipos';

const COMUM = {
  distancia: null, tipoSeta: 'seta', posicaoTexto: 'acima', casas: 2, casasAngulo: 1, fatorEscala: 1,
  separadorDecimal: ',', prefixo: '', cor: '#facc15', corTexto: '', espessura: 1
} as const;

export const ESTILO_COTA_PX: Readonly<EstiloCota> = Object.freeze({
  ...COMUM, unidade: 'px', sufixo: ' m', folgaChamada: 4, sobraChamada: 6, tamanhoSeta: 9, alturaTexto: 12, afastamentoTexto: 3
});

export const ESTILO_COTA_M: Readonly<EstiloCota> = Object.freeze({
  ...COMUM, unidade: 'm', sufixo: ' m', folgaChamada: 0.3, sobraChamada: 0.5, tamanhoSeta: 0.8, alturaTexto: 1, afastamentoTexto: 0.25
});

const MEDIDAS = ['folgaChamada', 'sobraChamada', 'tamanhoSeta', 'alturaTexto', 'afastamentoTexto', 'espessura'] as const;
const finito = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Só as chaves conhecidas com valor válido; o resto é descartado. */
export function sanearEstiloCota(entrada: unknown): Partial<EstiloCota> {
  if (!entrada || typeof entrada !== 'object') return {};
  const e = entrada as Record<string, unknown>;
  const s: Record<string, unknown> = {};
  if (e.unidade === 'px' || e.unidade === 'm') s.unidade = e.unidade;
  if (e.distancia === null || (finito(e.distancia) && e.distancia >= 0)) s.distancia = e.distancia;
  for (const k of MEDIDAS) if (finito(e[k]) && (e[k] as number) >= 0) s[k] = e[k];
  if (e.tipoSeta === 'seta' || e.tipoSeta === 'traco' || e.tipoSeta === 'ponto' || e.tipoSeta === 'nenhuma') s.tipoSeta = e.tipoSeta;
  if (e.posicaoTexto === 'acima' || e.posicaoTexto === 'centro') s.posicaoTexto = e.posicaoTexto;
  for (const k of ['casas', 'casasAngulo'] as const) if (finito(e[k])) s[k] = Math.min(8, Math.max(0, Math.round(e[k] as number)));
  if (finito(e.fatorEscala) && e.fatorEscala > 0) s.fatorEscala = e.fatorEscala;
  if (e.separadorDecimal === ',' || e.separadorDecimal === '.') s.separadorDecimal = e.separadorDecimal;
  for (const k of ['prefixo', 'sufixo', 'cor', 'corTexto'] as const) if (typeof e[k] === 'string') s[k] = (e[k] as string).slice(0, 40);
  return s as Partial<EstiloCota>;
}

/** Estilo final: padrão da unidade escolhida + geral + o da própria cota. */
export function resolverEstiloCota(geral: Partial<EstiloCota>, propria?: Partial<EstiloCota>): EstiloCota {
  const unidade = propria?.unidade ?? geral.unidade ?? 'px';
  return { ...(unidade === 'm' ? ESTILO_COTA_M : ESTILO_COTA_PX), ...geral, ...propria };
}

function par(v: unknown): LatLonPar | null {
  return Array.isArray(v) && finito(v[0]) && finito(v[1]) && Math.abs(v[0]) <= 90 && Math.abs(v[1]) <= 180 ? [v[0], v[1]] : null;
}

function vinculo(v: unknown): VinculoCota | null {
  const o = v as VinculoCota | null;
  return o && typeof o.camadaId === 'string' && typeof o.id === 'string' && Number.isInteger(o.indice) && o.indice >= 0 && Number.isInteger(o.total)
    ? { camadaId: o.camadaId, id: o.id, indice: o.indice, total: o.total }
    : null;
}

/** Cota válida ou `null` (tipo, número de pontos e coordenadas conferidos). */
export function sanearCota(entrada: unknown, idPadrao: string): Cota | null {
  if (!entrada || typeof entrada !== 'object') return null;
  const e = entrada as Record<string, unknown>;
  const tipo = (TIPOS_COTA as readonly string[]).includes(e.tipo as string) ? (e.tipo as TipoCota) : null;
  const n = tipo === 'angular' ? 3 : 2;
  const pontos = Array.isArray(e.pontos) ? e.pontos.map(par) : [];
  const posicao = par(e.posicao);
  if (!tipo || !posicao || pontos.length !== n || pontos.some((p) => !p)) return null;
  const cota: Cota = { id: typeof e.id === 'string' && e.id ? e.id : idPadrao, tipo, pontos: pontos as LatLonPar[], posicao };
  if (typeof e.texto === 'string' && e.texto) cota.texto = e.texto.slice(0, 200);
  if (Array.isArray(e.vinculos)) cota.vinculos = e.vinculos.slice(0, n).map(vinculo);
  const estilo = sanearEstiloCota(e.estilo);
  if (Object.keys(estilo).length) cota.estilo = estilo;
  return cota;
}

/** `valor` em metros (lineares) ou graus (angular) → texto da cota. */
export function textoDaCota(cota: Pick<Cota, 'tipo' | 'texto'>, valor: number, e: EstiloCota): string {
  const angular = cota.tipo === 'angular';
  const numero = (angular ? valor : valor * e.fatorEscala).toFixed(angular ? e.casasAngulo : e.casas).replace('.', e.separadorDecimal);
  const medida = angular ? `${numero}°` : `${e.prefixo}${numero}${e.sufixo}`;
  return cota.texto ? cota.texto.split('<>').join(medida) : medida;
}
