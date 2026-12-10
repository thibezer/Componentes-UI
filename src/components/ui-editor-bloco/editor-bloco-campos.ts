/**
 * Campos editáveis de cada tipo de parâmetro, elemento e ação (L4, puro): o formulário do editor é desenhado a partir
 * destas tabelas e a conversão do texto digitado para JSON acontece aqui. Nunca lança.
 */
import type { CampoEditor, ResultadoConversao } from './tipos';

const ID: CampoEditor = { chave: 'id', rotulo: 'Id', tipo: 'texto', dica: 'Letras, números e _' };
const ROTULO: CampoEditor = { chave: 'rotulo', rotulo: 'Rótulo', tipo: 'texto' };
const GRUPO: CampoEditor = { chave: 'grupo', rotulo: 'Grupo', tipo: 'texto' };
const FAIXA: CampoEditor[] = [
  { chave: 'min', rotulo: 'Mínimo', tipo: 'numero' },
  { chave: 'max', rotulo: 'Máximo', tipo: 'numero' },
  { chave: 'passo', rotulo: 'Passo', tipo: 'numero' }
];

export const TIPOS_PARAMETRO = ['linear', 'rotacao', 'inverter', 'visibilidade', 'consulta', 'texto', 'xy', 'ponto', 'polar'] as const;
export const TIPOS_ELEMENTO = ['Point', 'LineString', 'Polygon', 'Circle', 'Text', '@guia', '@acao'] as const;
export const TIPOS_ACAO = [
  'mover', 'escalar', 'girar', 'inverter', 'matriz', 'deslocar-paralelo', 'dividir', 'corredor', 'esticar', 'esticar-polar'
] as const;

export const CAMPOS_GERAL: CampoEditor[] = [
  { chave: 'nome', rotulo: 'Nome', tipo: 'texto' },
  { chave: 'versao', rotulo: 'Versão', tipo: 'numero' },
  { chave: 'descricao', rotulo: 'Descrição', tipo: 'texto' },
  { chave: 'unidade', rotulo: 'Unidade', tipo: 'selecao', opcoes: ['m', 'cm', 'mm', 'km', 'ft', 'in'] },
  { chave: 'guia', rotulo: 'Guia', tipo: 'selecao', opcoes: ['ponto', 'linha', 'poligono'] },
  { chave: 'pontoBase', rotulo: 'Ponto base [x, y]', tipo: 'lista-numero' },
  { chave: 'comportamento.escalaUniforme', rotulo: 'Escala uniforme', tipo: 'booleano' },
  { chave: 'comportamento.permitirExplodir', rotulo: 'Permitir explodir', tipo: 'booleano' },
  { chave: 'politicas.selecao', rotulo: 'Seleção', tipo: 'selecao', opcoes: ['grupo', 'membro'] },
  { chave: 'politicas.exclusaoMembro', rotulo: 'Excluir membro', tipo: 'selecao', opcoes: ['recusar', 'permitir'] }
];

export const CAMPOS_PARAMETRO: Record<(typeof TIPOS_PARAMETRO)[number], CampoEditor[]> = {
  linear: [ID, ROTULO, GRUPO, { chave: 'padrao', rotulo: 'Padrão', tipo: 'numero' }, ...FAIXA,
    { chave: 'unidade', rotulo: 'Unidade exibida', tipo: 'texto' }, { chave: 'formula', rotulo: 'Fórmula', tipo: 'texto', dica: 'Ex.: largura * 0,2' }],
  rotacao: [ID, ROTULO, GRUPO, { chave: 'padrao', rotulo: 'Padrão (°)', tipo: 'numero' }, ...FAIXA],
  inverter: [ID, ROTULO, GRUPO, { chave: 'padrao', rotulo: 'Padrão', tipo: 'booleano' }],
  visibilidade: [ID, ROTULO, GRUPO, { chave: 'estados', rotulo: 'Estados (vírgula)', tipo: 'lista-texto' }, { chave: 'padrao', rotulo: 'Padrão', tipo: 'texto' }],
  consulta: [ID, ROTULO, GRUPO, { chave: 'padrao', rotulo: 'Linha padrão da tabela', tipo: 'texto' }],
  texto: [ID, ROTULO, GRUPO, { chave: 'padrao', rotulo: 'Padrão', tipo: 'texto' }, { chave: 'maxCaracteres', rotulo: 'Máx. de caracteres', tipo: 'numero' }],
  xy: [ID, ROTULO, GRUPO, { chave: 'padrao', rotulo: 'Padrão [x, y]', tipo: 'lista-numero' }, ...FAIXA],
  ponto: [ID, ROTULO, GRUPO, { chave: 'padrao', rotulo: 'Padrão [x, y]', tipo: 'lista-numero' }, ...FAIXA],
  polar: [ID, ROTULO, GRUPO, { chave: 'padrao', rotulo: 'Padrão { distancia, angulo }', tipo: 'json' }, ...FAIXA]
};

export const CAMPOS_ELEMENTO: CampoEditor[] = [
  ID,
  { chave: 'geometria', rotulo: 'Geometria (JSON ou "@guia"/"@acao")', tipo: 'json' },
  { chave: 'camadaId', rotulo: 'Camada', tipo: 'texto' },
  { chave: 'nome', rotulo: 'Nome', tipo: 'texto', dica: '{chave}, {n}, {n:3}, {n+inicio}, {parametro}, {@area:1}' },
  { chave: 'estilo', rotulo: 'Estilo (JSON)', tipo: 'json' },
  { chave: 'propriedades', rotulo: 'Propriedades (JSON)', tipo: 'json' },
  { chave: 'bloqueada', rotulo: 'Bloqueada', tipo: 'booleano' },
  { chave: 'auxiliar', rotulo: 'Auxiliar (não vira feição)', tipo: 'booleano' },
  { chave: 'fixo', rotulo: 'Fixo (ignora as ações)', tipo: 'booleano' },
  { chave: 'estado', rotulo: 'Estados em que aparece (vírgula)', tipo: 'lista-texto' }
];

const ELS: CampoEditor = { chave: 'elementos', rotulo: 'Elementos (vírgula)', tipo: 'lista-texto' };
const PARAM = (rotulo = 'Parâmetro'): CampoEditor => ({ chave: 'parametro', rotulo, tipo: 'texto' });
const BASE: CampoEditor = { chave: 'base', rotulo: 'Base [x, y]', tipo: 'lista-numero' };
const JANELA: CampoEditor = { chave: 'janela', rotulo: 'Janela [x0, y0, x1, y1]', tipo: 'lista-numero' };
const GERA: CampoEditor = { chave: 'gera', rotulo: 'Elemento gerado', tipo: 'texto' };
const DE: CampoEditor = { chave: 'de', rotulo: 'De ("@guia" ou elemento)', tipo: 'texto' };

export const CAMPOS_ACAO: Record<(typeof TIPOS_ACAO)[number], CampoEditor[]> = {
  mover: [ELS, PARAM('Parâmetro linear'), { chave: 'direcao', rotulo: 'Direção [x, y]', tipo: 'lista-numero' }],
  escalar: [ELS, PARAM('Parâmetro linear'), BASE],
  girar: [ELS, PARAM('Parâmetro de rotação'), BASE],
  inverter: [ELS, PARAM('Parâmetro inverter'), { chave: 'eixo', rotulo: 'Eixo', tipo: 'selecao', opcoes: ['horizontal', 'vertical'] }, BASE],
  matriz: [
    { chave: 'elemento', rotulo: 'Elemento', tipo: 'texto' },
    { chave: 'modo', rotulo: 'Modo', tipo: 'selecao', opcoes: ['retangular', 'ao-longo-da-guia'] },
    { chave: 'contagem', rotulo: 'Contagem', tipo: 'expr' }, { chave: 'passo', rotulo: 'Passo', tipo: 'expr' },
    { chave: 'linhas', rotulo: 'Linhas', tipo: 'expr' }, { chave: 'passoLinha', rotulo: 'Passo da linha', tipo: 'expr' },
    { chave: 'inicio', rotulo: 'Início', tipo: 'expr' }, { chave: 'alinhar', rotulo: 'Alinhar à guia', tipo: 'booleano' }
  ],
  'deslocar-paralelo': [DE, { chave: 'distancia', rotulo: 'Distância', tipo: 'expr' },
    { chave: 'lados', rotulo: 'Lados (esquerda, direita)', tipo: 'lista-texto' }, GERA],
  dividir: [DE, { chave: 'partes', rotulo: 'Partes', tipo: 'expr' }, { chave: 'comprimento', rotulo: 'Comprimento', tipo: 'expr' },
    { chave: 'angulo', rotulo: 'Ângulo', tipo: 'expr', dica: 'Ex.: @angulo + 90' }, { chave: 'maximo', rotulo: 'Máximo de peças', tipo: 'expr' }, GERA],
  corredor: [DE, { chave: 'largura', rotulo: 'Largura', tipo: 'expr' }, { chave: 'deslocamento', rotulo: 'Deslocamento', tipo: 'expr' },
    { chave: 'limiteMitra', rotulo: 'Limite da mitra', tipo: 'expr' }, GERA],
  esticar: [ELS, JANELA, { chave: 'dx', rotulo: 'dx', tipo: 'expr' }, { chave: 'dy', rotulo: 'dy', tipo: 'expr' }],
  'esticar-polar': [ELS, JANELA, BASE, { chave: 'distancia', rotulo: 'Distância', tipo: 'expr' }, { chave: 'angulo', rotulo: 'Ângulo', tipo: 'expr' }]
};

const MAX_TEXTO = 200000;

/** Campos do tipo informado (vazio se o tipo for desconhecido). */
export function camposDe(secao: 'geral' | 'parametros' | 'elementos' | 'acoes', tipo: string | undefined): CampoEditor[] {
  if (secao === 'geral') return CAMPOS_GERAL;
  if (secao === 'elementos') return CAMPOS_ELEMENTO;
  const tabela = (secao === 'parametros' ? CAMPOS_PARAMETRO : CAMPOS_ACAO) as Record<string, CampoEditor[]>;
  return typeof tipo === 'string' && Object.prototype.hasOwnProperty.call(tabela, tipo) ? tabela[tipo] : [];
}

/** O valor do JSON como o campo o mostra. */
export function textoDoCampo(campo: CampoEditor, valor: unknown): string {
  try {
    if (valor === undefined || valor === null) return '';
    switch (campo.tipo) {
      case 'lista-texto':
      case 'lista-numero':
        return Array.isArray(valor) ? valor.join(', ') : '';
      case 'json':
        return typeof valor === 'string' ? valor : JSON.stringify(valor);
      default:
        return String(valor);
    }
  } catch {
    return '';
  }
}

/** Texto digitado → valor do JSON. Texto vazio vira `undefined` (a chave sai do JSON). */
export function converterCampo(campo: CampoEditor, entrada: string | boolean): ResultadoConversao {
  try {
    if (campo.tipo === 'booleano') return { ok: true, valor: entrada === true ? true : undefined };
    const t = typeof entrada === 'string' ? entrada.trim() : '';
    if (t === '') return { ok: true, valor: undefined };
    if (t.length > MAX_TEXTO) return { ok: false, erro: 'texto grande demais' };
    switch (campo.tipo) {
      case 'numero': {
        const n = Number(t.replace(',', '.'));
        return Number.isFinite(n) ? { ok: true, valor: n } : { ok: false, erro: 'número inválido' };
      }
      case 'lista-numero': {
        const ns = t.split(/[;,\s]+/).filter(Boolean).map((p) => Number(p.replace(',', '.')));
        return ns.length > 0 && ns.every(Number.isFinite) ? { ok: true, valor: ns } : { ok: false, erro: 'lista de números inválida' };
      }
      case 'lista-texto': {
        const ps = t.split(',').map((p) => p.trim()).filter(Boolean);
        return ps.length > 0 ? { ok: true, valor: ps } : { ok: true, valor: undefined };
      }
      case 'json':
        // "@guia" e "@acao" são valores de texto válidos para a geometria
        if (campo.chave === 'geometria' && (t === '@guia' || t === '@acao')) return { ok: true, valor: t };
        return { ok: true, valor: JSON.parse(t) as unknown };
      case 'expr': {
        const n = Number(t.replace(',', '.'));
        return { ok: true, valor: Number.isFinite(n) && /^[-+]?[\d.,]+$/.test(t) ? n : t };
      }
      default:
        return { ok: true, valor: t };
    }
  } catch {
    return { ok: false, erro: campo.tipo === 'json' ? 'JSON inválido' : 'valor inválido' };
  }
}
