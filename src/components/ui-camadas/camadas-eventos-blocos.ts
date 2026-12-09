/* ====================================================
   UI Camadas - Eventos da linha de bloco
   Responsabilidade única: ações da linha do bloco paramétrico (expandir, visibilidade, bloqueio, enquadrar).
   Cada ação vale para o grupo todo (mestre + membros, de qualquer camada): o modelo (`host.feicoes`) é atualizado
   no lugar, como nas feições comuns, e UM evento por ação leva todos os ids (nada de N eventos por membro).
   ==================================================== */

import type { CamadasHostCompleto } from './camadas-host';
import type { InfoLinhaBloco } from './camadas-blocos';
import { ICONES } from './camadas-icones';
import { definirRotuloControle } from './camadas-utils';

/** Papel de bloco da feição (só a linha do mestre é "bloco"); `null` para feição comum ou membro. */
export function blocoDoMestre(host: Pick<CamadasHostCompleto, 'projecaoBlocos'>, feicaoId: string | null): InfoLinhaBloco | null {
  if (!feicaoId) return null;
  const info = host.projecaoBlocos?.info.get(feicaoId);
  return info && info.papel === 'bloco' ? info : null;
}

/** Linhas do DOM que pertencem ao grupo (mestre e membros, em qualquer camada). */
function linhasDoGrupo(raiz: ParentNode, bloco: InfoLinhaBloco): HTMLElement[] {
  const ids = new Set(bloco.ids);
  const saida: HTMLElement[] = [];
  raiz.querySelectorAll<HTMLElement>('.ui-feat-row').forEach((linha) => {
    const id = linha.getAttribute('data-feat-row');
    if (id && ids.has(id)) saida.push(linha);
  });
  return saida;
}

function raizDoDom(el: Element): ParentNode {
  const r = el.getRootNode();
  return r instanceof ShadowRoot || r instanceof Document ? r : el.ownerDocument;
}

/** Olho do bloco: alterna a visibilidade do grupo inteiro. Devolve `false` quando `feicaoId` não é bloco. */
export function alternarVisibilidadeDoBloco(host: CamadasHostCompleto, botao: Element, feicaoId: string): boolean {
  const bloco = blocoDoMestre(host, feicaoId);
  if (!bloco) return false;
  const porId = new Map(host.feicoes.map((f) => [f.id, f]));
  const mestre = porId.get(bloco.mestreId);
  if (!mestre) return true;
  const visivel = mestre.visible === false; // o novo estado
  for (const id of bloco.ids) {
    const f = porId.get(id);
    if (f) f.visible = visivel;
  }
  botao.innerHTML = visivel ? ICONES.olhoAberto : ICONES.olhoFechado;
  definirRotuloControle(botao, visivel ? 'Ocultar Bloco' : 'Exibir Bloco');
  for (const linha of linhasDoGrupo(raizDoDom(botao), bloco)) linha.classList.toggle('hidden-row', !visivel);
  host.dispararEvento('ui-bloco-visibilidade', { grupoId: bloco.grupoId, mestreId: bloco.mestreId, feicoesIds: [...bloco.ids], visivel });
  return true;
}

/** Cadeado do bloco: bloquear o mestre bloqueia os membros (como o kit já faz no canvas). */
export function alternarBloqueioDoBloco(host: CamadasHostCompleto, botao: Element, feicaoId: string): boolean {
  const bloco = blocoDoMestre(host, feicaoId);
  if (!bloco) return false;
  const porId = new Map(host.feicoes.map((f) => [f.id, f]));
  const mestre = porId.get(bloco.mestreId);
  if (!mestre) return true;
  const bloqueado = !mestre.locked;
  for (const id of bloco.ids) {
    const f = porId.get(id);
    if (f) f.locked = bloqueado;
  }
  botao.innerHTML = bloqueado ? ICONES.cadeadoTrancado : ICONES.cadeadoAberto;
  botao.classList.toggle('ui-lock-open', !bloqueado);
  definirRotuloControle(botao, bloqueado ? 'Desbloquear Bloco' : 'Bloquear Bloco');
  host.dispararEvento('ui-bloco-bloqueio', { grupoId: bloco.grupoId, mestreId: bloco.mestreId, feicoesIds: [...bloco.ids], bloqueado });
  return true;
}

/** Enquadrar: o evento da feição ganha `feicoesIds` com o grupo todo. */
export function idsParaEnquadrar(host: Pick<CamadasHostCompleto, 'projecaoBlocos'>, feicaoId: string): string[] {
  return blocoDoMestre(host, feicaoId)?.ids.slice() ?? [feicaoId];
}

/** Liga o chevron das linhas de bloco dentro de `raiz` (só os elementos novos, sem duplicar ouvintes). */
export function conectarEventosBlocos(host: CamadasHostCompleto, raiz: ParentNode): void {
  raiz.querySelectorAll('[data-bloco-toggle]').forEach((chevron) => {
    chevron.addEventListener('click', (e) => {
      e.stopPropagation();
      const grupoId = chevron.getAttribute('data-bloco-toggle');
      if (grupoId) host.alternarBloco?.(grupoId, true);
    });
  });
}
