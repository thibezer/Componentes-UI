/* ====================================================
   UI Camadas - Eventos da Árvore
   Conecta os handlers de toolbar, busca, camadas, feições
   e mapas base ao DOM renderizado pelo painel
   ==================================================== */

import { CamadasHostCompleto } from './camadas-host';
import { ICONES } from './camadas-icones';
import { debounce, definirRotuloControle } from './camadas-utils';
import { conectarEventosCamadas } from './camadas-eventos-camadas';
import { conectarEventosRodape } from './camadas-eventos-rodape';
import { conectarArrasteControles } from './camadas-arraste-controles';
import {
  alternarBloqueioDoBloco,
  alternarVisibilidadeDoBloco,
  idsParaEnquadrar
} from './camadas-eventos-blocos';

function conectarToolbarEBusca(host: CamadasHostCompleto, shadow: ShadowRoot): void {
  // 1. Visibilidade de todas as camadas
  const btnToggleAllVis = shadow.getElementById('btn-toggle-all-vis');
  if (btnToggleAllVis) {
    btnToggleAllVis.addEventListener('click', () => host.alternarVisibilidadeTodas(true));
  }

  // 2. Expandir/recolher todas
  const btnToggleAllExp = shadow.getElementById('btn-toggle-all-expand');
  if (btnToggleAllExp) {
    btnToggleAllExp.addEventListener('click', (e) => {
      e.stopPropagation();
      const allExp =
        host.camadas.length > 0 && host.camadas.every((l) => host.expandedLayers.has(l.id));
      if (allExp) {
        host.colapsarTodas();
      } else {
        host.expandirTodas();
      }
    });
  }

  // 3. Botão de recolher o painel (renderizado apenas no modo flutuante)
  const btnColapsar = shadow.getElementById('btn-colapsar');
  if (btnColapsar) {
    btnColapsar.addEventListener('click', () => host.colapsar(true));
  }

  conectarBusca(host, shadow);
}

/**
 * Busca: re-renderiza a árvore com o termo, para que o filtro valha sobre TODAS as feições
 * (e não só as linhas já desenhadas, limitadas por camada). O render devolve foco e cursor ao campo.
 */
function conectarBusca(host: CamadasHostCompleto, shadow: ShadowRoot): void {
  const inputSearch = shadow.getElementById('input-layer-search') as HTMLInputElement | null;
  const btnClearSearch = shadow.getElementById('btn-clear-layer-search');

  const limparBusca = () => {
    host.searchQuery = '';
    host.solicitarRenderizacao();
    shadow.getElementById('input-layer-search')?.focus();
  };

  if (inputSearch) {
    const renderizarBuscaDebounced = debounce(() => {
      if (!inputSearch.isConnected) return;
      host.solicitarRenderizacao();
    }, 75);

    inputSearch.addEventListener('input', (e) => {
      host.searchQuery = (e.target as HTMLInputElement).value;
      renderizarBuscaDebounced();
    });

    inputSearch.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && host.searchQuery) {
        e.preventDefault();
        limparBusca();
      }
    });
  }

  if (btnClearSearch) {
    btnClearSearch.addEventListener('click', limparBusca);
  }
}

/**
 * Delegação única de cliques para linhas de feição, seus controles (olho, cadeado, target, fit) e blocos.
 * Evita anexar N listeners por linha a cada render ou entrada na janela virtual.
 */
export function tratarCliqueDelegadoFeicoes(host: CamadasHostCompleto, e: MouseEvent): void {
  const alvo = e.target;
  if (!(alvo instanceof Element)) return;

  const btnEye = alvo.closest('[data-feat-eye]');
  if (btnEye) {
    e.stopPropagation();
    const featId = btnEye.getAttribute('data-feat-eye');
    if (featId && alternarVisibilidadeDoBloco(host, btnEye, featId)) return;
    const feat = host.feicoes.find((f) => f.id === featId);
    if (feat) {
      feat.visible = feat.visible === false;
      const isVis = feat.visible !== false;
      btnEye.innerHTML = isVis ? ICONES.olhoAberto : ICONES.olhoFechado;
      definirRotuloControle(btnEye, isVis ? 'Ocultar Feição' : 'Exibir Feição');
      const row = btnEye.closest('.ui-feat-row');
      if (row) row.classList.toggle('hidden-row', !isVis);

      host.dispararEvento('ui-feicao-visibilidade', {
        feicaoId: feat.id,
        visivel: isVis
      });
    }
    return;
  }

  const btnLock = alvo.closest('[data-feat-lock]');
  if (btnLock) {
    e.stopPropagation();
    // Enquanto a camada estiver travada, o bloqueio da feição não pode ser alterado individualmente
    if (btnLock.hasAttribute('data-locked-by-layer')) return;
    const featId = btnLock.getAttribute('data-feat-lock');
    if (featId && alternarBloqueioDoBloco(host, btnLock, featId)) return;
    const feat = host.feicoes.find((f) => f.id === featId);
    if (feat) {
      feat.locked = !feat.locked;
      btnLock.innerHTML = feat.locked ? ICONES.cadeadoTrancado : ICONES.cadeadoAberto;
      btnLock.classList.toggle('ui-lock-open', !feat.locked);
      definirRotuloControle(btnLock, feat.locked ? 'Desbloquear Feição' : 'Bloquear Feição');
      host.dispararEvento('ui-feicao-bloqueio', {
        feicaoId: feat.id,
        bloqueado: feat.locked
      });
    }
    return;
  }

  const btnBloco = alvo.closest('[data-bloco-toggle]');
  if (btnBloco) {
    e.stopPropagation();
    const grupoId = btnBloco.getAttribute('data-bloco-toggle');
    if (grupoId) host.alternarBloco?.(grupoId, true);
    return;
  }

  const btnFit = alvo.closest('[data-feat-fit]');
  if (btnFit) {
    e.stopPropagation();
    const featId = btnFit.getAttribute('data-feat-fit');
    if (featId) {
      const feicoesIds = idsParaEnquadrar(host, featId);
      host.dispararEvento('ui-feicao-enquadrar', feicoesIds.length > 1 ? { feicaoId: featId, feicoesIds } : { feicaoId: featId });
    }
    return;
  }

  const btnTarget = alvo.closest('[data-feat-target]');
  if (btnTarget) {
    e.stopPropagation();
    const featId = btnTarget.getAttribute('data-feat-target');
    if (featId) {
      host.selecionarFeicao(featId, e.ctrlKey || e.metaKey, e.shiftKey, true);
    }
    return;
  }

  const rowSelect = alvo.closest('[data-feat-select]');
  if (rowSelect) {
    if (host.editingFeatureId) return;
    if (alvo.closest('input, button')) return;
    const featId = rowSelect.getAttribute('data-feat-select');
    if (!featId) return;
    host.selecionarFeicao(featId, e.ctrlKey || e.metaKey, e.shiftKey, true);
  }
}

/**
 * Mantido para compatibilidade com a assinatura de atualização incremental: os cliques das feições
 * agora são atendidos por delegação única em `corpoElement` (`tratarCliqueDelegadoFeicoes`).
 */
export function conectarEventosFeicoes(_host: CamadasHostCompleto, _raiz: ParentNode): void {
  // Delegado em `corpoElement` via `tratarCliqueDelegadoFeicoes`.
}

function conectarEventosMapasBase(host: CamadasHostCompleto, shadow: ShadowRoot): void {
  shadow.querySelector('[data-basemap-toggle]')?.addEventListener('click', () => {
    host.alternarMapasBaseRecolhido(true);
  });

  shadow.querySelectorAll('[data-basemap-id]').forEach((card) => {
    card.addEventListener('click', () => {
      const basemapId = card.getAttribute('data-basemap-id');
      if (basemapId) host.selecionarMapaBase(basemapId, true);
    });
  });
}

export function conectarEventosArvore(host: CamadasHostCompleto, shadow: ShadowRoot): void {
  conectarToolbarEBusca(host, shadow);
  conectarEventosCamadas(host, shadow);
  conectarEventosFeicoes(host, shadow);
  conectarEventosMapasBase(host, shadow);
  conectarEventosRodape(host, shadow);
  conectarArrasteControles(host, shadow);
}
