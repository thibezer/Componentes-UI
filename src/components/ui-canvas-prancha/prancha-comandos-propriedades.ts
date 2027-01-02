import { paraMm, type UnidadePrancha } from '../../gerencigeo-canvas/espaco/espaco_plano';
import { compor, escala, inverter, rotacao, translacao, type Matriz2D } from '../../gerencigeo-canvas/espaco/espaco_matriz';
import { limitesNaFolha } from '../../gerencigeo-canvas/prancha/elemento_geometria';
import { caixaOrientada, pivoNaFolha, transformarElemento, transformarElementos } from '../../gerencigeo-canvas/prancha/elemento_transformacao';
import {
  comPropriedade, ehPropriedadeDeGeometria, ehPropriedadePrancha, rotacaoEmGraus
} from '../../gerencigeo-canvas/prancha/propriedades';
import type { ElementoGrafico } from '../../gerencigeo-canvas/prancha/tipos';
import type { ControladorPrancha } from './prancha-controlador';
import { definirRaiosCantosSelecao } from './prancha-comandos';

/*
 * Comandos dos painéis (Fase 6), sem DOM: `aplicarPropriedade` (o painel de propriedades) e `alterarElementos` (o painel
 * de camadas: ocultar, travar, renomear, mudar de camada). São ações do USUÁRIO: entram no histórico (rajadas no mesmo
 * campo viram um passo) e saem em `prancha-elemento-atualizado` com motivo `propriedades`.
 */

const numero = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v.replace(',', '.')) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

function caixaDe(sel: readonly ElementoGrafico[]): { x: number; y: number; largura: number; altura: number } | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const e of sel) {
    const l = limitesNaFolha(e);
    if (!l) continue;
    x0 = Math.min(x0, l.x); y0 = Math.min(y0, l.y); x1 = Math.max(x1, l.x + l.largura); y1 = Math.max(y1, l.y + l.altura);
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, largura: x1 - x0, altura: y1 - y0 } : null;
}

/** Elementos novos para um campo de geometria (em `mm`), ou `null` se o valor não serve. */
function comGeometria(sel: readonly ElementoGrafico[], id: string, nMm: number): ElementoGrafico[] | null {
  const caixa = caixaDe(sel);
  if (!caixa) return null;
  let m: Matriz2D | null = null;
  if (id === 'geometria.x') m = translacao(nMm - caixa.x, 0);
  else if (id === 'geometria.y') m = translacao(0, nMm - caixa.y);
  else if (id === 'geometria.largura' && nMm > 0 && caixa.largura > 0) {
    // Elemento único rotacionado: escala no referencial local para não introduzir cisalhamento
    if (sel.length === 1 && Math.abs(rotacaoEmGraus(sel[0]) % 90) > 1e-4) {
      const co = caixaOrientada(sel[0]);
      const inv = co ? inverter(co.quadro) : null;
      if (co && inv) {
        const dxLocal = co.max[0] - co.min[0];
        const largReal = Math.hypot(co.quadro.a * dxLocal, co.quadro.b * dxLocal);
        const centroLocal: [number, number] = [(co.min[0] + co.max[0]) / 2, (co.min[1] + co.max[1]) / 2];
        if (largReal > 1e-9) {
          const ml = compor(inv, escala(nMm / largReal, 1, centroLocal), co.quadro);
          return [transformarElemento(sel[0], ml)];
        }
      }
    }
    m = escala(nMm / caixa.largura, 1, [caixa.x, caixa.y]);
  } else if (id === 'geometria.altura' && nMm > 0 && caixa.altura > 0) {
    if (sel.length === 1 && Math.abs(rotacaoEmGraus(sel[0]) % 90) > 1e-4) {
      const co = caixaOrientada(sel[0]);
      const inv = co ? inverter(co.quadro) : null;
      if (co && inv) {
        const dyLocal = co.max[1] - co.min[1];
        const altReal = Math.hypot(co.quadro.c * dyLocal, co.quadro.d * dyLocal);
        const centroLocal: [number, number] = [(co.min[0] + co.max[0]) / 2, (co.min[1] + co.max[1]) / 2];
        if (altReal > 1e-9) {
          const ml = compor(inv, escala(1, nMm / altReal, centroLocal), co.quadro);
          return [transformarElemento(sel[0], ml)];
        }
      }
    }
    m = escala(1, nMm / caixa.altura, [caixa.x, caixa.y]);
  } else if (id === 'geometria.rotacao') {
    // cada elemento gira em torno do próprio pivô (ou centro da caixa como fallback) até o ângulo pedido
    return sel.map((e) => {
      const p = pivoNaFolha(e);
      const l = p ? null : limitesNaFolha(e);
      const centro = p ?? (l ? [l.x + l.largura / 2, l.y + l.altura / 2] as [number, number] : null);
      if (!centro) return e;
      const delta = ((nMm - rotacaoEmGraus(e)) * Math.PI) / 180;
      return transformarElemento(e, rotacao(delta, centro));
    });
  }
  return m ? transformarElementos(sel, m) : null;
}

/** Aplica um campo do painel de propriedades à seleção (id de `IDS_PROPRIEDADES_PRANCHA`), convertendo da unidade ativa para mm. */
export function aplicarPropriedade(c: ControladorPrancha, id: string, valor: unknown, unidade?: UnidadePrancha): boolean {
  if (c.somenteLeitura) { c.recusar('propriedade', 'somente-leitura'); return false; }
  if (!ehPropriedadePrancha(id)) { c.recusar('propriedade', 'comando-desconhecido'); return false; }
  const todos = c.doc.elementosSelecionados();
  if (todos.length === 0) { c.recusar('propriedade', 'sem-selecao'); return false; }
  // bloquear/ocultar valem também para os travados (é como se destrava pelo painel); o resto, só para os editáveis
  const sel = id === 'elemento.bloqueado' || id === 'elemento.oculto' ? todos : todos.filter((e) => !c.mapa().travado(e));
  if (sel.length === 0) { c.recusar('propriedade', 'bloqueado'); return false; }

  const un: UnidadePrancha = unidade ?? c.unidade;
  const orig = typeof c.origemMm === 'function' ? c.origemMm() : [0, 0];
  const esc = Number.isFinite(c.escalaCartografica) && c.escalaCartografica > 0 ? c.escalaCartografica : 1;
  if (id === 'geometria.raio') {
    const n = numero(valor);
    if (n === null || n < 0) { c.recusar('propriedade', 'geometria-invalida'); return false; }
    return definirRaiosCantosSelecao(c, paraMm(n, un) / esc);
  }
  let novos: ElementoGrafico[] | null;
  if (ehPropriedadeDeGeometria(id)) {
    const n = numero(valor);
    const nMm = n === null ? null
      : id === 'geometria.rotacao' ? n
      : id === 'geometria.x' ? paraMm(n, un) / esc + orig[0]
      : id === 'geometria.y' ? paraMm(n, un) / esc + orig[1]
      : paraMm(n, un) / esc;
    novos = nMm === null ? null : comGeometria(sel, id, nMm);
  } else {
    const trocas = sel.map((e) => comPropriedade(e, id, valor));
    novos = trocas.every((e): e is ElementoGrafico => e !== null) ? trocas : null;
  }
  if (!novos) { c.recusar('propriedade', 'geometria-invalida'); return false; }
  c.aplicarSubstituicoes(novos, 'propriedades', `propriedade:${id}`);
  return true;
}

export interface MudancaElementosPrancha {
  nome?: string | null;
  oculto?: boolean;
  bloqueado?: boolean;
  /** Camada de destino (`null` = sem camada); precisa existir em `definirCamadas`. */
  camadaId?: string | null;
}

/** Muda estado e organização de elementos pelo id (o painel de camadas), inclusive travados. */
export function alterarElementos(c: ControladorPrancha, ids: readonly string[], m: MudancaElementosPrancha): boolean {
  if (c.somenteLeitura) { c.recusar('alterar', 'somente-leitura'); return false; }
  if (!m || typeof m !== 'object' || !Array.isArray(ids)) { c.recusar('alterar', 'geometria-invalida'); return false; }
  const alvos = ids.map((id) => (typeof id === 'string' ? c.doc.obter(id) : undefined)).filter((e): e is ElementoGrafico => !!e);
  if (alvos.length === 0) { c.recusar('alterar', 'id-invalido'); return false; }
  if (m.camadaId !== undefined && m.camadaId !== null && !c.camadas.some((k) => k.id === m.camadaId)) {
    c.recusar('alterar', 'id-invalido');
    return false;
  }
  const novos = alvos.map((e) => {
    const n: ElementoGrafico = { ...e };
    if (m.nome !== undefined) {
      if (typeof m.nome === 'string' && m.nome.trim() !== '') n.nome = m.nome;
      else delete n.nome;
    }
    for (const k of ['oculto', 'bloqueado'] as const) {
      if (typeof m[k] !== 'boolean') continue;
      if (m[k]) n[k] = true;
      else delete n[k];
    }
    if (m.camadaId !== undefined) {
      if (m.camadaId) n.camadaId = m.camadaId;
      else delete n.camadaId;
    }
    return n;
  });
  c.aplicarSubstituicoes(novos, 'propriedades');
  return true;
}
