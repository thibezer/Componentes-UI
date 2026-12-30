import { describe, it, expect, beforeEach, vi } from 'vitest';
import './ui-tabela-propriedades';
import type { UITabelaPropriedades, CategoriaPropriedades, SeletorTipoItem } from './ui-tabela-propriedades';
import type { UIListaFlutuante } from '../ui-lista-flutuante/ui-lista-flutuante';

describe('UITabelaPropriedades - Paleta CAD & Revit', () => {
  let tabela: UITabelaPropriedades;

  const mockCategorias: CategoriaPropriedades[] = [
    {
      id: 'geral',
      titulo: 'Geral',
      aberto: true,
      propriedades: [
        { id: 'cor', rotulo: 'Cor', tipo: 'cor', valor: '#ff0000' },
        { id: 'camada', rotulo: 'Camada', tipo: 'selecao', valor: '0', opcoes: [{ id: '0', rotulo: '0' }, { id: 'topo', rotulo: 'Topografia' }] },
        { id: 'espessura', rotulo: 'Espessura', tipo: 'numero', valor: 2.5, unidade: 'mm' }
      ]
    },
    {
      id: 'geometria',
      titulo: 'Geometria',
      aberto: true,
      propriedades: [
        { id: 'raio', rotulo: 'Raio', tipo: 'numero', valor: 266.5336, casasDecimais: 4, unidade: 'm' },
        { id: 'diametro', rotulo: 'Diâmetro', tipo: 'readonly', valor: 533.0673, unidade: 'm' },
        { id: 'visivel', rotulo: 'Visível', tipo: 'booleano', valor: true }
      ]
    }
  ];

  const mockTipos: SeletorTipoItem[] = [
    { id: 'circulo', rotulo: 'Círculo', subtipo: 'Geometria Vetorial 2D' },
    { id: 'poligono', rotulo: 'Polígono', subtipo: 'Perímetro do Imóvel' }
  ];

  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    tabela = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;
    document.body.appendChild(tabela);
  });

  it('deve inicializar com Shadow DOM e cabeçalho padrão', () => {
    const shadow = tabela.shadowRoot;
    expect(shadow).toBeTruthy();
    const titulo = shadow?.querySelector('#header-titulo-texto');
    expect(titulo?.textContent).toBe('Propriedades');
  });

  it('deve renderizar categorias e propriedades passadas via propriedade JavaScript', () => {
    tabela.categorias = mockCategorias;

    const shadow = tabela.shadowRoot!;
    const categoriasRenderizadas = shadow.querySelectorAll('.ui-prop__categoria');
    expect(categoriasRenderizadas.length).toBe(2);

    const linhas = shadow.querySelectorAll('.ui-prop__linha');
    expect(linhas.length).toBe(6);

    const linhaRaio = shadow.querySelector('[data-prop-id="raio"]');
    expect(linhaRaio).toBeTruthy();
    expect(linhaRaio?.querySelector('.ui-prop__col-rotulo')?.textContent).toContain('Raio');
    const inputRaio = linhaRaio?.querySelector('input') as HTMLInputElement;
    expect(inputRaio.value).toBe('266.5336');
  });

  it('deve emitir evento ui-propriedade-alterada no modo imediato (AutoCAD)', () => {
    tabela.categorias = mockCategorias;
    const spy = vi.fn();
    tabela.addEventListener('ui-propriedade-alterada', spy);

    const shadow = tabela.shadowRoot!;
    const inputRaio = shadow.querySelector('[data-prop-id="raio"] input') as HTMLInputElement;

    inputRaio.value = '300';
    inputRaio.dispatchEvent(new Event('change'));

    expect(spy).toHaveBeenCalledTimes(1);
    const detail = spy.mock.calls[0][0].detail;
    expect(detail.id).toBe('raio');
    expect(detail.valor).toBe(300);
    expect(detail.valorAnterior).toBe(266.5336);
    expect(tabela.obterValor('raio')).toBe(300);
  });

  it('deve suportar modo manual (Revit) com dirty state, aplicar e desfazer', () => {
    tabela.setAttribute('modo-aplicar', 'manual');
    tabela.categorias = mockCategorias;

    expect(tabela.dirty).toBe(false);

    const shadow = tabela.shadowRoot!;
    const btnAplicar = shadow.querySelector('#btn-aplicar') as HTMLButtonElement;
    const btnDesfazer = shadow.querySelector('#btn-desfazer') as HTMLButtonElement;

    expect(btnAplicar.disabled).toBe(true);
    expect(btnDesfazer.disabled).toBe(true);

    // Altera um valor
    const inputEspessura = shadow.querySelector('[data-prop-id="espessura"] input') as HTMLInputElement;
    inputEspessura.value = '5.0';
    inputEspessura.dispatchEvent(new Event('change'));

    expect(tabela.dirty).toBe(true);
    expect(btnAplicar.disabled).toBe(false);
    expect(btnDesfazer.disabled).toBe(false);

    // Testa Desfazer
    const spyDesfazer = vi.fn();
    tabela.addEventListener('ui-desfazer', spyDesfazer);
    btnDesfazer.click();

    expect(tabela.dirty).toBe(false);
    expect(tabela.obterValor('espessura')).toBe(2.5);
    expect(spyDesfazer).toHaveBeenCalled();

    // Altera novamente e testa Aplicar
    inputEspessura.value = '4.0';
    inputEspessura.dispatchEvent(new Event('change'));

    const spyAplicar = vi.fn();
    tabela.addEventListener('ui-aplicar', spyAplicar);
    btnAplicar.click();

    expect(tabela.dirty).toBe(false);
    expect(tabela.obterValor('espessura')).toBe(4);
    expect(spyAplicar).toHaveBeenCalled();
  });

  it('deve filtrar propriedades em tempo real pelo campo de busca', () => {
    tabela.setAttribute('filtro', '');
    tabela.categorias = mockCategorias;

    const shadow = tabela.shadowRoot!;
    const inputFiltro = shadow.querySelector('#filtro-input') as HTMLInputElement;
    expect(inputFiltro).toBeTruthy();

    // Filtra por "raio"
    inputFiltro.value = 'raio';
    inputFiltro.dispatchEvent(new Event('input'));

    const linhasVisiveis = shadow.querySelectorAll('.ui-prop__linha');
    expect(linhasVisiveis.length).toBe(1);
    expect(linhasVisiveis[0].getAttribute('data-prop-id')).toBe('raio');

    // Categoria 'geral' deve ficar oculta
    const catGeral = shadow.querySelector('[data-cat-id="geral"]');
    expect(catGeral).toBeNull();
  });

  it('deve alternar e colapsar categorias corretamente', () => {
    tabela.categorias = mockCategorias;

    const shadow = tabela.shadowRoot!;
    const catGeral = shadow.querySelector('[data-cat-id="geral"]') as HTMLElement;
    expect(catGeral.classList.contains('ui-prop__categoria--aberta')).toBe(true);

    // Clica no header da categoria para recolher
    const headerGeral = catGeral.querySelector('.ui-prop__categoria-header') as HTMLElement;
    headerGeral.click();

    expect(catGeral.classList.contains('ui-prop__categoria--aberta')).toBe(false);

    // Testa métodos públicos expandirTudo / colapsarTudo
    tabela.expandirTudo();
    expect(catGeral.classList.contains('ui-prop__categoria--aberta')).toBe(true);

    tabela.colapsarTudo();
    expect(catGeral.classList.contains('ui-prop__categoria--aberta')).toBe(false);
  });

  it('deve renderizar seletor de tipos e emitir evento ui-tipo-alterado', () => {
    tabela.tipos = mockTipos;
    tabela.tipoSelecionado = 'circulo';

    const spy = vi.fn();
    tabela.addEventListener('ui-tipo-alterado', spy);

    const shadow = tabela.shadowRoot!;
    const select = shadow.querySelector('.ui-prop__tipo-select') as UIListaFlutuante;
    expect(select).toBeTruthy();
    expect(select.value).toBe('circulo');

    select.value = 'poligono';
    select.dispatchEvent(new Event('change'));

    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: expect.objectContaining({ id: 'poligono' })
      })
    );
  });

  it('deve suportar edição e alternância em editor booleano', () => {
    tabela.categorias = mockCategorias;

    const shadow = tabela.shadowRoot!;
    const linhaVisivel = shadow.querySelector('[data-prop-id="visivel"]')!;
    const editorBool = linhaVisivel.querySelector('.ui-prop__editor-booleano') as HTMLElement;

    expect(tabela.obterValor('visivel')).toBe(true);
    editorBool.click();
    expect(tabela.obterValor('visivel')).toBe(false);
  });

  it('deve renderizar e manipular editores especiais CAD (linetype e lineweight)', () => {
    tabela.categorias = [
      {
        id: 'estilos_cad',
        titulo: 'Estilos CAD',
        aberto: true,
        propriedades: [
          { id: 'tipo_linha', rotulo: 'Linetype', tipo: 'linetype', valor: 'ByLayer' },
          { id: 'esp_linha', rotulo: 'Lineweight', tipo: 'lineweight', valor: 'ByLayer' },
          { id: 'cor_cad', rotulo: 'Color CAD', tipo: 'cor-cad', valor: 'Red' }
        ]
      }
    ];

    const shadow = tabela.shadowRoot!;

    // 1. Linetype com SVG
    const linhaLinetype = shadow.querySelector('[data-prop-id="tipo_linha"]')!;
    const svgLinha = linhaLinetype.querySelector('.ui-prop__linha-amostra-svg line') as SVGLineElement;
    expect(svgLinha).toBeTruthy();

    const selectLinetype = linhaLinetype.querySelector('.ui-prop__linha-select') as UIListaFlutuante;
    expect(selectLinetype.value).toBe('ByLayer');

    selectLinetype.value = 'Dashed';
    selectLinetype.dispatchEvent(new Event('change'));
    expect(tabela.obterValor('tipo_linha')).toBe('Dashed');
    expect(svgLinha.getAttribute('stroke-dasharray')).toBe('6,3');

    // 2. Lineweight com espessura proporcional
    const linhaLineweight = shadow.querySelector('[data-prop-id="esp_linha"]')!;
    const svgEspessura = linhaLineweight.querySelector('.ui-prop__espessura-amostra-svg line') as SVGLineElement;
    expect(svgEspessura).toBeTruthy();

    const selectEspessura = linhaLineweight.querySelector('.ui-prop__espessura-select') as UIListaFlutuante;
    selectEspessura.value = '0.50 mm';
    selectEspessura.dispatchEvent(new Event('change'));
    expect(tabela.obterValor('esp_linha')).toBe('0.50 mm');
    expect(Number(svgEspessura.getAttribute('stroke-width'))).toBeGreaterThan(1.5);

    // 3. Cor CAD
    const linhaCorCad = shadow.querySelector('[data-prop-id="cor_cad"]')!;
    const amostraCor = linhaCorCad.querySelector('.ui-prop__cor-amostra') as HTMLElement;
    expect(['#ff0000', 'rgb(255, 0, 0)']).toContain(amostraCor.style.backgroundColor);
  });

  it('deve disparar eventos de ações rápidas do AutoCAD (Quick Select, Select Objects, QuickCalc)', () => {
    tabela.setAttribute('estilo-visual', 'autocad');
    tabela.tipos = mockTipos;

    const spyQuick = vi.fn();
    const spySelect = vi.fn();
    const spyCalc = vi.fn();

    tabela.addEventListener('ui-quick-select', spyQuick);
    tabela.addEventListener('ui-selecionar-objetos', spySelect);
    tabela.addEventListener('ui-calculadora', spyCalc);

    const shadow = tabela.shadowRoot!;
    const btns = shadow.querySelectorAll('.ui-prop__btn-autocad');
    expect(btns.length).toBe(3);

    (btns[0] as HTMLButtonElement).click();
    expect(spyQuick).toHaveBeenCalledTimes(1);

    (btns[1] as HTMLButtonElement).click();
    expect(spySelect).toHaveBeenCalledTimes(1);

    (btns[2] as HTMLButtonElement).click();
    expect(spyCalc).toHaveBeenCalledTimes(1);
  });

  it('deve alternar a compressão vertical (densidade) ao clicar no botão de densidade ou chamar alternarDensidade()', () => {
    const shadow = tabela.shadowRoot!;
    const btnDensidade = shadow.querySelector('#btn-densidade') as HTMLButtonElement;
    expect(btnDensidade).toBeTruthy();

    const spyDensidade = vi.fn();
    tabela.addEventListener('ui-densidade-alterada', spyDensidade);

    // 1. Padrão -> Compacta
    btnDensidade.click();
    expect(tabela.getAttribute('densidade')).toBe('compacta');
    expect(tabela.densidade).toBe('compacta');
    expect(spyDensidade).toHaveBeenCalledWith(expect.objectContaining({ detail: { densidade: 'compacta' } }));

    // 2. Compacta -> Ultracompacta
    btnDensidade.click();
    expect(tabela.getAttribute('densidade')).toBe('ultracompacta');
    expect(tabela.densidade).toBe('ultracompacta');
    expect(spyDensidade).toHaveBeenCalledWith(expect.objectContaining({ detail: { densidade: 'ultracompacta' } }));

    // 3. Ultracompacta -> Padrão
    btnDensidade.click();
    expect(tabela.hasAttribute('densidade')).toBe(false);
    expect(tabela.densidade).toBe('padrao');
    expect(spyDensidade).toHaveBeenCalledWith(expect.objectContaining({ detail: { densidade: 'padrao' } }));
  });

  it('deve alternar modo flutuante (CAD) e emitir evento ui-flutuante-alterado', () => {
    const shadow = tabela.shadowRoot!;
    const btnFlutuante = shadow.querySelector('#btn-flutuante') as HTMLButtonElement;
    expect(btnFlutuante).toBeTruthy();

    const spyFlutuante = vi.fn();
    tabela.addEventListener('ui-flutuante-alterado', spyFlutuante);

    // 1. Alterna para flutuante via botão
    btnFlutuante.click();
    expect(tabela.hasAttribute('flutuante')).toBe(true);
    expect(tabela.flutuante).toBe(true);
    expect(tabela.style.position).toBe('fixed');
    expect(spyFlutuante).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: expect.objectContaining({ flutuante: true })
      })
    );

    // 2. Desacopla / Volta ao normal via método público
    const estado = tabela.alternarFlutuante();
    expect(estado).toBe(false);
    expect(tabela.hasAttribute('flutuante')).toBe(false);
    expect(tabela.flutuante).toBe(false);
    expect(tabela.style.position).toBe('');
  });

  it('deve alternar colapso horizontal para coluna estreita e emitir evento ui-colapso-horizontal', () => {
    const shadow = tabela.shadowRoot!;
    const btnColapsarHorizontal = shadow.querySelector('#btn-colapsar-horizontal') as HTMLButtonElement;
    const faixaEstreita = shadow.querySelector('#faixa-estreita') as HTMLElement;
    expect(btnColapsarHorizontal).toBeTruthy();
    expect(faixaEstreita).toBeTruthy();

    const spyColapso = vi.fn();
    tabela.addEventListener('ui-colapso-horizontal', spyColapso);

    // 1. Colapsa horizontalmente via botão do header
    btnColapsarHorizontal.click();
    expect(tabela.hasAttribute('colapsado')).toBe(true);
    expect(tabela.colapsado).toBe(true);
    expect(spyColapso).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: { colapsado: true }
      })
    );

    // 2. Expande de volta clicando na faixa estreita
    faixaEstreita.click();
    expect(tabela.hasAttribute('colapsado')).toBe(false);
    expect(tabela.colapsado).toBe(false);
    expect(spyColapso).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: { colapsado: false }
      })
    );

    // 3. Testa setter da propriedade
    tabela.colapsado = true;
    expect(tabela.hasAttribute('colapsado')).toBe(true);
    tabela.colapsado = false;
    expect(tabela.hasAttribute('colapsado')).toBe(false);
  });

  it('deve renderizar a 2ª linha (tipo e botões CAD) com estilo borderless integrado à barra', () => {
    tabela.setAttribute('estilo-visual', 'autocad');
    tabela.tipos = mockTipos;

    const shadow = tabela.shadowRoot!;
    const linhaTipo = shadow.querySelector('.ui-prop__tipo-autocad-bar') as HTMLElement;
    expect(linhaTipo).toBeTruthy();

    const seletorTipo = shadow.querySelector('.ui-prop__tipo-select') as HTMLElement;
    expect(seletorTipo).toBeTruthy();

    const btnsAcao = shadow.querySelectorAll('.ui-prop__btn-autocad');
    expect(btnsAcao.length).toBe(3);
  });

  describe('Memória e Persistência das Abas/Categorias Abertas', () => {
    it('deve lembrar em memória quais categorias estavam abertas/fechadas ao trocar `categorias` (mesmo com persistir="false")', () => {
      tabela.setAttribute('persistir', 'false');
      tabela.categorias = [
        { id: 'geral', titulo: 'Geral', aberto: true, propriedades: [{ id: 'cor', rotulo: 'Cor', tipo: 'texto', valor: 'Red' }] },
        { id: 'avancado', titulo: 'Avançado', aberto: false, propriedades: [{ id: 'tag', rotulo: 'Tag', tipo: 'texto', valor: 'X' }] }
      ];

      // Usuário fecha "geral" e abre "avancado"
      const shadow = tabela.shadowRoot!;
      (shadow.querySelector('[data-cat-id="geral"] .ui-prop__categoria-header') as HTMLElement).click();
      (shadow.querySelector('[data-cat-id="avancado"] .ui-prop__categoria-header') as HTMLElement).click();

      expect(shadow.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(false);
      expect(shadow.querySelector('[data-cat-id="avancado"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(true);

      // Aplicação seleciona outro objeto e reatribui novos objetos de categoria com os padrões iniciais
      tabela.categorias = [
        { id: 'geral', titulo: 'Geral', aberto: true, propriedades: [{ id: 'cor', rotulo: 'Cor', tipo: 'texto', valor: 'Blue' }] },
        { id: 'avancado', titulo: 'Avançado', aberto: false, propriedades: [{ id: 'tag', rotulo: 'Tag', tipo: 'texto', valor: 'Y' }] },
        { id: 'extras', titulo: 'Extras', aberto: false, propriedades: [{ id: 'obs', rotulo: 'Obs', tipo: 'texto', valor: '' }] }
      ];

      expect(shadow.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(false);
      expect(shadow.querySelector('[data-cat-id="avancado"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(true);
      // Categoria nova nunca tocada respeita seu padrão
      expect(shadow.querySelector('[data-cat-id="extras"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(false);
    });

    it('deve persistir e restaurar categorias abertas/fechadas no localStorage entre sessões', () => {
      tabela.id = 'painel-props-sessao';
      tabela.categorias = [
        { id: 'geral', titulo: 'Geral', aberto: true, propriedades: [{ id: 'cor', rotulo: 'Cor', tipo: 'texto', valor: 'Red' }] },
        { id: 'geometria', titulo: 'Geometria', aberto: true, propriedades: [{ id: 'x', rotulo: 'X', tipo: 'numero', valor: 10 }] },
        { id: 'avancado', titulo: 'Avançado', aberto: false, propriedades: [{ id: 'tag', rotulo: 'Tag', tipo: 'texto', valor: 'A' }] }
      ];

      const shadow1 = tabela.shadowRoot!;
      (shadow1.querySelector('[data-cat-id="geral"] .ui-prop__categoria-header') as HTMLElement).click();
      (shadow1.querySelector('[data-cat-id="avancado"] .ui-prop__categoria-header') as HTMLElement).click();

      // Simula recarregamento da página criando uma nova instância com o mesmo id
      const retorno = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;
      retorno.id = 'painel-props-sessao';
      document.body.appendChild(retorno);
      retorno.categorias = [
        { id: 'geral', titulo: 'Geral', aberto: true, propriedades: [{ id: 'cor', rotulo: 'Cor', tipo: 'texto', valor: 'Red' }] },
        { id: 'geometria', titulo: 'Geometria', aberto: true, propriedades: [{ id: 'x', rotulo: 'X', tipo: 'numero', valor: 10 }] },
        { id: 'avancado', titulo: 'Avançado', aberto: false, propriedades: [{ id: 'tag', rotulo: 'Tag', tipo: 'texto', valor: 'A' }] }
      ];

      const shadow2 = retorno.shadowRoot!;
      expect(shadow2.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(false);
      expect(shadow2.querySelector('[data-cat-id="geometria"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(true);
      expect(shadow2.querySelector('[data-cat-id="avancado"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(true);
    });

    it('deve persistir expandirTudo/colapsarTudo e emitir ui-categorias-estado', () => {
      tabela.storageKey = 'painel-bulk';
      tabela.categorias = mockCategorias;

      const spy = vi.fn();
      tabela.addEventListener('ui-categorias-estado', spy);

      tabela.colapsarTudo();
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          detail: expect.objectContaining({
            estado: { geral: false, geometria: false },
            abertas: [],
            fechadas: ['geral', 'geometria']
          })
        })
      );

      const retorno = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;
      retorno.storageKey = 'painel-bulk';
      document.body.appendChild(retorno);
      retorno.categorias = [
        { id: 'geral', titulo: 'Geral', aberto: true, propriedades: [] },
        { id: 'geometria', titulo: 'Geometria', aberto: true, propriedades: [] }
      ];
      expect(retorno.shadowRoot!.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(false);
      expect(retorno.shadowRoot!.querySelector('[data-cat-id="geometria"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(false);

      retorno.expandirTudo();
      expect(retorno.obterEstadoCategorias()).toEqual({ geral: true, geometria: true });
    });

    it('deve respeitar persistir="false" sem ler nem gravar no localStorage', () => {
      localStorage.setItem(
        'ui_tabela_propriedades_estado_sem-persist',
        JSON.stringify({ versao: 1, categorias: { geral: false } })
      );

      const painel = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;
      painel.storageKey = 'sem-persist';
      painel.persistir = false;
      document.body.appendChild(painel);
      painel.categorias = [
        { id: 'geral', titulo: 'Geral', aberto: true, propriedades: [] }
      ];

      expect(painel.shadowRoot!.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(true);
      painel.toggleCategoria('geral');

      // Mantém exatamente o valor pré-existente no storage sem sobrescrever
      expect(JSON.parse(localStorage.getItem('ui_tabela_propriedades_estado_sem-persist')!).categorias).toEqual({ geral: false });
    });

    it('deve suportar obterEstadoCategorias(), definirEstadoCategorias(), obterChaveStorageAtual() e limparLembranca()', () => {
      tabela.storageKey = 'api-estado';
      expect(tabela.obterChaveStorageAtual()).toBe('ui_tabela_propriedades_estado_api-estado');

      tabela.categorias = [
        { id: 'geral', titulo: 'Geral', aberto: true, propriedades: [] },
        { id: 'geometria', titulo: 'Geometria', aberto: true, propriedades: [] }
      ];

      tabela.definirEstadoCategorias({ geral: false });
      expect(tabela.obterEstadoCategorias()).toEqual({ geral: false, geometria: true });
      expect(tabela.shadowRoot!.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(false);
      expect(localStorage.getItem(tabela.obterChaveStorageAtual())).toBeTruthy();

      tabela.limparLembranca();
      expect(localStorage.getItem(tabela.obterChaveStorageAtual())).toBeNull();
      expect(tabela.shadowRoot!.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(true);
    });
  });
});


