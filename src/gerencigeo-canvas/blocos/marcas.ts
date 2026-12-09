/*
 * Marcas de bloco nas `propriedades` das feições (L2, puro). As feições do bloco são planas e GeoJSON-compatíveis; o que
 * as liga é um conjunto de chaves `grupo_*`. A leitura é TOLERANTE: aceita o formato que o app já gravou (`grupo_id`,
 * `grupo_tipo`, `grupo_papel`, `grupo_params` como objeto ou como texto JSON; `nome_auto`; `grupo_geo`) e o formato novo
 * (`grupo_chave`, `grupo_versao`, `grupo_xf`, `grupo_sig`, `grupo_gerado`). Dado antigo ou malformado nunca lança.
 * `grupo_geo` (legado) nunca é reescrito por aqui.
 */
import type { Feicao } from '../feature_types';
import type { MarcasBloco, TransformacaoInstancia, ValoresParametros } from './tipos';

export const PAPEL_MESTRE = 'mestre';

const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const texto = (v: unknown): string | undefined => {
  if (typeof v === 'string' && v.trim()) return v;
  if (fin(v)) return String(v);
  return undefined;
};

function objeto(v: unknown): Record<string, unknown> | undefined {
  if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  if (typeof v === 'string' && v.trim().startsWith('{')) {
    try {
      const o = JSON.parse(v) as unknown;
      return o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, unknown>) : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/** Só valores simples (número finito, texto, booleano); chaves perigosas (`__proto__`) ficam de fora. */
export function sanearValores(bruto: unknown): ValoresParametros | undefined {
  const o = objeto(bruto);
  if (!o) return undefined;
  const saida: ValoresParametros = {};
  for (const k of Object.keys(o)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    const v = o[k];
    if (fin(v) || typeof v === 'string' || typeof v === 'boolean') saida[k] = v;
  }
  return saida;
}

const ESCALA_MIN = 0.001;
const ESCALA_MAX = 1000;

/** Transformação da instância saneada; `undefined` quando é a identidade. */
export function sanearXf(bruto: unknown): TransformacaoInstancia | undefined {
  const o = objeto(bruto);
  if (!o) return undefined;
  const xf: TransformacaoInstancia = {};
  if (fin(o.rotacao) && o.rotacao !== 0) xf.rotacao = o.rotacao;
  const limitar = (n: unknown): number | undefined => (fin(n) && n > 0 ? Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, n)) : undefined);
  const ex = limitar(o.escalaX);
  const ey = limitar(o.escalaY);
  if (ex !== undefined && ex !== 1) xf.escalaX = ex;
  if (ey !== undefined && ey !== 1) xf.escalaY = ey;
  if (o.espelhoX === true) xf.espelhoX = true;
  if (o.espelhoY === true) xf.espelhoY = true;
  return Object.keys(xf).length > 0 ? xf : undefined;
}

function sanearGerado(bruto: unknown): Record<string, string> | undefined {
  const o = objeto(bruto);
  if (!o) return undefined;
  const saida: Record<string, string> = {};
  for (const k of Object.keys(o)) {
    if (k === '__proto__') continue;
    if (typeof o[k] === 'string') saida[k] = o[k] as string;
  }
  return saida;
}

/** As marcas de bloco da feição, ou `null` se ela não é de bloco (ou as marcas estão incompletas). */
export function lerMarcasDeBloco(f: Pick<Feicao, 'propriedades'> | null | undefined): MarcasBloco | null {
  const p = f?.propriedades;
  if (!p || typeof p !== 'object') return null;
  const grupoId = texto(p.grupo_id);
  const tipo = texto(p.grupo_tipo);
  const papel = texto(p.grupo_papel);
  if (!grupoId || !tipo || !papel) return null;
  const versao = fin(p.grupo_versao) && p.grupo_versao >= 1 ? Math.floor(p.grupo_versao) : undefined;
  const marcas: MarcasBloco = { grupoId, tipo, papel, legado: versao === undefined };
  const chave = texto(p.grupo_chave);
  if (chave !== undefined) marcas.chave = chave;
  if (versao !== undefined) marcas.versao = versao;
  const params = sanearValores(p.grupo_params);
  if (params) marcas.params = params;
  const xf = sanearXf(p.grupo_xf);
  if (xf) marcas.xf = xf;
  if (typeof p.grupo_sig === 'string' && p.grupo_sig) marcas.sig = p.grupo_sig;
  const gerado = sanearGerado(p.grupo_gerado);
  if (gerado) marcas.gerado = gerado;
  return marcas;
}

export const ehMestre = (m: Pick<MarcasBloco, 'papel'> | null | undefined): boolean => !!m && m.papel === PAPEL_MESTRE;

/** Remove todas as marcas (`grupo_*` e o legado `nome_auto`): a feição volta a ser comum. Devolve cópia. */
export function semMarcasDeBloco(propriedades: Record<string, unknown> | undefined): Record<string, unknown> {
  const saida: Record<string, unknown> = {};
  for (const k of Object.keys(propriedades ?? {})) {
    if (k.startsWith('grupo_') || k === 'nome_auto') continue;
    saida[k] = (propriedades as Record<string, unknown>)[k];
  }
  return saida;
}

export interface MarcasParaEscrever {
  grupoId: string;
  tipo: string;
  papel: string;
  chave?: string;
  versao?: number;
  params?: ValoresParametros;
  xf?: TransformacaoInstancia;
  sig?: string;
  gerado?: Record<string, string>;
}

/**
 * Cópia de `propriedades` com as marcas gravadas. `grupo_params` mantém a forma de origem (se já era texto JSON, continua
 * texto). Chaves que não vêm em `marcas` (e `grupo_xf` vazio) saem; `grupo_geo` e o resto não são tocados.
 */
export function escreverMarcas(propriedades: Record<string, unknown> | undefined, marcas: MarcasParaEscrever): Record<string, unknown> {
  const base = { ...(propriedades ?? {}) };
  const eraTexto = typeof base.grupo_params === 'string';
  for (const k of ['grupo_chave', 'grupo_versao', 'grupo_params', 'grupo_xf', 'grupo_sig', 'grupo_gerado', 'grupo_orfao']) delete base[k];
  base.grupo_id = marcas.grupoId;
  base.grupo_tipo = marcas.tipo;
  base.grupo_papel = marcas.papel;
  if (marcas.chave !== undefined) base.grupo_chave = marcas.chave;
  if (marcas.versao !== undefined) base.grupo_versao = marcas.versao;
  if (marcas.params) base.grupo_params = eraTexto ? JSON.stringify(marcas.params) : { ...marcas.params };
  if (marcas.xf) base.grupo_xf = { ...marcas.xf };
  if (marcas.sig) base.grupo_sig = marcas.sig;
  if (marcas.gerado) base.grupo_gerado = { ...marcas.gerado };
  return base;
}
