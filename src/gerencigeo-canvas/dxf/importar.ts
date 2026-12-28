/* DXF ASCII → feições, separadas pelas camadas do desenho. Nunca lança: entrada ruim vira `erro` ou `ignoradas`. */

import { criarLinha, type Feicao, type GeometriaFeicao } from '../feature_types';
import { aciParaHex } from './cores_aci';
import { lerDocumento } from './leitor_pares';
import { extrairPrimitivas, limparTexto, type Forma } from './primitivas';
import { METROS_POR_GRAU, paraLatLon, sistemaValido, type XY } from './sistema';
import type { CamadaDxf, ErroDxf, OpcoesImportarDxf, ResultadoImportacaoDxf, SistemaDxf } from './tipos';

/** `$INSUNITS` → metros por unidade. */
const UNIDADES: Record<number, number> = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 7: 1000, 10: 0.9144, 14: 0.1 };
const LIMITE_PADRAO = 100000;

const falha = (erro: ErroDxf): ResultadoImportacaoDxf => ({ camadas: [], total: 0, ignoradas: {}, truncado: false, erro });

function geometria(f: Forma, sistema: SistemaDxf, escala: number): GeometriaFeicao | null {
  const par = (p: XY) => paraLatLon(p, sistema, escala);
  if (f.tipo === 'ponto' || f.tipo === 'texto') {
    const coordenada = par(f.p);
    if (!coordenada) return null;
    return f.tipo === 'ponto' ? { tipo: 'Point', coordenada } : { tipo: 'Text', coordenada, texto: f.texto };
  }
  if (f.tipo === 'circulo') {
    const centro = par(f.centro);
    const raioMetros = f.raio * (sistema.tipo === 'geografico' ? METROS_POR_GRAU : escala);
    return centro && raioMetros > 0 && Number.isFinite(raioMetros) ? { tipo: 'Circle', centro, raioMetros } : null;
  }
  const coordenadas = f.pontos.map(par);
  if (coordenadas.length < 2 || coordenadas.some((c) => !c)) return null;
  const pontos = coordenadas as [number, number][];
  return f.fechada && pontos.length >= 3 ? { tipo: 'Polygon', aneis: [pontos] } : criarLinha([pontos]);
}

/** Passos da importação: cede a cada lote para a versão assíncrona devolver o controle à tela. */
function* passos(entrada: string | ArrayBuffer | Uint8Array, opcoes: OpcoesImportarDxf): Generator<void, ResultadoImportacaoDxf> {
  const conteudo = typeof entrada === 'string' ? entrada : decodificarDxf(entrada);
  if (conteudo.trim() === '') return falha('arquivo-vazio');
  const dwg = /^AC1\d{3}/.exec(conteudo);
  if (dwg) return { ...falha('dwg-nao-suportado'), versaoDwg: dwg[0] };
  if (conteudo.startsWith('AutoCAD Binary DXF')) return falha('dxf-binario');
  const sistema = opcoes?.sistema;
  if (!sistemaValido(sistema)) return falha('sistema-obrigatorio');
  const doc = lerDocumento(conteudo);
  if (!doc) return falha('formato-invalido');

  const limite = Number.isInteger(opcoes.limiteFeicoes) && opcoes.limiteFeicoes! > 0 ? opcoes.limiteFeicoes! : LIMITE_PADRAO;
  const escala = Number.isFinite(opcoes.escala) && opcoes.escala! > 0
    ? opcoes.escala!
    : sistema.tipo === 'local' ? UNIDADES[doc.unidades] ?? 1 : 1;
  const prefixo = typeof opcoes.prefixoId === 'string' ? opcoes.prefixoId : 'dxf-';
  const { primitivas, ignoradas, truncado } = extrairPrimitivas(doc, limite);

  const corDaCamada = new Map<string, string>();
  const ocultas = new Set<string>();
  for (const [nome, { aci, congelada }] of doc.camadas) {
    if (aci < 0 || congelada) ocultas.add(limparTexto(nome));
    // 7 é branco/preto conforme o fundo: fica com o estilo padrão do canvas
    const cor = Math.abs(aci) === 7 ? undefined : aciParaHex(Math.abs(aci));
    if (cor) corDaCamada.set(limparTexto(nome), cor);
  }

  const camadas = new Map<string, CamadaDxf>();
  let total = 0;
  let lidas = 0;
  for (const p of primitivas) {
    if (++lidas % 500 === 0) yield;
    const g = geometria(p.forma, sistema, escala);
    if (!g) { ignoradas[p.entidade] = (ignoradas[p.entidade] ?? 0) + 1; continue; }
    const nome = limparTexto(p.camada) || '0';
    let camada = camadas.get(nome);
    if (!camada) {
      camada = { nome, cor: corDaCamada.get(nome), visivel: !ocultas.has(nome), feicoes: [] };
      camadas.set(nome, camada);
    }
    const cor = typeof p.cor === 'string' ? p.cor : p.cor !== undefined && p.cor !== 7 ? aciParaHex(p.cor) : camada.cor;
    const feicao: Feicao = {
      id: `${prefixo}${++total}`,
      camadaId: nome,
      geometria: g,
      propriedades: { camadaDxf: nome, entidadeDxf: p.entidade }
    };
    if (p.z !== undefined && Number.isFinite(p.z)) feicao.propriedades.elevacao = p.z;
    if (cor) feicao.estilo = { corTraco: cor, corPreenchimento: cor };
    camada.feicoes.push(feicao);
  }
  const resultado: ResultadoImportacaoDxf = { camadas: [...camadas.values()], total, ignoradas: { ...ignoradas }, truncado };
  if (total === 0 && primitivas.length > 0) resultado.erro = 'coordenadas-fora-do-sistema';
  return resultado;
}

export function importarDxf(conteudo: string | ArrayBuffer | Uint8Array, opcoes: OpcoesImportarDxf): ResultadoImportacaoDxf {
  const it = passos(conteudo, opcoes);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}

/** Igual a `importarDxf`, convertendo em fatias de ~12 ms para a tela não travar em desenhos grandes. */
export async function importarDxfAsync(conteudo: string | ArrayBuffer | Uint8Array, opcoes: OpcoesImportarDxf): Promise<ResultadoImportacaoDxf> {
  const it = passos(conteudo, opcoes);
  let inicio = Date.now();
  let r = it.next();
  while (!r.done) {
    if (Date.now() - inicio > 12) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      inicio = Date.now();
    }
    r = it.next();
  }
  return r.value;
}

/** Bytes do arquivo → texto: UTF-8 quando válido; senão Windows-1252 (o padrão dos DXF antigos). */
export function decodificarDxf(bytes: ArrayBuffer | Uint8Array): string {
  if (!(bytes instanceof ArrayBuffer) && !ArrayBuffer.isView(bytes)) return '';
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
