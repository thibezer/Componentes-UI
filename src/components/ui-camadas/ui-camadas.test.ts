import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import './ui-camadas';
import type { UICamadas } from './ui-camadas';
import { UIBus } from '../../core/ui-bus';
import type { CamadaItem, FeicaoItem } from './tipos';
import { calcularComprimentoLinha, calcularAreaPoligono, formatarMetricaFeicoes } from './camadas-metricas';
import { MAPAS_BASE_PADRAO, renderizarGridMapasBase } from './camadas-mapas-base';
import { escapeHtml, sanitizarCorCss } from './camadas-utils';

describe('UICamadas - Painel de Camadas GIS/CAD', () => {
  let painel: UICamadas;

  let mockCamadas: CamadaItem[];
  let mockFeicoes: FeicaoItem[];

  function criarMockDados() {
    mockCamadas = [
      { id: 'camada-1', name: 'Lotes Urbanos', color: '#00E08A', visible: true, locked: false },
      { id: 'camada-2', name: 'Rede Viária', color: '#38bdf8', visible: true, locked: false }
    ];

    mockFeicoes = [
      {
        id: 'feat-1',
        name: 'Lote 01 Quadra A',
        layerId: 'camada-1',
        type: 'Polygon',
        visible: true,
        locked: false,
        color: '#00E08A',
        coordinates: [
          [-23.55052, -46.633308],
          [-23.55152, -46.633308],
          [-23.55152, -46.634308],
          [-23.55052, -46.634308],
          [-23.55052, -46.633308]
        ]
      },
      {
        id: 'feat-2',
        name: 'Lote 02 Quadra A',
        layerId: 'camada-1',
        type: 'Polygon',
        visible: true,
        locked: false,
        color: '#00E08A',
        coordinates: [
          [-23.55252, -46.633308],
          [-23.55352, -46.633308],
          [-23.55352, -46.634308],
          [-23.55252, -46.634308],
          [-23.55252, -46.633308]
        ]
      },
      {
        id: 'feat-3',
        name: 'Avenida Principal',
        layerId: 'camada-2',
        type: 'LineString',
        visible: true,
        locked: false,
        color: '#38bdf8',
        coordinates: [
          [-23.5500, -46.6300],
          [-23.5550, -46.6350]
        ]
      }
    ];
  }

  beforeEach(() => {
    document.body.innerHTML = '';
    criarMockDados();
    painel = document.createElement('ui-camadas') as UICamadas;
    document.body.appendChild(painel);
  });

  it('deve inicializar com Shadow DOM e estrutura base', () => {
    const shadow = painel.shadowRoot;
    expect(shadow).toBeTruthy();
    expect(shadow?.getElementById('panel-container')).toBeTruthy();
    expect(shadow?.getElementById('painel-corpo')).toBeTruthy();
  });

  it('deve renderizar camadas e feições passadas via definirCamadas', () => {
    painel.definirCamadas(mockCamadas, mockFeicoes);

    const shadow = painel.shadowRoot!;
    const grupos = shadow.querySelectorAll('.ui-layer-group');
    expect(grupos.length).toBe(2);

    const feicoesRenderizadas = shadow.querySelectorAll('.ui-feat-row');
    expect(feicoesRenderizadas.length).toBe(3);

    const lote1 = shadow.querySelector('[data-feat-row="feat-1"]');
    expect(lote1).toBeTruthy();
    expect(lote1?.textContent).toContain('Lote 01 Quadra A');
  });

  it('deve alternar visibilidade de camada e emitir evento ui-camada-visibilidade', () => {
    painel.definirCamadas(mockCamadas, mockFeicoes);
    const spy = vi.fn();
    painel.addEventListener('ui-camada-visibilidade', spy);

    const shadow = painel.shadowRoot!;
    const btnOlho = shadow.querySelector('[data-layer-eye="camada-1"]') as HTMLElement;
    expect(btnOlho).toBeTruthy();

    btnOlho.click();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].detail).toEqual({
      camadaId: 'camada-1',
      visivel: false
    });
  });

  it('deve selecionar camada ativa ao clicar na linha da camada', () => {
    painel.definirCamadas(mockCamadas, mockFeicoes);
    const spy = vi.fn();
    painel.addEventListener('ui-camada-selecionada', spy);

    const shadow = painel.shadowRoot!;
    const linhaCamada2 = shadow.querySelector('[data-layer-row="camada-2"]') as HTMLElement;
    expect(linhaCamada2).toBeTruthy();

    linhaCamada2.click();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].detail.camadaId).toBe('camada-2');
    expect(painel.camadaAtivaId).toBe('camada-2');
  });

  it('deve selecionar feição ao clicar na linha e emitir ui-feicao-selecionada', () => {
    painel.definirCamadas(mockCamadas, mockFeicoes);
    const spy = vi.fn();
    painel.addEventListener('ui-feicao-selecionada', spy);

    const linha = painel.shadowRoot!.querySelector('[data-feat-select="feat-1"]') as HTMLElement;
    expect(linha).toBeTruthy();
    linha.click();

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].detail.feicaoId).toBe('feat-1');
    expect(painel.selectedFeatureIds.has('feat-1')).toBe(true);
  });

  it('deve selecionar todas as feições de uma camada pelo target circle', () => {
    painel.definirCamadas(mockCamadas, mockFeicoes);

    const shadow = painel.shadowRoot!;
    const targetCamada1 = shadow.querySelector('[data-layer-target="camada-1"]') as HTMLElement;
    expect(targetCamada1).toBeTruthy();

    targetCamada1.click();
    expect(painel.selectedFeatureIds.has('feat-1')).toBe(true);
    expect(painel.selectedFeatureIds.has('feat-2')).toBe(true);
    expect(painel.selectedFeatureIds.has('feat-3')).toBe(false);
  });

  it('deve calcular métricas geodésicas corretamente', () => {
    const coordsLinha = [
      [-23.5500, -46.6300],
      [-23.5550, -46.6350]
    ];
    const len = calcularComprimentoLinha(coordsLinha);
    expect(len).toBeGreaterThan(500);

    const coordsPoligono = [
      [-23.55052, -46.633308],
      [-23.55152, -46.633308],
      [-23.55152, -46.634308],
      [-23.55052, -46.634308],
      [-23.55052, -46.633308]
    ];
    const area = calcularAreaPoligono(coordsPoligono);
    expect(area).toBeGreaterThan(1000);

    const formatado = formatarMetricaFeicoes([mockFeicoes[0]]);
    expect(formatado).toBeTruthy();
  });

  it('deve alternar e configurar propriedades da camada pelo drawer', () => {
    painel.definirCamadas(mockCamadas, mockFeicoes);
    const shadow = painel.shadowRoot!;

    // Abre configurações da camada 1
    const btnSettings = shadow.querySelector('[data-layer-settings="camada-1"]') as HTMLElement;
    expect(btnSettings).toBeTruthy();
    btnSettings.click();

    expect(painel.activeSettingsLayerId).toBe('camada-1');
    const drawer = shadow.getElementById('settings-drawer-camada-1');
    expect(drawer).toBeTruthy();
    expect(drawer?.querySelector('[data-layer-color-picker="camada-1"]')).toBeTruthy();
    expect(drawer?.querySelector('[data-layer-opacity-slider="camada-1"]')).toBeTruthy();

    const inputOp = drawer?.querySelector('[data-layer-opacity-input="camada-1"]') as HTMLInputElement;
    const sliderOp = drawer?.querySelector('[data-layer-opacity-slider="camada-1"]') as HTMLInputElement;
    expect(inputOp).toBeTruthy();
    expect(inputOp.value).toBe('100');

    const spyOp = vi.fn();
    painel.addEventListener('ui-camada-opacidade', spyOp);

    inputOp.value = '42';
    inputOp.dispatchEvent(new Event('input', { bubbles: true }));
    expect(painel.camadas[0].opacity).toBe(0.42);
    expect(sliderOp.value).toBe('0.42');

    inputOp.value = '150';
    inputOp.dispatchEvent(new Event('change', { bubbles: true }));
    expect(inputOp.value).toBe('100');
    expect(painel.camadas[0].opacity).toBe(1);

    sliderOp.value = '0.25';
    sliderOp.dispatchEvent(new Event('input', { bubbles: true }));
    expect(inputOp.value).toBe('25');

    inputOp.value = '';
    inputOp.dispatchEvent(new Event('blur', { bubbles: true }));
    expect(inputOp.value).toBe('25');

    expect(spyOp).toHaveBeenCalledTimes(3);
  });

  it('deve colapsar e expandir através dos métodos e atributos', () => {
    const spy = vi.fn();
    painel.addEventListener('ui-colapso-alterado', spy);

    painel.colapsar();
    expect(painel.colapsado).toBe(true);
    expect(painel.hasAttribute('colapsado')).toBe(true);

    painel.expandir();
    expect(painel.colapsado).toBe(false);
    expect(painel.hasAttribute('colapsado')).toBe(false);

    painel.setAttribute('colapsado', '');
    expect(spy).not.toHaveBeenCalled();
  });

  it('deve emitir ui-colapso-alterado apenas quando o usuário clica no botão de expandir', () => {
    painel.colapsar();
    const spy = vi.fn();
    painel.addEventListener('ui-colapso-alterado', spy);

    (painel.shadowRoot!.getElementById('btn-expandir-flutuante') as HTMLElement).click();
    expect(painel.colapsado).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].detail).toEqual({ colapsado: false });
  });

  describe('Mutação programática vs. interação do usuário', () => {
    const eventosPainel = [
      'ui-camada-selecionada',
      'ui-camada-visibilidade',
      'ui-feicoes-selecionadas',
      'ui-feicao-selecionada',
      'ui-mapa-base-alterado',
      'ui-colapso-alterado',
      'ui-redimensionar-altura'
    ];

    beforeEach(() => {
      // Isola do estado persistido por testes anteriores
      localStorage.clear();
      document.body.innerHTML = '';
      painel = document.createElement('ui-camadas') as UICamadas;
      painel.setAttribute('persistir', 'false');
      document.body.appendChild(painel);
    });

    function espionarTodos() {
      const spy = vi.fn();
      eventosPainel.forEach((nome) => painel.addEventListener(nome, spy));
      return spy;
    }

    it('não deve disparar eventos quando o consumidor altera propriedades, atributos ou métodos públicos', () => {
      const spy = espionarTodos();

      painel.layers = mockCamadas;
      painel.features = mockFeicoes;
      painel.definirCamadaAtiva('camada-2');
      painel.camadaAtivaId = 'camada-1';
      painel.setAttribute('camada-ativa', 'camada-2');
      painel.selecionarFeicao('feat-1');
      painel.selecionarFeicoes(['feat-1', 'feat-2']);
      painel.removerFeicao('feat-2');
      painel.limparSelecao();
      painel.alternarVisibilidadeTodas();
      painel.selecionarMapaBase('ruas');
      painel.setAttribute('mapa-base-ativo', 'satelite');
      painel.colapsado = true;
      painel.alternarColapso();
      painel.definirAltura(360);
      painel.altura = 420;

      expect(spy).not.toHaveBeenCalled();
      expect(painel.camadaAtivaId).toBe('camada-2');
      expect(painel.layers.map((c) => c.id)).toEqual(['camada-1', 'camada-2']);
    });

    it('deve refletir element.layers = [...] no DOM sem reemitir eventos (sem loop de sincronização)', () => {
      painel.layers = mockCamadas;
      let reatribuicoes = 0;
      painel.addEventListener('ui-camada-visibilidade', (e) => {
        const { camadaId, visivel } = (e as CustomEvent).detail;
        reatribuicoes++;
        // Padrão de app reativo: o estado externo é atualizado e reatribuído ao componente
        painel.layers = painel.layers.map((c) => (c.id === camadaId ? { ...c, visible: visivel } : c));
      });

      (painel.shadowRoot!.querySelector('[data-layer-eye="camada-1"]') as HTMLElement).click();

      expect(reatribuicoes).toBe(1);
      const linha = painel.shadowRoot!.querySelector('[data-layer-row="camada-1"]');
      expect(linha?.classList.contains('hidden-layer')).toBe(true);
    });

    it('deve emitir eventos quando o usuário interage com o mapa base e a limpeza por teclado', () => {
      painel.definirCamadas(mockCamadas, mockFeicoes);
      const spyMapa = vi.fn();
      const spySelecao = vi.fn();
      painel.addEventListener('ui-mapa-base-alterado', spyMapa);
      painel.addEventListener('ui-feicoes-selecionadas', spySelecao);

      const card = painel.shadowRoot!.querySelector('[data-basemap-id]:not(.active)') as HTMLElement;
      expect(card).toBeTruthy();
      card.click();
      expect(spyMapa).toHaveBeenCalledTimes(1);

      painel.selecionarFeicoes(['feat-1']);
      painel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(spySelecao).toHaveBeenCalledTimes(1);
      expect(spySelecao.mock.calls[0][0].detail.feicoesIds).toEqual([]);
    });

    it('deve permitir optar explicitamente pela emissão via parâmetro emitirEvento', () => {
      painel.definirCamadas(mockCamadas, mockFeicoes);
      const spy = vi.fn();
      painel.addEventListener('ui-camada-selecionada', spy);

      painel.definirCamadaAtiva('camada-2', true);
      expect(spy).toHaveBeenCalledTimes(1);
    });
  });

  it('deve executar ações em massa através dos botões do rodapé', () => {
    painel.definirCamadas(mockCamadas, mockFeicoes);
    painel.selecionarFeicoes(['feat-1', 'feat-2']);

    const spy = vi.fn();
    painel.addEventListener('ui-acao-massa', spy);

    const shadow = painel.shadowRoot!;
    // Olho e cadeado coletivos foram removidos (redundantes com as linhas da árvore)
    expect(shadow.getElementById('btn-footer-vis')).toBeNull();
    expect(shadow.getElementById('btn-footer-lock')).toBeNull();

    const btnFooterDel = shadow.getElementById('btn-footer-del') as HTMLButtonElement;
    expect(btnFooterDel).toBeTruthy();
    expect(btnFooterDel.disabled).toBe(false);
  });

  it('deve sanitizar cores CSS e escapar strings HTML com segurança', () => {
    expect(escapeHtml('<script>alert("xss")</script>')).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(sanitizarCorCss('#00E08A')).toBe('#00E08A');
    expect(sanitizarCorCss('rgba(0, 224, 138, 0.5)')).toBe('rgba(0, 224, 138, 0.5)');
    expect(sanitizarCorCss('red; background-image: url(malicious.jpg)', '#00E08A')).toBe('#00E08A');
    expect(sanitizarCorCss('', '#38bdf8')).toBe('#38bdf8');
  });

  it('deve exigir confirmação em 2 passos para exclusão de camada', () => {
    painel.definirCamadas(mockCamadas, mockFeicoes);
    const shadow = painel.shadowRoot!;

    // Abre configurações da camada 1
    const btnSettings = shadow.querySelector('[data-layer-settings="camada-1"]') as HTMLElement;
    btnSettings.click();

    const btnDelete = shadow.querySelector('[data-delete-layer="camada-1"]') as HTMLElement;
    expect(btnDelete).toBeTruthy();

    const spyExclusao = vi.fn();
    painel.addEventListener('ui-camada-excluida', spyExclusao);

    // 1º Clique: entra no estado de confirmação
    btnDelete.click();
    expect(btnDelete.classList.contains('confirming')).toBe(true);
    expect(btnDelete.textContent).toContain('Confirmar Exclusão?');
    expect(spyExclusao).not.toHaveBeenCalled();

    // 2º Clique: confirma e remove a camada
    btnDelete.click();
    expect(spyExclusao).toHaveBeenCalledTimes(1);
    expect(spyExclusao.mock.calls[0][0].detail.camadaId).toBe('camada-1');
    expect(painel.camadas.some((l) => l.id === 'camada-1')).toBe(false);
  });

  it('deve permitir renomear camada via inline double-click e tecla Enter', () => {
    painel.definirCamadas(mockCamadas, mockFeicoes);
    const shadow = painel.shadowRoot!;
    const spy = vi.fn();
    painel.addEventListener('ui-camada-renomeada', spy);

    const trigger = shadow.querySelector('[data-layer-name-trigger="camada-1"]') as HTMLElement;
    expect(trigger).toBeTruthy();

    // Dispara duplo-clique
    trigger.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));

    const input = shadow.querySelector('[data-inline-layer-input="camada-1"]') as HTMLInputElement;
    expect(input).toBeTruthy();
    input.value = 'Lotes Comerciais Alterado';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].detail.novoNome).toBe('Lotes Comerciais Alterado');
    expect(painel.camadas.find((l) => l.id === 'camada-1')?.name).toBe('Lotes Comerciais Alterado');
  });

  describe('Persistência e Lembrança de Estado (LocalStorage)', () => {
    beforeEach(() => {
      localStorage.clear();
    });

    it('deve salvar e restaurar o estado de expansão/recolhimento das camadas (lembrança)', () => {
      painel.id = 'painel-gis-lembranca';
      painel.definirCamadas(mockCamadas, mockFeicoes);

      // Ambas expandidas no início
      expect(painel.expandedLayers.has('camada-1')).toBe(true);
      expect(painel.expandedLayers.has('camada-2')).toBe(true);

      // Usuário recolhe a camada-1 clicando no botão de expandir
      const shadow = painel.shadowRoot!;
      const btnExpandCamada1 = shadow.querySelector('[data-layer-expand="camada-1"]') as HTMLElement;
      expect(btnExpandCamada1).toBeTruthy();
      btnExpandCamada1.click();

      // Verifica que agora está recolhida
      expect(painel.expandedLayers.has('camada-1')).toBe(false);

      // Simula uma nova sessão / retorno à página
      const painelRetorno = document.createElement('ui-camadas') as UICamadas;
      painelRetorno.id = 'painel-gis-lembranca';
      document.body.appendChild(painelRetorno);

      painelRetorno.definirCamadas(mockCamadas, mockFeicoes);

      // O painel deve lembrar que camada-1 estava recolhida e camada-2 expandida!
      expect(painelRetorno.expandedLayers.has('camada-1')).toBe(false);
      expect(painelRetorno.expandedLayers.has('camada-2')).toBe(true);
    });

    it('deve lembrar alterações visuais da camada como visibilidade, bloqueio e cor', () => {
      painel.id = 'painel-gis-props';
      painel.definirCamadas(mockCamadas, mockFeicoes);

      const shadow = painel.shadowRoot!;

      // 1. Oculta camada-1
      const btnOlho = shadow.querySelector('[data-layer-eye="camada-1"]') as HTMLElement;
      btnOlho.click();

      // 2. Trava camada-1
      const btnLock = shadow.querySelector('[data-layer-lock="camada-1"]') as HTMLElement;
      btnLock.click();

      // Simula retorno
      const painelRetorno = document.createElement('ui-camadas') as UICamadas;
      painelRetorno.id = 'painel-gis-props';
      document.body.appendChild(painelRetorno);

      painelRetorno.definirCamadas(mockCamadas, mockFeicoes);

      const camada1Retornada = painelRetorno.camadas.find((l) => l.id === 'camada-1');
      expect(camada1Retornada?.visible).toBe(false);
      expect(camada1Retornada?.locked).toBe(true);
    });

    it('deve lembrar o estado colapsado do painel e camada ativa', () => {
      painel.id = 'painel-colapso';
      painel.colapsar();
      painel.definirCamadas(mockCamadas, mockFeicoes);
      painel.definirCamadaAtiva('camada-2');

      expect(painel.colapsado).toBe(true);
      expect(painel.camadaAtivaId).toBe('camada-2');

      // Simula nova inicialização
      const painelRetorno = document.createElement('ui-camadas') as UICamadas;
      painelRetorno.id = 'painel-colapso';
      document.body.appendChild(painelRetorno);

      expect(painelRetorno.colapsado).toBe(true);
      expect(painelRetorno.camadaAtivaId).toBe('camada-2');
    });

    it('deve respeitar persistir="false" desativando o salvamento no storage', () => {
      painel.id = 'painel-sem-storage';
      painel.persistir = false;
      painel.definirCamadas(mockCamadas, mockFeicoes);

      const shadow = painel.shadowRoot!;
      const btnExpandCamada1 = shadow.querySelector('[data-layer-expand="camada-1"]') as HTMLElement;
      btnExpandCamada1.click();

      // localStorage não deve conter a chave
      const chave = painel.obterChaveStorageAtual();
      expect(localStorage.getItem(chave)).toBeNull();
    });

    it('deve limpar dados salvos ao chamar limparLembranca()', () => {
      painel.id = 'painel-limpar';
      painel.definirCamadas(mockCamadas, mockFeicoes);

      const chave = painel.obterChaveStorageAtual();
      expect(localStorage.getItem(chave)).toBeTruthy();

      painel.limparLembranca();
      expect(localStorage.getItem(chave)).toBeNull();
    });

    it('deve persistir e restaurar altura configurada pelo programador ou usuário', () => {
      painel.id = 'painel-altura-persistencia';
      painel.definirAltura(480);
      expect(painel.style.height).toBe('480px');

      // Novo painel com mesmo ID deve restaurar a altura
      const outroPainel = document.createElement('ui-camadas') as UICamadas;
      outroPainel.id = 'painel-altura-persistencia';
      document.body.appendChild(outroPainel);

      expect(outroPainel.style.height).toBe('480px');
      expect(outroPainel.style.getPropertyValue('--ui-camadas-altura')).toBe('480px');
    });
  });

  describe('Redimensionamento Vertical e Estabilidade de Altura', () => {
    it('deve conter o resizer de altura na estrutura do Shadow DOM', () => {
      const shadow = painel.shadowRoot!;
      const resizer = shadow.getElementById('resizer-altura');
      expect(resizer).toBeTruthy();
      expect(painel.redimensionavel).toBe(false);

      painel.redimensionavel = true;
      expect(painel.hasAttribute('redimensionavel')).toBe(true);
      expect(painel.redimensionavel).toBe(true);
    });

    it('deve permitir definir altura via método sem disparar evento (mutação programática)', () => {
      const spy = vi.fn();
      painel.addEventListener('ui-redimensionar-altura', spy);

      painel.definirAltura(380);
      expect(painel.style.height).toBe('380px');
      expect(painel.style.getPropertyValue('--ui-camadas-altura')).toBe('380px');
      expect(spy).not.toHaveBeenCalled();
    });

    it('deve resetar altura ao receber duplo clique no resizer', () => {
      const shadow = painel.shadowRoot!;
      const resizer = shadow.getElementById('resizer-altura')!;
      painel.definirAltura(450);
      expect(painel.style.height).toBe('450px');

      const spy = vi.fn();
      painel.addEventListener('ui-redimensionar-altura', spy);
      resizer.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      expect(spy).toHaveBeenCalledWith(expect.objectContaining({ detail: { altura: null } }));
      expect(painel.style.height).toBe('');
      expect(painel.style.getPropertyValue('--ui-camadas-altura')).toBe('');
    });

    it('deve manter a estabilidade da altura mesmo com apenas 1 camada ou vazia', () => {
      painel.definirAltura(500);
      painel.definirCamadas([{ id: 'c1', name: 'Única Camada', color: '#00E08A', visible: true, locked: false }]);

      // O container e o host devem manter a altura definida sem colapsar
      expect(painel.style.height).toBe('500px');
      const container = painel.shadowRoot!.getElementById('panel-container');
      expect(container).toBeTruthy();
    });
  });

  it('mantém o foco no botão de configurações ao abri-lo pelo teclado (re-render)', () => {
    painel.definirCamadas(mockCamadas, mockFeicoes);
    document.body.appendChild(painel);
    const shadow = painel.shadowRoot!;
    const btn = shadow.querySelector('[data-layer-settings="camada-1"]') as HTMLElement;
    btn.focus();
    btn.click();
    expect(shadow.getElementById('settings-drawer-camada-1')).not.toBeNull();
    const ativo = shadow.activeElement as HTMLElement | null;
    expect(ativo?.getAttribute('data-layer-settings')).toBe('camada-1');
    expect(ativo?.isConnected).toBe(true);
  });

  it('emLote agrupa várias mutações em uma única renderização', () => {
    painel.definirCamadas(mockCamadas, []);
    const render = vi.spyOn(painel as unknown as { render: () => void }, 'render');
    painel.emLote(() => {
      for (let i = 0; i < 20; i++) painel.adicionarFeicao({ id: `n-${i}`, name: `N ${i}`, layerId: 'camada-1', type: 'Point' } as FeicaoItem);
    });
    expect(render).toHaveBeenCalledTimes(1);
    expect(painel.feicoes).toHaveLength(20);
    painel.adicionarFeicao({ id: 'solta', name: 'S', layerId: 'camada-1', type: 'Point' } as FeicaoItem);
    expect(render).toHaveBeenCalledTimes(2);
  });

  it('definirCamadas troca a camada ativa que deixou de existir', () => {
    painel.definirCamadas(mockCamadas, mockFeicoes);
    painel.definirCamadaAtiva('camada-2');
    painel.definirCamadas([{ id: 'nova', name: 'Nova', color: '#fff', visible: true, locked: false }], []);
    expect(painel.camadaAtivaId).toBe('nova');
  });

  it('selecionarFeicao seleciona feição de camada recolhida', () => {
    painel.definirCamadas(mockCamadas, mockFeicoes);
    painel.colapsarTodas();
    painel.selecionarFeicao('feat-1');
    expect(painel.obterFeicoesSelecionadas().map((f) => f.id)).toEqual(['feat-1']);
    painel.selecionarFeicao('inexistente');
    expect(painel.obterFeicoesSelecionadas().map((f) => f.id)).toEqual(['feat-1']);
  });

  it('a ordem da aplicação vence a do usuário quando ela mudou; senão vale a do usuário', async () => {
    const { reidratarCamadasComOverrides } = await import('./camadas-persistencia');
    const c = (id: string) => ({ id, name: id, color: '#fff' }) as CamadaItem;
    const estado = { versao: 1, expandedLayerIds: [], collapsedLayerIds: [], ordemCamadasIds: ['c', 'b', 'a'], ordemOrigemIds: ['a', 'b', 'c'] };
    const igual = [c('a'), c('b'), c('c')];
    reidratarCamadasComOverrides(igual, estado, new Set());
    expect(igual.map((x) => x.id)).toEqual(['c', 'b', 'a']);
    const reordenada = [c('b'), c('a'), c('c')];
    reidratarCamadasComOverrides(reordenada, estado, new Set());
    expect(reordenada.map((x) => x.id)).toEqual(['b', 'a', 'c']);
    const comNova = [c('a'), c('b'), c('c'), c('d')];
    reidratarCamadasComOverrides(comNova, estado, new Set());
    expect(comNova.map((x) => x.id)).toEqual(['c', 'b', 'a', 'd']);
  });

  it('excluir uma camada apaga o override guardado dela', async () => {
    const { carregarEstadoPersistido } = await import('./camadas-persistencia');
    painel.setAttribute('storage-key', 'teste-removidas');
    painel.definirCamadas(mockCamadas, mockFeicoes);
    painel.alternarVisibilidadeTodas();
    expect(Object.keys(carregarEstadoPersistido(painel.obterChaveStorageAtual())!.camadasOverrides!)).toContain('camada-2');
    painel.removerCamada('camada-2');
    expect(Object.keys(carregarEstadoPersistido(painel.obterChaveStorageAtual())!.camadasOverrides!)).not.toContain('camada-2');
    painel.limparLembranca();
  });

  it('avisa quando dois painéis dividem a chave de persistência padrão', () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const a = document.createElement('ui-camadas');
    const b = document.createElement('ui-camadas');
    const antes = aviso.mock.calls.length;
    document.body.append(a, b);
    expect(aviso.mock.calls.slice(antes).some((c) => String(c[0]).includes('storage-key'))).toBe(true);
    aviso.mockRestore();
  });

  describe('Métricas Geodésicas e Cálculo de Área com Furos', () => {
    it('deve calcular área de anel simples e polígono sem furos', () => {
      // Quadrado de ~0.001 graus em latitude/longitude (~111m x ~102m em SP)
      const anelExterior = [
        [-23.550, -46.630],
        [-23.551, -46.630],
        [-23.551, -46.631],
        [-23.550, -46.631],
        [-23.550, -46.630]
      ];
      const areaSimples = calcularAreaPoligono(anelExterior);
      expect(areaSimples).toBeGreaterThan(10000); // Mais de 10.000 m²

      const areaPolygonUnico = calcularAreaPoligono([anelExterior]);
      expect(Math.round(areaPolygonUnico)).toBe(Math.round(areaSimples));
    });

    it('deve abater a área de furos interiores (donut/holes)', () => {
      const anelExterior = [
        [-23.550, -46.630],
        [-23.552, -46.630],
        [-23.552, -46.632],
        [-23.550, -46.632],
        [-23.550, -46.630]
      ];
      const anelFuro = [
        [-23.5505, -46.6305],
        [-23.5515, -46.6305],
        [-23.5515, -46.6315],
        [-23.5505, -46.6315],
        [-23.5505, -46.6305]
      ];

      const areaSemFuro = calcularAreaPoligono([anelExterior]);
      const areaComFuro = calcularAreaPoligono([anelExterior, anelFuro]);
      const areaApenasFuro = calcularAreaPoligono([anelFuro]);

      expect(areaSemFuro).toBeGreaterThan(areaComFuro);
      expect(Math.round(areaComFuro)).toBe(Math.round(areaSemFuro - areaApenasFuro));
    });

    it('deve calcular corretamente a área somada de um MultiPolygon', () => {
      const poly1 = [
        [
          [-23.550, -46.630],
          [-23.551, -46.630],
          [-23.551, -46.631],
          [-23.550, -46.631],
          [-23.550, -46.630]
        ]
      ];
      const poly2 = [
        [
          [-23.560, -46.640],
          [-23.561, -46.640],
          [-23.561, -46.641],
          [-23.560, -46.641],
          [-23.560, -46.640]
        ]
      ];

      const areaP1 = calcularAreaPoligono(poly1);
      const areaP2 = calcularAreaPoligono(poly2);
      const areaMulti = calcularAreaPoligono([poly1, poly2]);

      expect(Math.round(areaMulti)).toBe(Math.round(areaP1 + areaP2));
    });
  });

  describe('Adaptadores de Compatibilidade (Canvas CAD <-> UI Camadas)', () => {
    it('deve converter CanvasLayerDef para CamadaItem com mapeamento fiel', async () => {
      const { converterCanvasLayerParaCamadaItem, converterCamadaItemParaCanvasLayer } = await import('./camadas-adapters');
      const canvasLayer = {
        id: 'layer-sigef',
        nome: 'Acervo Fundiário SIGEF',
        categoria: 'wms' as const,
        tipo: 'wms' as const,
        visivel: true,
        opacidade: 0.85,
        zIndex: 390,
        interativo: true,
        bloqueada: false,
        estilo: { corPrimaria: '#f59e0b' }
      };

      const camadaItem = converterCanvasLayerParaCamadaItem(canvasLayer);
      expect(camadaItem.id).toBe('layer-sigef');
      expect(camadaItem.name).toBe('Acervo Fundiário SIGEF');
      expect(camadaItem.color).toBe('#f59e0b');
      expect(camadaItem.visible).toBe(true);
      expect(camadaItem.locked).toBe(false);
      expect(camadaItem.opacity).toBe(0.85);

      const voltaCanvas = converterCamadaItemParaCanvasLayer(camadaItem);
      expect(voltaCanvas.id).toBe('layer-sigef');
      expect(voltaCanvas.nome).toBe('Acervo Fundiário SIGEF');
      expect(voltaCanvas.visivel).toBe(true);
      expect(voltaCanvas.bloqueada).toBe(false);
      expect(voltaCanvas.opacidade).toBe(0.85);
    });

    it('deve converter feição genérica do Canvas para FeicaoItem', async () => {
      const { converterFeicaoParaItem } = await import('./camadas-adapters');
      const feicaoCanvas = {
        id: 'poly-1',
        nome: 'Lote 01 Quadra A',
        camadaId: 'lotes',
        tipo: 'Polygon',
        cor: '#00E08A',
        visivel: true,
        bloqueada: false,
        status: 'oficial',
        coordenadas: [
          [-23.55, -46.63],
          [-23.551, -46.63]
        ]
      };

      const item = converterFeicaoParaItem(feicaoCanvas);
      expect(item.id).toBe('poly-1');
      expect(item.name).toBe('Lote 01 Quadra A');
      expect(item.layerId).toBe('lotes');
      expect(item.type).toBe('Polygon');
      expect(item.color).toBe('#00E08A');
      expect(item.status).toBe('oficial');
    });
  });

  describe('Rodapé Aprimorado e Prevenção de Conflitos Visuais', () => {
    it('deve exibir modo resumo com botões gerais e ocultar ações em massa quando não há seleção', () => {
      painel.definirCamadas(mockCamadas, mockFeicoes);
      const shadow = painel.shadowRoot!;

      const footer = shadow.querySelector('.ui-tree-footer');
      expect(footer).toBeTruthy();
      expect(footer?.classList.contains('sem-selecao')).toBe(true);

      const count = shadow.getElementById('footer-count');
      const label = shadow.getElementById('footer-label');
      expect(count?.textContent).toBe('2');
      expect(label?.getAttribute('aria-label')).toBe('2 camadas');
      expect(label?.querySelector('svg')).toBeTruthy();

      // Criação de camada/grupo e exclusão de camada ficam no rodapé (sem duplicar na toolbar)
      expect(shadow.getElementById('btn-footer-new-group')).toBeTruthy();
      expect(shadow.getElementById('btn-footer-new-layer')).toBeTruthy();
      expect(shadow.getElementById('btn-footer-del-layer')).toBeTruthy();
      expect(shadow.getElementById('btn-add-group')).toBeNull();
      expect(shadow.getElementById('btn-add-layer')).toBeNull();

      const actionsGerais = shadow.querySelector('.ui-footer-actions-gerais') as HTMLElement;
      expect(actionsGerais.style.display).not.toBe('none');
      const bulkActions = shadow.querySelector('.ui-footer-bulk-actions') as HTMLElement;
      expect(bulkActions.style.display).toBe('none');
    });

    it('deve transicionar para modo ações em massa com preview de cor e seletor hierárquico ao selecionar feições', () => {
      painel.definirCamadas(mockCamadas, mockFeicoes);
      const shadow = painel.shadowRoot!;

      painel.selecionarFeicoes(['feat-1']);

      const footer = shadow.querySelector('.ui-tree-footer');
      expect(footer?.classList.contains('tem-selecao')).toBe(true);

      const count = shadow.getElementById('footer-count');
      const label = shadow.getElementById('footer-label');
      expect(count?.textContent).toBe('1');
      expect(label?.getAttribute('aria-label')).toBe('1 selecionado');

      const actionsGerais = shadow.querySelector('.ui-footer-actions-gerais') as HTMLElement;
      expect(actionsGerais.style.display).toBe('none');
      const bulkActions = shadow.querySelector('.ui-footer-bulk-actions') as HTMLElement;
      expect(bulkActions.style.display).toBe('flex');

      // Cor, métrica e botão "X" foram removidos do rodapé (Esc limpa a seleção)
      expect(shadow.getElementById('preview-footer-color')).toBeNull();
      expect(shadow.getElementById('btn-footer-clear')).toBeNull();
      expect(shadow.querySelector('.ui-footer-metric')).toBeNull();
      expect(shadow.getElementById('select-footer-move')).toBeTruthy();
    });

    it('deve disparar evento ui-camada-grupo-adicionar ao clicar no botão de novo grupo', () => {
      painel.definirCamadas(mockCamadas, mockFeicoes);
      const shadow = painel.shadowRoot!;

      const spy = vi.fn();
      painel.addEventListener('ui-camada-grupo-adicionar', spy);

      const btnNewGroup = shadow.getElementById('btn-footer-new-group') as HTMLElement;
      expect(btnNewGroup).toBeTruthy();
      btnNewGroup.click();

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0].detail.isGroup).toBe(true);
    });
  });

  describe('Hierarquia de Camadas (Camadas dentro de outras Camadas)', () => {
    it('deve renderizar subcamadas aninhadas dentro do container da camada pai', () => {
      const camadasHierarquicas: CamadaItem[] = [
        { id: 'grupo-1', name: 'Grupo Urbanismo', isGroup: true, visible: true },
        { id: 'sub-1', name: 'Loteamento', parentId: 'grupo-1', visible: true },
        { id: 'sub-2', name: 'Arruamento', parentId: 'grupo-1', visible: true },
        { id: 'camada-raiz', name: 'Topografia Isolada', visible: true }
      ];

      painel.definirCamadas(camadasHierarquicas, []);
      const shadow = painel.shadowRoot!;

      const grupoEl = shadow.querySelector('.ui-layer-group[data-layer-id="grupo-1"]') as HTMLElement;
      expect(grupoEl).toBeTruthy();

      // As subcamadas devem estar DENTRO do ui-children-container do grupo
      const childrenContainer = grupoEl.querySelector('.ui-children-container');
      expect(childrenContainer).toBeTruthy();

      const sub1El = childrenContainer?.querySelector('.ui-layer-group[data-layer-id="sub-1"]');
      const sub2El = childrenContainer?.querySelector('.ui-layer-group[data-layer-id="sub-2"]');
      expect(sub1El).toBeTruthy();
      expect(sub2El).toBeTruthy();

      // Subcamada tem classe is-sublayer
      const sub1Row = sub1El?.querySelector('.ui-layer-row');
      expect(sub1Row?.classList.contains('is-sublayer')).toBe(true);

      // Camada raiz está fora do grupo
      const raizEl = shadow.querySelector('.ui-layer-group[data-layer-id="camada-raiz"]');
      expect(raizEl).toBeTruthy();
      expect(grupoEl.contains(raizEl!)).toBe(false);
    });

    it('deve colapsar subcamadas quando a camada pai é recolhida', () => {
      const camadasHierarquicas: CamadaItem[] = [
        { id: 'grupo-1', name: 'Grupo Urbanismo', isGroup: true, visible: true },
        { id: 'sub-1', name: 'Loteamento', parentId: 'grupo-1', visible: true }
      ];

      painel.definirCamadas(camadasHierarquicas, []);
      const shadow = painel.shadowRoot!;

      const grupoEl = shadow.querySelector('.ui-layer-group[data-layer-id="grupo-1"]') as HTMLElement;
      const expandBtn = grupoEl.querySelector('[data-layer-expand="grupo-1"]') as HTMLElement;
      const children = grupoEl.querySelector('.ui-children-container') as HTMLElement;

      expect(children.style.display).not.toBe('none');

      // Clica para recolher o grupo
      expandBtn.click();
      expect(children.style.display).toBe('none');
    });

    it('deve promover subcamadas para o nível raiz ao excluir uma camada pai', () => {
      const camadas: CamadaItem[] = [
        { id: 'grupo-pai', name: 'Grupo Pai', isGroup: true },
        { id: 'sub-filha', name: 'Sub Filha', parentId: 'grupo-pai' }
      ];

      painel.definirCamadas(camadas, []);
      painel.removerCamada('grupo-pai');

      expect(painel.camadas.some((c) => c.id === 'grupo-pai')).toBe(false);
      const subFilha = painel.camadas.find((c) => c.id === 'sub-filha');
      expect(subFilha).toBeTruthy();
      expect(subFilha?.parentId).toBeNull();
    });
  });

  describe('Seleção Múltipla de Camadas (Shift / Ctrl)', () => {
    const camadasLista: CamadaItem[] = [
      { id: 'c1', name: 'Camada 1', color: '#00E08A' },
      { id: 'c2', name: 'Camada 2', color: '#FF7033' },
      { id: 'c3', name: 'Camada 3', color: '#33B5FF' },
      { id: 'c4', name: 'Camada 4', color: '#FFB86C' }
    ];

    it('deve acumular e alternar camadas com Ctrl+Click emitindo ui-camadas-selecionadas', () => {
      painel.setAttribute('persistir', 'false');
      painel.definirCamadas(camadasLista, []);
      const shadow = painel.shadowRoot!;
      const spy = vi.fn();
      painel.addEventListener('ui-camadas-selecionadas', spy);

      const row1 = shadow.querySelector('[data-layer-row="c1"]') as HTMLElement;
      const row3 = shadow.querySelector('[data-layer-row="c3"]') as HTMLElement;

      row1.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(Array.from(painel.selectedLayerIds)).toEqual(['c1']);
      expect(row1.classList.contains('selected-row')).toBe(true);
      expect(row1.getAttribute('aria-selected')).toBe('true');

      row3.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
      expect(Array.from(painel.selectedLayerIds)).toEqual(['c1', 'c3']);
      expect(row3.classList.contains('selected-row')).toBe(true);

      // Ctrl+Click novamente remove c1
      row1.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
      expect(Array.from(painel.selectedLayerIds)).toEqual(['c3']);
      expect(row1.classList.contains('selected-row')).toBe(false);
      expect(row1.getAttribute('aria-selected')).toBe('false');

      const ultimoEvento = spy.mock.calls[spy.mock.calls.length - 1][0].detail;
      expect(ultimoEvento.camadasIds).toEqual(['c3']);
      expect(ultimoEvento.camadas.map((c: CamadaItem) => c.id)).toEqual(['c3']);
    });

    it('deve selecionar intervalo de camadas visíveis com Shift+Click', () => {
      painel.setAttribute('persistir', 'false');
      const camadasHierarquia: CamadaItem[] = [
        { id: 'g1', name: 'Grupo 1', isGroup: true },
        { id: 'sub1', name: 'Sub 1', parentId: 'g1' },
        { id: 'c2', name: 'Camada 2' },
        { id: 'c3', name: 'Camada 3' }
      ];
      painel.definirCamadas(camadasHierarquia, []);
      const shadow = painel.shadowRoot!;

      // Recolhe g1 para garantir que sub1 (oculta) não entra no intervalo
      (shadow.querySelector('[data-layer-expand="g1"]') as HTMLElement).click();

      const rowG1 = shadow.querySelector('[data-layer-row="g1"]') as HTMLElement;
      const rowC3 = shadow.querySelector('[data-layer-row="c3"]') as HTMLElement;

      rowG1.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      rowC3.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));

      expect(Array.from(painel.selectedLayerIds)).toEqual(['g1', 'c2', 'c3']);
      expect(painel.selectedLayerIds.has('sub1')).toBe(false);
    });

    it('deve limpar seleção de camadas com Escape e ao remover camada selecionada', () => {
      painel.setAttribute('persistir', 'false');
      painel.definirCamadas(camadasLista, []);
      painel.selecionarCamadas(['c1', 'c2'], false);
      expect(painel.obterCamadasSelecionadas().map((c) => c.id)).toEqual(['c1', 'c2']);

      painel.removerCamada('c1');
      expect(Array.from(painel.selectedLayerIds)).toEqual(['c2']);

      painel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(painel.selectedLayerIds.size).toBe(0);
    });
  });

  describe('Ajuste de Traçado da Camada', () => {
    it('deve exibir e atualizar espessura (slider e campo digitável) e estilo do traço emitindo ui-camada-tracado', () => {
      painel.definirCamadas([{ id: 'l1', name: 'Vias', color: '#FF7033', strokeWidth: 3, dashArray: '6, 6' }], []);
      const shadow = painel.shadowRoot!;

      // Abre o drawer de configurações
      (shadow.querySelector('[data-layer-settings="l1"]') as HTMLElement).click();

      const badgeAntigo = shadow.getElementById('badge-stroke-l1');
      const inputNumero = shadow.getElementById('input-stroke-l1') as HTMLInputElement;
      const previewLine = shadow.getElementById('preview-stroke-line-l1');
      const slider = shadow.querySelector('[data-layer-stroke-width="l1"]') as HTMLInputElement;
      const selectDash = shadow.querySelector('[data-layer-dash-select="l1"]') as HTMLSelectElement;
      const strokeInputs = shadow.querySelector('.ui-drawer-stroke-inputs');
      const drawerTexto = shadow.getElementById('settings-drawer-l1')?.textContent ?? '';

      expect(badgeAntigo).toBeNull();
      expect(drawerTexto).toContain('Traçado');
      expect(drawerTexto).not.toContain('Traçado Padrão');
      expect(strokeInputs?.contains(inputNumero)).toBe(true);
      expect(inputNumero.value).toBe('3');
      expect(slider.value).toBe('3');
      expect(selectDash.value).toBe('6, 6');
      expect(previewLine?.getAttribute('stroke-width')).toBe('3');
      expect(previewLine?.getAttribute('stroke-dasharray')).toBe('8, 6');
      expect(previewLine?.getAttribute('stroke-linecap')).toBe('butt');

      const spy = vi.fn();
      painel.addEventListener('ui-camada-tracado', spy);

      slider.value = '4.5';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      expect(inputNumero.value).toBe('4.5');
      expect(previewLine?.getAttribute('stroke-width')).toBe('4.5');
      expect(previewLine?.getAttribute('stroke-dasharray')).toBe('10, 7');
      expect(painel.camadas[0].strokeWidth).toBe(4.5);

      // Digita novo valor no campo numérico ao lado do slider
      inputNumero.value = '6';
      inputNumero.dispatchEvent(new Event('input', { bubbles: true }));
      expect(slider.value).toBe('6');
      expect(previewLine?.getAttribute('stroke-width')).toBe('6');
      expect(painel.camadas[0].strokeWidth).toBe(6);

      // Valor fora do limite deve fazer clamp ao confirmar
      inputNumero.value = '15';
      inputNumero.dispatchEvent(new Event('change', { bubbles: true }));
      expect(inputNumero.value).toBe('8');
      expect(slider.value).toBe('8');
      expect(painel.camadas[0].strokeWidth).toBe(8);

      // Valor vazio/inválido no blur/change deve restaurar o valor atual
      inputNumero.value = '';
      inputNumero.dispatchEvent(new Event('blur', { bubbles: true }));
      expect(inputNumero.value).toBe('8');

      selectDash.value = '2, 4';
      selectDash.dispatchEvent(new Event('change', { bubbles: true }));
      expect(previewLine?.getAttribute('stroke-dasharray')).toBe('0.01, 18');
      expect(previewLine?.getAttribute('stroke-linecap')).toBe('round');
      expect(painel.camadas[0].dashArray).toBe('2, 4');

      expect(spy).toHaveBeenCalledTimes(4);
      expect(spy.mock.calls[3][0].detail).toEqual({
        camadaId: 'l1',
        strokeWidth: 8,
        dashArray: '2, 4'
      });
    });

    it('deve persistir e restaurar strokeWidth e dashArray quando persistir estiver ativo', () => {
      const storageKey = 'teste-tracado-padrao';
      localStorage.removeItem(`ui_camadas_estado_${storageKey}`);

      const p1 = document.createElement('ui-camadas') as UICamadas;
      p1.setAttribute('persistir', 'true');
      p1.setAttribute('storage-key', storageKey);
      document.body.appendChild(p1);
      p1.definirCamadas([{ id: 'l1', name: 'Limites', color: '#00E08A' }], []);

      (p1.shadowRoot!.querySelector('[data-layer-settings="l1"]') as HTMLElement).click();
      const slider = p1.shadowRoot!.querySelector('[data-layer-stroke-width="l1"]') as HTMLInputElement;
      const selectDash = p1.shadowRoot!.querySelector('[data-layer-dash-select="l1"]') as HTMLSelectElement;

      slider.value = '5';
      slider.dispatchEvent(new Event('change', { bubbles: true }));
      selectDash.value = '8, 4, 2, 4';
      selectDash.dispatchEvent(new Event('change', { bubbles: true }));
      p1.remove();

      const p2 = document.createElement('ui-camadas') as UICamadas;
      p2.setAttribute('persistir', 'true');
      p2.setAttribute('storage-key', storageKey);
      document.body.appendChild(p2);
      p2.definirCamadas([{ id: 'l1', name: 'Limites', color: '#00E08A' }], []);

      expect(p2.camadas[0].strokeWidth).toBe(5);
      expect(p2.camadas[0].dashArray).toBe('8, 4, 2, 4');
      p2.remove();
      localStorage.removeItem(`ui_camadas_estado_${storageKey}`);
    });

    it('deve excluir camadas selecionadas pelo botão fixo no rodapé com confirmação em 2 passos', () => {
      painel.setAttribute('persistir', 'false');
      painel.definirCamadas(
        [
          { id: 'c1', name: 'Camada 1' },
          { id: 'c2', name: 'Camada 2' },
          { id: 'c3', name: 'Camada 3' }
        ],
        []
      );
      painel.selecionarCamadas(['c1', 'c2'], false);

      const shadow = painel.shadowRoot!;
      const btnDelLayer = shadow.getElementById('btn-footer-del-layer') as HTMLButtonElement;
      expect(btnDelLayer).toBeTruthy();
      expect(btnDelLayer.disabled).toBe(false);

      const spy = vi.fn();
      painel.addEventListener('ui-camada-excluida', spy);

      // 1º clique entra em confirmação
      btnDelLayer.click();
      expect(btnDelLayer.classList.contains('confirming')).toBe(true);
      expect(spy).not.toHaveBeenCalled();

      // 2º clique exclui as camadas selecionadas
      btnDelLayer.click();
      expect(spy).toHaveBeenCalledTimes(2);
      expect(painel.camadas.map((c) => c.id)).toEqual(['c3']);
      expect(painel.selectedLayerIds.size).toBe(0);
    });
  });

  describe('Customização e Composição (::part() e <slot>)', () => {
    it('deve expor parts granulares no Shadow DOM para estilização externa', () => {
      painel.definirCamadas(mockCamadas, mockFeicoes);
      painel.selecionarCamada('camada-1', false);
      painel.selecionarFeicao('feat-1', false);
      painel.setAttribute('mostrar-mapas-base', 'true');

      const shadow = painel.shadowRoot!;
      expect(shadow.querySelector('[part~="base"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="corpo"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="toolbar"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="titulo"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="contador"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="busca"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="campo-busca"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="arvore"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="grupo"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="camada"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="camada-selecionada"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="feicao"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="feicao-selecionada"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="barra-cor"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="rodape"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="rodape-acoes"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="mapas-base"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="mapa-base-card"]')).toBeTruthy();
      expect(shadow.querySelector('[part~="resizer"]')).toBeTruthy();
    });

    it('deve projetar slots declarativos (topo, cabecalho-acoes, rodape-acoes, rodape-extra, vazio) e preservá-los após re-render', () => {
      const elemento = document.createElement('ui-painel-camadas') as UICamadas;
      elemento.innerHTML = `
        <div slot="topo" id="custom-topo">Banner Topo</div>
        <button slot="cabecalho-acoes" id="custom-header-btn" type="button">+</button>
        <button slot="rodape-acoes" id="custom-footer-btn" type="button">Exportar</button>
        <div slot="rodape-extra" id="custom-footer-extra">Status extra</div>
        <div slot="vazio" id="custom-empty">Nenhuma camada ainda</div>
      `;
      document.body.appendChild(elemento);

      const shadow = elemento.shadowRoot!;
      const verificarSlots = () => {
        const slotTopo = shadow.querySelector('slot[name="topo"]') as HTMLSlotElement | null;
        const slotHeader = shadow.querySelector('slot[name="cabecalho-acoes"]') as HTMLSlotElement | null;
        const slotFooter = shadow.querySelector('slot[name="rodape-acoes"]') as HTMLSlotElement | null;
        const slotFooterExtra = shadow.querySelector('slot[name="rodape-extra"]') as HTMLSlotElement | null;
        const slotVazio = shadow.querySelector('slot[name="vazio"]') as HTMLSlotElement | null;

        expect(slotTopo?.assignedElements().map((el) => el.id)).toEqual(['custom-topo']);
        expect(slotHeader?.assignedElements().map((el) => el.id)).toEqual(['custom-header-btn']);
        expect(slotFooter?.assignedElements().map((el) => el.id)).toEqual(['custom-footer-btn']);
        expect(slotFooterExtra?.assignedElements().map((el) => el.id)).toEqual(['custom-footer-extra']);
        expect(slotVazio?.assignedElements().map((el) => el.id)).toEqual(['custom-empty']);
      };

      verificarSlots();

      // Re-render ao atualizar dados: slots persistentes e internos continuam projetando o Light DOM
      elemento.definirCamadas(mockCamadas, mockFeicoes);
      expect((shadow.querySelector('slot[name="topo"]') as HTMLSlotElement).assignedElements().map((el) => el.id)).toEqual(['custom-topo']);
      expect((shadow.querySelector('slot[name="cabecalho-acoes"]') as HTMLSlotElement).assignedElements().map((el) => el.id)).toEqual(['custom-header-btn']);
      expect((shadow.querySelector('slot[name="rodape-acoes"]') as HTMLSlotElement).assignedElements().map((el) => el.id)).toEqual(['custom-footer-btn']);
      expect((shadow.querySelector('slot[name="rodape-extra"]') as HTMLSlotElement).assignedElements().map((el) => el.id)).toEqual(['custom-footer-extra']);
      // Com camadas presentes, o slot vazio não é exibido
      expect(shadow.querySelector('slot[name="vazio"]')).toBeNull();

      // Ao limpar camadas, o slot vazio volta a projetar o conteúdo do Light DOM
      elemento.definirCamadas([], []);
      expect((shadow.querySelector('slot[name="vazio"]') as HTMLSlotElement).assignedElements().map((el) => el.id)).toEqual(['custom-empty']);
    });
  });

  describe('Tokens, Mobile e Integração com UIBus', () => {
    it('deve reagir a densidade:alterada no UIBus enquanto conectado e limpar assinatura no disconnectedCallback', () => {
      expect(painel.densidade).toBe('normal');

      UIBus.definirDensidade('compacta');
      expect(painel.densidade).toBe('compacto');
      expect(painel.getAttribute('densidade')).toBe('compacto');

      UIBus.definirDensidade('normal');
      expect(painel.densidade).toBe('normal');

      // Ao desconectar, não deve mais reagir ao UIBus (zero vazamento)
      painel.remove();
      UIBus.definirDensidade('compacta');
      expect(painel.densidade).toBe('normal');
    });

    it('deve usar tokens --ui-*, safe-area no modo flutuante e área de toque >= 44px em pointer coarse', () => {
      const css = readFileSync(resolve(process.cwd(), 'src/components/ui-camadas/ui-camadas.css'), 'utf8');
      expect(css).toContain('--ui-fonte-base');
      expect(css).toContain('--ui-tamanho-caption');
      expect(css).toContain('--ui-espaco-sm');
      expect(css).toContain('safe-area-inset-');
      expect(css).toContain('@media (pointer: coarse)');
      expect(css).toContain('--ui-touch-target-min, 44px');
    });

    it('MAPAS_BASE_PADRAO não deve conter URLs externas hardcoded e deve renderizar preview vetorial offline', () => {
      const temUrlExterna = MAPAS_BASE_PADRAO.some((m) => /^https?:\/\//i.test(m.thumbnailUrl ?? ''));
      expect(temUrlExterna).toBe(false);

      painel.setAttribute('mostrar-mapas-base', 'true');
      const previewsOffline = painel.shadowRoot!.querySelectorAll('.ui-basemap-preview-none');
      expect(previewsOffline.length).toBe(MAPAS_BASE_PADRAO.length);
    });
  });

  describe('Otimizações de Performance e Segurança (Revisão /ui-kit-autor)', () => {
    it('deve declarar contain: layout style no :host para isolar reflow', () => {
      const css = readFileSync(resolve(process.cwd(), 'src/components/ui-camadas/ui-camadas.css'), 'utf8');
      expect(css).toContain('contain: layout style;');
    });

    it('não deve executar múltiplos renders ao configurar atributos antes de conectar ao DOM', () => {
      const el = document.createElement('ui-painel-camadas') as UICamadas;
      const spyRender = vi.spyOn(el, 'solicitarRenderizacao');

      el.setAttribute('titulo', 'Objetos');
      el.setAttribute('mostrar-busca', 'false');
      el.setAttribute('mostrar-rodape', 'false');
      el.setAttribute('flutuante', '');

      expect(spyRender).not.toHaveBeenCalled();

      document.body.appendChild(el);
      expect(el.shadowRoot!.querySelector('[part~="titulo"]')?.textContent?.trim()).toBe('Objetos');
      expect(el.shadowRoot!.getElementById('input-layer-search')).toBeNull();
      expect(el.shadowRoot!.querySelector('.ui-tree-footer')).toBeNull();
      el.remove();
    });

    it('deve sanitizar thumbnailUrl insegura nos mapas base e aceitar URLs seguras', () => {
      const html = renderizarGridMapasBase(
        [
          { id: 'xss', nome: 'Inseguro', thumbnailUrl: 'javascript:alert(1)' },
          { id: 'html', nome: 'DataHTML', thumbnailUrl: 'data:text/html,<script>alert(1)</script>' },
          { id: 'seguro-rel', nome: 'Local', thumbnailUrl: '/assets/sat.png' },
          { id: 'seguro-https', nome: 'Remoto', thumbnailUrl: 'https://exemplo.com/thumb.jpg' }
        ],
        'seguro-rel',
        false
      );

      expect(html).not.toContain('javascript:');
      expect(html).not.toContain('data:text/html');
      expect(html).toContain('src="/assets/sat.png"');
      expect(html).toContain('src="https://exemplo.com/thumb.jpg"');
    });

    it('deve manter cliques delegados de feição funcionando após desconexão e reconexão sem duplicar eventos', () => {
      const el = document.createElement('ui-painel-camadas') as UICamadas;
      document.body.appendChild(el);
      el.definirCamadas(mockCamadas, mockFeicoes);

      const spy = vi.fn();
      el.addEventListener('ui-feicao-visibilidade', spy);

      el.remove();
      document.body.appendChild(el);

      const btnOlho = el.shadowRoot!.querySelector('[data-feat-eye="feat-1"]') as HTMLElement;
      btnOlho.click();
      expect(spy).toHaveBeenCalledTimes(1);
      el.remove();
    });
  });
});


