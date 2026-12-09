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
  conectarEventosBlocos,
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
 * Liga os eventos das linhas de feição que estão dentro de `raiz` (a árvore toda, no render completo; só as
 * linhas novas, na atualização incremental, para nunca duplicar listeners em linhas existentes).
 */
export function conectarEventosFeicoes(host: CamadasHostCompleto, raiz: ParentNode): void {
  // 6. Linhas de Feições
  raiz.querySelectorAll('[data-feat-select]').forEach((node) => {
    node.addEventListener('click', (e: Event) => {
      if (host.editingFeatureId) return;
      const me = e as MouseEvent;
      const target = me.target as HTMLElement;
      if (
        target.closest(
          '[data-feat-eye], [data-feat-lock], [data-feat-fit], [data-feat-target], [data-bloco-toggle], input, button'
        )
      ) {
        return;
      }
      const featId = node.getAttribute('data-feat-select');
      if (!featId) return;

      host.selecionarFeicao(featId, me.ctrlKey || me.metaKey, me.shiftKey, true);
    });
  });

  // Target circle da feição
  raiz.querySelectorAll('[data-feat-target]').forEach((target) => {
    target.addEventListener('click', (e: Event) => {
      e.stopPropagation();
      const me = e as MouseEvent;
      const featId = target.getAttribute('data-feat-target');
      if (featId) {
        host.selecionarFeicao(featId, me.ctrlKey || me.metaKey, me.shiftKey, true);
      }
    });
  });

  // Olho (visibilidade) da feição (cirúrgico in-place 0ms)
  raiz.querySelectorAll('[data-feat-eye]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const featId = btn.getAttribute('data-feat-eye');
      if (featId && alternarVisibilidadeDoBloco(host, btn, featId)) return;
      const feat = host.feicoes.find((f) => f.id === featId);
      if (feat) {
        feat.visible = feat.visible === false;
        const isVis = feat.visible !== false;
        btn.innerHTML = isVis ? ICONES.olhoAberto : ICONES.olhoFechado;
        definirRotuloControle(btn, isVis ? 'Ocultar Feição' : 'Exibir Feição');
        const row = btn.closest('.ui-feat-row');
        if (row) row.classList.toggle('hidden-row', !isVis);

        host.dispararEvento('ui-feicao-visibilidade', {
          feicaoId: feat.id,
          visivel: isVis
        });
      }
    });
  });

  // Bloqueio da feição
  raiz.querySelectorAll('[data-feat-lock]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      // Enquanto a camada estiver travada, o bloqueio da feição não pode ser alterado individualmente
      if (btn.hasAttribute('data-locked-by-layer')) return;
      const featId = btn.getAttribute('data-feat-lock');
      if (featId && alternarBloqueioDoBloco(host, btn, featId)) return;
      const feat = host.feicoes.find((f) => f.id === featId);
      if (feat) {
        feat.locked = !feat.locked;
        btn.innerHTML = feat.locked ? ICONES.cadeadoTrancado : ICONES.cadeadoAberto;
        btn.classList.toggle('ui-lock-open', !feat.locked);
        definirRotuloControle(btn, feat.locked ? 'Desbloquear Feição' : 'Bloquear Feição');
        host.dispararEvento('ui-feicao-bloqueio', {
          feicaoId: feat.id,
          bloqueado: feat.locked
        });
      }
    });
  });

  // Chevron da linha de bloco (expandir/recolher os membros)
  conectarEventosBlocos(host, raiz);

  // Enquadrar feição
  raiz.querySelectorAll('[data-feat-fit]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const featId = btn.getAttribute('data-feat-fit');
      if (featId) {
        const feicoesIds = idsParaEnquadrar(host, featId);
        host.dispararEvento('ui-feicao-enquadrar', feicoesIds.length > 1 ? { feicaoId: featId, feicoesIds } : { feicaoId: featId });
      }
    });
  });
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
