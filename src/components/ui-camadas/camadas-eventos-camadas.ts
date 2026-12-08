/* ====================================================
   UI Camadas - Eventos das Linhas de Camada
   Seleção, expansão, visibilidade, trava, drawer de
   configurações (cor, opacidade, exclusão) e target
   ==================================================== */

import { CamadasHostCompleto } from './camadas-host';
import { ICONES } from './camadas-icones';
import { sanitizarCorCss, buscarPorAtributo, definirRotuloControle } from './camadas-utils';
import { renderizarThumbGeometria } from './camadas-thumb';
import { obterFeicoesVisiveisNoEscopo } from './camadas-selecao';
import { calcularEstiloPreviewTracado } from './camadas-arvore-renderer';
import { sincronizarHerancaDOM } from './camadas-sincronizacao-dom';
import { abrirSeletorCor } from '../ui-cores/ui-seletor-cor';

export function conectarEventosCamadas(host: CamadasHostCompleto, shadow: ShadowRoot): void {
  // 5. Linhas de Camadas
  shadow.querySelectorAll('[data-layer-row]').forEach((row) => {
    row.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (
        target.closest(
          '[data-layer-eye], [data-layer-lock], [data-layer-expand], [data-layer-target], [data-layer-fit], [data-layer-settings], [data-layer-color], input, button'
        )
      ) {
        return;
      }
      const layerId = row.getAttribute('data-layer-row');
      if (layerId) {
        const me = e as MouseEvent;
        if (host.activeSettingsLayerId && host.activeSettingsLayerId !== layerId) {
          host.activeSettingsLayerId = null;
          host.solicitarRenderizacao();
        }
        host.selecionarCamada(layerId, me.ctrlKey || me.metaKey, me.shiftKey, true);
      }
    });
  });

  // Expandir individual da camada (in-place sem redesenhar o DOM)
  shadow.querySelectorAll('[data-layer-expand]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const layerId = btn.getAttribute('data-layer-expand');
      if (!layerId) return;

      if (host.expandedLayers.has(layerId)) {
        host.expandedLayers.delete(layerId);
      } else {
        host.expandedLayers.add(layerId);
      }

      const group = btn.closest('.ui-layer-group');
      const chevron = btn.querySelector('.ui-chevron-icon');
      const isExp = host.expandedLayers.has(layerId);
      if (chevron) chevron.classList.toggle('open', isExp);
      if (group) {
        group.setAttribute('aria-expanded', String(isExp));
        const children = group.querySelector('.ui-children-container') as HTMLElement | null;
        if (children) children.style.display = isExp ? 'block' : 'none';
      }
      definirRotuloControle(btn, isExp ? 'Recolher grupo' : 'Expandir grupo');
      atualizarIconeExpansaoGlobal(host, shadow);
      // Camada recolhida não mantém linhas de feição no DOM: cria (ou remove) as da janela visível
      host.atualizarArvoreVirtual?.(true);

      host.salvarLembrancaEstado();
    });
  });

  // Olho (visibilidade) da camada (cirúrgico in-place 0ms; em lote se fizer parte de seleção múltipla)
  shadow.querySelectorAll('[data-layer-eye]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const layerId = btn.getAttribute('data-layer-eye');
      const layer = host.camadas.find((l) => l.id === layerId);
      if (layer) {
        const isVis = layer.visible === false;
        const alvos =
          host.selectedLayerIds.size > 1 && host.selectedLayerIds.has(layer.id)
            ? host.camadas.filter((l) => host.selectedLayerIds.has(l.id))
            : [layer];

        for (const alvo of alvos) {
          alvo.visible = isVis;
          const alvoBtn = buscarPorAtributo(shadow, 'data-layer-eye', alvo.id);
          if (alvoBtn) {
            alvoBtn.innerHTML = isVis ? ICONES.olhoAberto : ICONES.olhoFechado;
            definirRotuloControle(alvoBtn, isVis ? 'Ocultar Camada' : 'Exibir Camada');
          }
          const row = alvoBtn?.closest('.ui-layer-row') ?? buscarPorAtributo(shadow, 'data-layer-row', alvo.id);
          if (row) row.classList.toggle('hidden-layer', !isVis);
        }
        atualizarIconeVisibilidadeGlobal(host, shadow);
        sincronizarHerancaDOM(host, shadow);

        host.salvarLembrancaEstado();
        for (const alvo of alvos) {
          host.dispararEvento('ui-camada-visibilidade', {
            camadaId: alvo.id,
            visivel: isVis
          });
        }
      }
    });
  });

  // Bloqueio (trava) da camada (em lote se fizer parte de seleção múltipla)
  shadow.querySelectorAll('[data-layer-lock]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const layerId = btn.getAttribute('data-layer-lock');
      const layer = host.camadas.find((l) => l.id === layerId);
      if (layer) {
        const novoLocked = !layer.locked;
        const alvos =
          host.selectedLayerIds.size > 1 && host.selectedLayerIds.has(layer.id)
            ? host.camadas.filter((l) => host.selectedLayerIds.has(l.id))
            : [layer];

        for (const alvo of alvos) {
          alvo.locked = novoLocked;
          const alvoBtn = buscarPorAtributo(shadow, 'data-layer-lock', alvo.id);
          if (alvoBtn) {
            alvoBtn.innerHTML = novoLocked ? ICONES.cadeadoTrancado : ICONES.cadeadoAberto;
            alvoBtn.classList.toggle('ui-lock-open', !novoLocked);
            definirRotuloControle(alvoBtn, novoLocked ? 'Desbloquear Camada' : 'Bloquear Camada');
          }
        }
        sincronizarHerancaDOM(host, shadow);
        host.salvarLembrancaEstado();
        for (const alvo of alvos) {
          host.dispararEvento('ui-camada-bloqueio', {
            camadaId: alvo.id,
            bloqueado: novoLocked
          });
        }
      }
    });
  });

  // Enquadrar (fit) camada
  shadow.querySelectorAll('[data-layer-fit]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const layerId = btn.getAttribute('data-layer-fit');
      if (layerId) {
        host.dispararEvento('ui-camada-enquadrar', { camadaId: layerId });
      }
    });
  });

  // Drawer de configurações da camada: Alternar abertura/fechamento
  shadow.querySelectorAll('[data-layer-settings]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const layerId = btn.getAttribute('data-layer-settings');
      host.activeSettingsLayerId = host.activeSettingsLayerId === layerId ? null : layerId;
      host.solicitarRenderizacao();
    });
  });

  // Fechar drawer de configurações pelo botão X
  shadow.querySelectorAll('[data-layer-settings-close]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      host.activeSettingsLayerId = null;
      host.solicitarRenderizacao();
    });
  });

  // Seletor de cor no drawer da camada (atualização cirúrgica em tempo real)
  const atualizarCorCamadaNoDOM = (layerId: string, novaCor: string, persistirAgora: boolean) => {
    const layer = host.camadas.find((l) => l.id === layerId);
    if (!layer) return;
    const corSegura = sanitizarCorCss(novaCor, layer.color || '#00E08A');
    layer.color = corSegura;

    const sample = shadow.getElementById(`sample-color-${layerId}`);
    if (sample) sample.style.backgroundColor = corSegura;

    const hexEl = shadow.getElementById(`hex-color-${layerId}`);
    if (hexEl) hexEl.textContent = corSegura.toUpperCase();

    const drawer = shadow.getElementById(`settings-drawer-${layerId}`);
    if (drawer) drawer.style.setProperty('--drawer-cor-camada', corSegura);

    const strokePreviewLine = shadow.getElementById(`preview-stroke-line-${layerId}`);
    if (strokePreviewLine) strokePreviewLine.setAttribute('stroke', corSegura);

    const row = buscarPorAtributo(shadow, 'data-layer-row', layerId);
    if (row) {
      const group = row.closest<HTMLElement>('.ui-layer-group');
      // A variável fica no grupo: a linha da camada e as suas feições herdam o destaque de seleção
      group?.style.setProperty('--layer-active-color', corSegura);
      const childrenContainer = group?.querySelector<HTMLElement>(':scope > .ui-children-container');
      childrenContainer?.style.setProperty('--parent-layer-color', corSegura);
      const bar = row.querySelector('.ui-col-colorbar') as HTMLElement;
      if (bar) bar.style.backgroundColor = corSegura;

      // Atualiza in-place a barra de cor da camada nas feições filhas e a miniatura das que herdam corCamada
      const featRows = group?.querySelectorAll<HTMLElement>('.ui-feat-row');
      if (featRows && featRows.length > 0) {
        const feicaoPorId = new Map<string, (typeof host.feicoes)[number]>();
        for (let i = 0; i < host.feicoes.length; i++) {
          const f = host.feicoes[i];
          if (f && f.layerId === layerId) feicaoPorId.set(f.id, f);
        }
        featRows.forEach((featRow) => {
          if (featRow.getAttribute('data-feat-layer') !== layerId) return;
          const featBar = featRow.querySelector<HTMLElement>('.ui-col-colorbar');
          if (featBar) featBar.style.backgroundColor = corSegura;
          const feat = feicaoPorId.get(featRow.getAttribute('data-feat-row') || '');
          if (!feat || feat.color) return;
          const thumbBox = featRow.querySelector<HTMLElement>('.ui-thumb-box');
          if (thumbBox) {
            thumbBox.innerHTML = renderizarThumbGeometria(feat.type || feat.geometryType, corSegura, feat.coordinates);
          }
        });
      }
    }

    if (persistirAgora) host.salvarLembrancaEstado();
    else host.agendarSalvarLembranca();
    host.dispararEvento('ui-camada-cor', { camadaId: layer.id, cor: corSegura });
  };

  shadow.querySelectorAll('[data-layer-color-picker]').forEach((picker) => {
    const p = picker as HTMLInputElement;
    const onColorChange = (persistirAgora: boolean) => (e: Event) => {
      const layerId = p.getAttribute('data-layer-color-picker');
      if (!layerId) return;
      const color = (e.target as HTMLInputElement).value;
      atualizarCorCamadaNoDOM(layerId, color, persistirAgora);
    };
    // 'input' dispara a cada movimento do seletor (grava com debounce); 'change' é o valor final
    p.addEventListener('input', onColorChange(false));
    p.addEventListener('change', onColorChange(true));
  });

  // Barra de cor da linha e swatch do drawer: abrem o seletor de cor do kit ao lado (prévia ao vivo; Cancelar restaura)
  shadow.querySelectorAll('[data-layer-color], [data-layer-color-swatch]').forEach((bar) => {
    const abrir = (e: Event) => {
      e.stopPropagation();
      const layerId = bar.getAttribute('data-layer-color') || bar.getAttribute('data-layer-color-swatch');
      const layer = host.camadas.find((l) => l.id === layerId);
      if (!layerId || !layer) return;
      abrirSeletorCor({
        ancora: bar,
        titulo: `Cor · ${layer.name || 'Camada'}`,
        modo: 'simples',
        cor: sanitizarCorCss(layer.color, '#00E08A'),
        mostrarOpacidade: false,
        aoAlterar: (d) => atualizarCorCamadaNoDOM(layerId, d.cor, false),
        aoConfirmar: (d) => atualizarCorCamadaNoDOM(layerId, d.cor, true),
        aoCancelar: (d) => atualizarCorCamadaNoDOM(layerId, d.cor, true)
      });
    };
    bar.addEventListener('click', abrir);
    bar.addEventListener('keydown', (e) => {
      const k = (e as KeyboardEvent).key;
      if (k === 'Enter' || k === ' ') {
        e.preventDefault();
        abrir(e);
      }
    });
  });

  // Slider e campo digitável de opacidade no drawer da camada (atualização cirúrgica em tempo real)
  const atualizarOpacidadeNoDOM = (layerId: string, val: number, preservarInputDigitacao = false) => {
    const layer = host.camadas.find((l) => l.id === layerId);
    if (!layer) return;
    layer.opacity = val;

    const pct = Math.round(val * 100);
    const badge = shadow.getElementById(`badge-op-${layerId}`);
    if (badge) badge.textContent = `${pct}%`;

    const slider = buscarPorAtributo(shadow, 'data-layer-opacity-slider', layerId) as HTMLInputElement | null;
    if (slider && parseFloat(slider.value) !== val) slider.value = String(val);

    if (!preservarInputDigitacao) {
      const inputOp = shadow.getElementById(`input-op-${layerId}`) as HTMLInputElement | null;
      if (inputOp) inputOp.value = String(pct);
    }

    host.agendarSalvarLembranca();
    host.dispararEvento('ui-camada-opacidade', { camadaId: layer.id, opacidade: val });
  };

  shadow.querySelectorAll('[data-layer-opacity-slider]').forEach((slider) => {
    slider.addEventListener('input', (e) => {
      const layerId = slider.getAttribute('data-layer-opacity-slider');
      if (!layerId) return;
      const val = parseFloat((e.target as HTMLInputElement).value);
      if (!Number.isFinite(val)) return;
      atualizarOpacidadeNoDOM(layerId, Math.min(1, Math.max(0, val)));
    });
  });

  shadow.querySelectorAll('[data-layer-opacity-input]').forEach((inputEl) => {
    const input = inputEl as HTMLInputElement;
    input.addEventListener('input', () => {
      const layerId = input.getAttribute('data-layer-opacity-input');
      if (!layerId) return;
      const pct = parseFloat(input.value.replace(',', '.'));
      if (!Number.isFinite(pct)) return;
      const val = Math.min(1, Math.max(0, Math.round(pct) / 100));
      atualizarOpacidadeNoDOM(layerId, val, true);
    });
    const confirmar = () => {
      const layerId = input.getAttribute('data-layer-opacity-input');
      if (!layerId) return;
      const layer = host.camadas.find((l) => l.id === layerId);
      if (!layer) return;
      const pct = parseFloat(input.value.replace(',', '.'));
      if (Number.isFinite(pct)) {
        const val = Math.min(1, Math.max(0, Math.round(pct) / 100));
        atualizarOpacidadeNoDOM(layerId, val, false);
      } else {
        const atual = typeof layer.opacity === 'number' && Number.isFinite(layer.opacity) ? layer.opacity : 1;
        input.value = String(Math.round(atual * 100));
      }
    };
    input.addEventListener('change', confirmar);
    input.addEventListener('blur', confirmar);
  });

  // Ajuste de traçado no drawer da camada (espessura e estilo de linha)
  const atualizarTracadoNoDOM = (
    layerId: string,
    novoStrokeWidth?: number,
    novoDashArray?: string,
    persistirAgora = false,
    preservarInputDigitacao = false
  ) => {
    const layer = host.camadas.find((l) => l.id === layerId);
    if (!layer) return;

    if (typeof novoStrokeWidth === 'number' && Number.isFinite(novoStrokeWidth)) {
      layer.strokeWidth = Math.min(8, Math.max(0.5, novoStrokeWidth));
    }
    if (typeof novoDashArray === 'string') {
      layer.dashArray = novoDashArray;
    }

    const strokeWidthAtual =
      typeof layer.strokeWidth === 'number' && Number.isFinite(layer.strokeWidth) ? layer.strokeWidth : 2;
    const dashArrayAtual = typeof layer.dashArray === 'string' ? layer.dashArray : '';

    const slider = shadow.querySelector(`[data-layer-stroke-width="${layerId}"]`) as HTMLInputElement | null;
    if (slider) slider.value = String(strokeWidthAtual);

    if (!preservarInputDigitacao) {
      const inputNumero = shadow.getElementById(`input-stroke-${layerId}`) as HTMLInputElement | null;
      if (inputNumero) inputNumero.value = String(strokeWidthAtual);
    }

    const previewLine = shadow.getElementById(`preview-stroke-line-${layerId}`);
    if (previewLine) {
      const estiloPreview = calcularEstiloPreviewTracado(dashArrayAtual, strokeWidthAtual);
      previewLine.setAttribute('stroke-width', String(strokeWidthAtual));
      previewLine.setAttribute('stroke-dasharray', estiloPreview.dasharray);
      previewLine.setAttribute('stroke-linecap', estiloPreview.linecap);
    }

    if (persistirAgora) host.salvarLembrancaEstado();
    else host.agendarSalvarLembranca();

    host.dispararEvento('ui-camada-tracado', {
      camadaId: layer.id,
      strokeWidth: strokeWidthAtual,
      dashArray: dashArrayAtual
    });
  };

  shadow.querySelectorAll('[data-layer-stroke-width]').forEach((slider) => {
    slider.addEventListener('input', (e) => {
      const layerId = slider.getAttribute('data-layer-stroke-width');
      if (!layerId) return;
      const val = parseFloat((e.target as HTMLInputElement).value);
      if (!Number.isFinite(val)) return;
      atualizarTracadoNoDOM(layerId, val, undefined, false);
    });
    slider.addEventListener('change', (e) => {
      const layerId = slider.getAttribute('data-layer-stroke-width');
      if (!layerId) return;
      const val = parseFloat((e.target as HTMLInputElement).value);
      if (!Number.isFinite(val)) return;
      atualizarTracadoNoDOM(layerId, val, undefined, true);
    });
  });

  shadow.querySelectorAll('[data-layer-stroke-width-input]').forEach((inputEl) => {
    const input = inputEl as HTMLInputElement;
    input.addEventListener('input', () => {
      const layerId = input.getAttribute('data-layer-stroke-width-input');
      if (!layerId) return;
      const val = parseFloat(input.value.replace(',', '.'));
      if (!Number.isFinite(val)) return;
      atualizarTracadoNoDOM(layerId, val, undefined, false, true);
    });
    const confirmar = () => {
      const layerId = input.getAttribute('data-layer-stroke-width-input');
      if (!layerId) return;
      const layer = host.camadas.find((l) => l.id === layerId);
      if (!layer) return;
      const val = parseFloat(input.value.replace(',', '.'));
      if (Number.isFinite(val)) {
        atualizarTracadoNoDOM(layerId, val, undefined, true, false);
      } else {
        const atual =
          typeof layer.strokeWidth === 'number' && Number.isFinite(layer.strokeWidth) ? layer.strokeWidth : 2;
        input.value = String(atual);
      }
    };
    input.addEventListener('change', confirmar);
    input.addEventListener('blur', confirmar);
  });

  shadow.querySelectorAll('[data-layer-dash-select]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      const layerId = sel.getAttribute('data-layer-dash-select');
      if (!layerId) return;
      const dash = (e.target as HTMLSelectElement).value;
      atualizarTracadoNoDOM(layerId, undefined, dash, true);
    });
  });

  // Botão excluir camada no drawer (com salvaguarda de confirmação em 2 passos)
  shadow.querySelectorAll('[data-delete-layer]').forEach((btn) => {
    let confirmTimeout: ReturnType<typeof setTimeout> | null = null;
    const resetarConfirmacao = () => {
      if (confirmTimeout) {
        clearTimeout(confirmTimeout);
        confirmTimeout = null;
      }
      btn.classList.remove('confirming');
      const label = btn.querySelector('.ui-btn-label');
      if (label) label.textContent = 'Excluir';
    };
    btn.addEventListener('ui-cancelar-confirmacao', resetarConfirmacao);

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const layerId = btn.getAttribute('data-delete-layer');
      if (!layerId) return;

      const isConfirming = btn.classList.contains('confirming');
      if (!isConfirming) {
        btn.classList.add('confirming');
        const label = btn.querySelector('.ui-btn-label');
        if (label) label.textContent = 'Confirmar Exclusão?';

        confirmTimeout = setTimeout(() => {
          confirmTimeout = null;
          if (!btn.isConnected) return;
          resetarConfirmacao();
        }, 3500);
      } else {
        resetarConfirmacao();
        host.dispararEvento('ui-camada-excluida', { camadaId: layerId });
        const selecionadasAntes = host.selectedFeatureIds.size;
        // Promover subcamadas para raiz para evitar perda acidental de dados
        host.camadas.forEach((c) => {
          if (c.parentId === layerId) c.parentId = null;
        });
        host.removerCamada(layerId);
        if (host.selectedFeatureIds.size !== selecionadasAntes) host.notificarMudancaSelecao();
      }
    });
  });

  // Adicionar subcamada dentro de uma camada
  shadow.querySelectorAll('[data-add-sublayer]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const parentId = btn.getAttribute('data-add-sublayer');
      host.dispararEvento('ui-camada-adicionar', { parentId });
    });
  });

  conectarMostrarMais(host, shadow);

  // Target circle da camada (seleção em lote das feições da camada e suas subcamadas)
  shadow.querySelectorAll('[data-layer-target]').forEach((target) => {
    target.addEventListener('click', (e: Event) => {
      e.stopPropagation();
      const me = e as MouseEvent;
      const layerId = target.getAttribute('data-layer-target');
      if (!layerId) return;

      const layerFeats = obterFeicoesVisiveisNoEscopo(host.camadas, host.feicoes, layerId, host.searchQuery);
      if (layerFeats.length === 0) return;

      const allSelected = layerFeats.every((f) => host.selectedFeatureIds.has(f.id));
      if (allSelected) {
        layerFeats.forEach((f) => host.selectedFeatureIds.delete(f.id));
      } else {
        if (!me.ctrlKey && !me.metaKey) host.selectedFeatureIds.clear();
        layerFeats.forEach((f) => host.selectedFeatureIds.add(f.id));
      }
      host.lastClickedFeatureId = layerFeats[layerFeats.length - 1].id;
      host.sincronizarSelecaoDOM();
      host.notificarMudancaSelecao();
    });
  });
}

/** Botão "Mostrar mais" do aviso de truncamento (paginação incremental das feições de uma camada). */
export function conectarMostrarMais(host: CamadasHostCompleto, raiz: ParentNode): void {
  raiz.querySelectorAll('[data-layer-show-more]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const layerId = btn.getAttribute('data-layer-show-more');
      if (layerId) host.incrementarLimiteFeicoes(layerId);
    });
  });
}

/** Mantém o ícone do botão "expandir/recolher todas" coerente com o estado individual das camadas */
export function atualizarIconeExpansaoGlobal(host: CamadasHostCompleto, shadow: ShadowRoot): void {
  const btn = shadow.getElementById('btn-toggle-all-expand');
  if (!btn) return;
  const todasExpandidas =
    host.camadas.length > 0 && host.camadas.every((l) => host.expandedLayers.has(l.id));
  const chevron = btn.querySelector('.ui-chevron-icon');
  if (chevron) chevron.classList.toggle('open', todasExpandidas);
  definirRotuloControle(
    btn,
    todasExpandidas ? 'Recolher Todos os Grupos' : 'Expandir Todos os Grupos'
  );
}

/** Mantém o ícone do botão "ocultar/exibir todas" coerente com o estado individual das camadas */
function atualizarIconeVisibilidadeGlobal(host: CamadasHostCompleto, shadow: ShadowRoot): void {
  const btn = shadow.getElementById('btn-toggle-all-vis');
  if (!btn) return;
  const todasVisiveis = host.camadas.every((l) => l.visible !== false);
  btn.innerHTML = todasVisiveis ? ICONES.olhoAberto : ICONES.olhoFechado;
  definirRotuloControle(btn, todasVisiveis ? 'Ocultar Todas as Camadas' : 'Exibir Todas as Camadas');
}
