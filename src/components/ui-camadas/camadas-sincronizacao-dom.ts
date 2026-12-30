/* ====================================================
   UI Camadas - Sincronização Cirúrgica de DOM
   Atualiza camada ativa, seleção, rodapé e filtro de busca
   in-place, sem redesenhar a árvore inteira
   ==================================================== */

import type { UIListaFlutuante } from '../ui-lista-flutuante/ui-lista-flutuante';
import { contarItensSelecionados } from './camadas-blocos';
import { alternarPart } from '../../core/parts';
import { CamadasHostCompleto } from './camadas-host';
import type { FeicaoItem } from './tipos';
import { calcularEstadoHerdado, construirHierarquiaCamadas } from './camadas-hierarquia';
import { filtrarCamadasPorBusca, indexarMetricasEscopo } from './camadas-selecao';
import { ICONES } from './camadas-icones';
import { definirRotuloControle } from './camadas-utils';
import { rotuloRodape, formatarOpcoesCamadasHierarquicas } from './camadas-rodape';

export function sincronizarCamadaAtivaDOM(host: CamadasHostCompleto, shadow: ShadowRoot): void {
  const rows = shadow.querySelectorAll('[data-layer-row]');
  rows.forEach((row) => {
    const lid = row.getAttribute('data-layer-row');
    const isAtiva = lid === host.camadaAtivaId;
    row.classList.toggle('active-drawing-layer', isAtiva);
    alternarPart(row, 'camada-ativa', isAtiva);
    if (isAtiva) row.setAttribute('aria-current', 'true');
    else row.removeAttribute('aria-current');
  });
  sincronizarBotaoExcluirCamadaRodape(host, shadow);
}

export function sincronizarSelecaoCamadasDOM(host: CamadasHostCompleto, shadow: ShadowRoot): void {
  const rows = shadow.querySelectorAll('[data-layer-row]');
  rows.forEach((row) => {
    const lid = row.getAttribute('data-layer-row');
    const isSelected = lid ? host.selectedLayerIds.has(lid) : false;
    row.classList.toggle('selected-row', isSelected);
    alternarPart(row, 'camada-selecionada', isSelected);
    row.setAttribute('aria-selected', String(isSelected));
  });
  sincronizarBotaoExcluirCamadaRodape(host, shadow);
}

function sincronizarBotaoExcluirCamadaRodape(
  host: Pick<CamadasHostCompleto, 'camadas' | 'camadaAtivaId' | 'selectedLayerIds'>,
  shadow: ShadowRoot
): void {
  const btn = shadow.getElementById('btn-footer-del-layer') as HTMLButtonElement | null;
  if (!btn) return;
  const temAlvo = Boolean(
    (host.selectedLayerIds && host.selectedLayerIds.size > 0) ||
      (host.camadaAtivaId && host.camadas.some((c) => c.id === host.camadaAtivaId))
  );
  btn.disabled = !temAlvo;
  btn.classList.toggle('disabled', !temAlvo);
}

export function sincronizarSelecaoDOM(host: CamadasHostCompleto, shadow: ShadowRoot): void {
  // 1. Atualizar linhas e targets de feições
  shadow.querySelectorAll('.ui-feat-row').forEach((row) => {
    const featId = row.getAttribute('data-feat-row');
    const isSelected = featId ? host.selectedFeatureIds.has(featId) : false;
    row.classList.toggle('selected-row', isSelected);
    alternarPart(row, 'feicao-selecionada', isSelected);
    row.setAttribute('aria-selected', String(isSelected));
    const circle = row.querySelector('.ui-target-circle');
    if (circle) circle.classList.toggle('selected', isSelected);
  });

  // 2. Atualizar targets de camadas (selected / partial / vazio) em O(L + F) considerando subárvore e busca ativa
  const busca = filtrarCamadasPorBusca(host.camadas, host.feicoes, host.searchQuery);
  let mapaPorCamada: ReadonlyMap<string, FeicaoItem[]>;
  if (busca) {
    mapaPorCamada = busca.feicoesPorCamada;
  } else {
    const porCamada = new Map<string, FeicaoItem[]>();
    for (let i = 0; i < host.feicoes.length; i++) {
      const f = host.feicoes[i];
      if (!f || !f.id) continue;
      const lid = f.layerId || '';
      const lista = porCamada.get(lid);
      if (lista) lista.push(f);
      else porCamada.set(lid, [f]);
    }
    mapaPorCamada = porCamada;
  }
  const metricas = indexarMetricasEscopo(
    construirHierarquiaCamadas(host.camadas),
    mapaPorCamada,
    host.selectedFeatureIds,
    busca?.camadasVisiveis
  );
  shadow.querySelectorAll('.ui-layer-group').forEach((group) => {
    const lid = group.getAttribute('data-layer-id') ?? '';
    const m = metricas.get(lid);
    aplicarContagemTarget(group.querySelector('.ui-layer-row .ui-target-circle'), m?.total ?? 0, m?.selecionadas ?? 0);
  });

  // 3. Atualizar rodapé de ações
  sincronizarRodapeDOM(host, shadow);
}

/** Últimas opções escritas em cada lista "Mover para". */
const opcoesAplicadas = new WeakMap<Element, string>();

/** Estado do círculo de seleção de uma camada a partir das contagens já calculadas. */
export function aplicarContagemTarget(circle: Element | null, total: number, selecionadas: number): void {
  if (!circle) return;
  if (total === 0) {
    circle.classList.remove('selected', 'partial');
    return;
  }
  const allSel = selecionadas === total;
  const someSel = selecionadas > 0 && !allSel;
  circle.classList.toggle('selected', allSel);
  circle.classList.toggle('partial', someSel);
}

/** Estado do círculo de seleção de uma camada: tudo selecionado, parte, ou nada (camada sem feições). */
export function aplicarEstadoTarget(
  circle: Element | null,
  feats: readonly FeicaoItem[],
  selecionadas: ReadonlySet<string>
): void {
  if (!circle || feats.length === 0) {
    aplicarContagemTarget(circle, 0, 0);
    return;
  }
  let count = 0;
  for (let i = 0; i < feats.length; i++) {
    if (selecionadas.has(feats[i].id)) count++;
  }
  aplicarContagemTarget(circle, feats.length, count);
}

/** Contador, rótulo e modo (resumo × ações em massa) do rodapé, conforme a seleção atual. */
export function sincronizarRodapeDOM(
  host: Pick<CamadasHostCompleto, 'camadas' | 'feicoes' | 'selectedFeatureIds'> &
    Partial<Pick<CamadasHostCompleto, 'camadaAtivaId' | 'selectedLayerIds' | 'projecaoBlocos'>>,
  shadow: ShadowRoot
): void {
  const feicoesSel = host.feicoes.filter((f) => host.selectedFeatureIds.has(f.id));
  const temSel = feicoesSel.length > 0;
  // Com blocos, um bloco inteiro selecionado conta 1 (não 1 + membros)
  const nSel = host.projecaoBlocos ? contarItensSelecionados(host.selectedFeatureIds, host.feicoes, host.projecaoBlocos.info) : feicoesSel.length;
  const countEl = shadow.getElementById('footer-count');
  const labelEl = shadow.getElementById('footer-label');

  if (countEl) {
    countEl.textContent = String(temSel ? nSel : host.camadas.length);
  }
  if (labelEl) {
    const rotulo = rotuloRodape(host.camadas.length, nSel);
    labelEl.innerHTML = rotulo.icone;
    labelEl.title = rotulo.texto;
    labelEl.setAttribute('aria-label', rotulo.texto);
  }

  // Alternar modos do rodapé: modo resumo vs modo ações em massa
  const treeFooter = shadow.querySelector('.ui-tree-footer');
  if (treeFooter) {
    treeFooter.classList.toggle('tem-selecao', temSel);
    treeFooter.classList.toggle('sem-selecao', !temSel);
  }

  const actionsGerais = shadow.querySelector('.ui-footer-actions-gerais') as HTMLElement | null;
  if (actionsGerais) {
    actionsGerais.style.display = temSel ? 'none' : 'flex';
  }

  const bulkActions = shadow.querySelector('.ui-footer-bulk-actions') as HTMLElement | null;
  if (bulkActions) {
    bulkActions.style.display = temSel ? 'flex' : 'none';
  }

  // Habilitar/desabilitar botões do rodapé
  ['btn-footer-del'].forEach((id) => {
    const btn = shadow.getElementById(id) as HTMLButtonElement | null;
    if (btn) {
      btn.disabled = !temSel;
      btn.classList.toggle('disabled', !temSel);
    }
  });
  sincronizarBotaoExcluirCamadaRodape(
    {
      camadas: host.camadas,
      camadaAtivaId: host.camadaAtivaId ?? null,
      selectedLayerIds: host.selectedLayerIds ?? new Set<string>()
    },
    shadow
  );

  const moveWrap = shadow.querySelector('.ui-footer-move-wrapper');
  if (moveWrap) moveWrap.classList.toggle('disabled', !temSel);

  const selMove = shadow.getElementById('select-footer-move') as UIListaFlutuante | null;
  if (selMove) selMove.disabled = !temSel;
}

/**
 * Reflete no DOM o estado herdado dos grupos (sem redesenhar a árvore): esmaece o que está sob um
 * grupo oculto e trava os cadeados das feições cuja camada, ou um grupo acima dela, está travada.
 */
export function sincronizarHerancaDOM(host: CamadasHostCompleto, shadow: ShadowRoot): void {
  const herdado = calcularEstadoHerdado(host.camadas);
  const camadaPorId = new Map(host.camadas.map((l) => [l.id, l]));

  shadow.querySelectorAll('.ui-layer-row').forEach((row) => {
    const estado = herdado.get(row.getAttribute('data-layer-row') || '');
    row.classList.toggle('herdado-oculto', estado?.ocultaPorAncestral === true);
    row.classList.toggle('herdado-travado', estado?.travadaPorAncestral === true);
  });

  const feicaoPorId = new Map(host.feicoes.map((f) => [f.id, f]));
  shadow.querySelectorAll('.ui-feat-row').forEach((row) => {
    const lid = row.getAttribute('data-feat-layer') || '';
    const camada = camadaPorId.get(lid);
    const estado = herdado.get(lid);
    row.classList.toggle('herdado-oculto', camada?.visible === false || estado?.ocultaPorAncestral === true);

    const cadeado = row.querySelector('[data-feat-lock]');
    const feicao = feicaoPorId.get(row.getAttribute('data-feat-row') || '');
    if (!cadeado || !feicao) return;
    const travadaPelaCamada = camada?.locked === true || estado?.travadaPorAncestral === true;
    const travada = feicao.locked === true || travadaPelaCamada;
    cadeado.innerHTML = travada ? ICONES.cadeadoTrancado : ICONES.cadeadoAberto;
    cadeado.classList.toggle('ui-lock-open', !travada);
    if (travadaPelaCamada) cadeado.setAttribute('data-locked-by-layer', 'true');
    else cadeado.removeAttribute('data-locked-by-layer');
    definirRotuloControle(
      cadeado,
      travadaPelaCamada ? 'Bloqueada pela camada' : travada ? 'Desbloquear Feição' : 'Bloquear Feição'
    );
  });

  const selMove = shadow.getElementById('select-footer-move') as UIListaFlutuante | null;
  if (selMove) {
    // só quando muda: redesenhar a lista a cada feição custa caro num laço sem emLote
    const opcoes = formatarOpcoesCamadasHierarquicas(host.camadas);
    if (opcoesAplicadas.get(selMove) !== opcoes) {
      opcoesAplicadas.set(selMove, opcoes);
      selMove.innerHTML = opcoes;
      selMove.carregarItensFilhos?.();
    }
  }
}
