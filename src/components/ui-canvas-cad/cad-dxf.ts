/* Cola entre o <ui-canvas-cad> e o DXF puro (`gerencigeo-canvas/dxf`). */

import {
  exportarDxf, importarDxf, importarDxfAsync,
  type OpcoesExportarDxf, type OpcoesImportarDxf, type ResultadoExportacaoDxf, type ResultadoImportacaoDxf
} from '../../gerencigeo-canvas/dxf';
import type { Feicao } from '../../gerencigeo-canvas/feature_types';
import type { OpcoesCamadaFeicoes, ResultadoLote, LoteFeicoes } from './cad-feicoes-tipos';

export interface OpcoesImportarDxfCad extends OpcoesImportarDxf {
  /** Prefixo do id das camadas criadas no canvas (padrão `dxf:`), para não colidir com as do app. */
  prefixoCamada?: string;
}

export interface OpcoesExportarDxfCad extends OpcoesExportarDxf {
  /** Camadas a exportar (padrão: todas as camadas de feições). */
  camadas?: string[];
  /** Exporta só a seleção atual. */
  somenteSelecao?: boolean;
}

export interface ResultadoImportacaoDxfCad extends ResultadoImportacaoDxf {
  /** Ids das camadas do canvas que receberam feições. */
  camadasCanvas: string[];
}

export interface HospedeiroDxf {
  adicionar(camadaId: string, lote: LoteFeicoes, opcoes: OpcoesCamadaFeicoes): ResultadoLote;
  ocultar(camadaId: string): void;
  todas(): Feicao[];
  selecionadas(): Feicao[];
}

let importacoes = 0;

type Conteudo = string | ArrayBuffer | Uint8Array;

/** ids únicos por importação: importar de novo acrescenta, sem sobrescrever o que já está no canvas. */
const comIds = (opcoes: OpcoesImportarDxfCad): OpcoesImportarDxfCad =>
  ({ ...opcoes, prefixoId: opcoes?.prefixoId ?? `dxf${Date.now().toString(36)}-${++importacoes}-` });

export function importarDxfNoCanvas(h: HospedeiroDxf, conteudo: Conteudo, opcoes: OpcoesImportarDxfCad): ResultadoImportacaoDxfCad {
  return aplicar(h, importarDxf(conteudo, comIds(opcoes)), opcoes);
}

export async function importarDxfNoCanvasAsync(h: HospedeiroDxf, conteudo: Conteudo, opcoes: OpcoesImportarDxfCad): Promise<ResultadoImportacaoDxfCad> {
  return aplicar(h, await importarDxfAsync(conteudo, comIds(opcoes)), opcoes);
}

function aplicar(h: HospedeiroDxf, r: ResultadoImportacaoDxf, opcoes: OpcoesImportarDxfCad): ResultadoImportacaoDxfCad {
  const prefixo = typeof opcoes?.prefixoCamada === 'string' ? opcoes.prefixoCamada : 'dxf:';
  const camadasCanvas: string[] = [];
  let total = 0;
  for (const camada of r.camadas) {
    const id = prefixo + camada.nome;
    const nova = !h.todas().some((f) => f.camadaId === id);
    const lote = h.adicionar(id, { adicionar: camada.feicoes }, { nome: camada.nome });
    if (lote.adicionadas + lote.atualizadas > 0) camadasCanvas.push(id);
    else r.ignoradas['camada recusada'] = (r.ignoradas['camada recusada'] ?? 0) + camada.feicoes.length;
    // camada que o usuário já tem no canvas não é escondida por uma reimportação
    if (nova && !camada.visivel) h.ocultar(id);
    total += lote.adicionadas + lote.atualizadas;
  }
  return { ...r, total, camadasCanvas };
}

export function exportarDxfDoCanvas(h: HospedeiroDxf, opcoes?: OpcoesExportarDxfCad): ResultadoExportacaoDxf {
  const filtro = Array.isArray(opcoes?.camadas) ? new Set(opcoes!.camadas) : null;
  const lista = (opcoes?.somenteSelecao ? h.selecionadas() : h.todas())
    .filter((f) => f && !f.oculta && (!filtro || filtro.has(f.camadaId)))
    // a camada importada volta ao DXF com o nome original
    .map((f) => ({ ...f, camadaId: String(f.camadaId).replace(/^dxf:/, '') }));
  return exportarDxf(lista, opcoes);
}
