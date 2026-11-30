import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import './ui-tabela';
import type { UITabela } from './ui-tabela';
import { parseJsonSeguro } from './tabela-declarativa';

function criarTabela(): UITabela {
  const el = document.createElement('ui-tabela') as UITabela;
  document.body.appendChild(el);
  return el;
}

describe('ui-tabela: modo documento, impressão, rodapé e entrada declarativa', () => {
  let tabela: UITabela;

  beforeEach(() => {
    document.body.innerHTML = '';
    tabela = criarTabela();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('inclui regras @media print e :host([modo="documento"]) no CSS do componente', () => {
    const css = readFileSync(resolve(__dirname, 'ui-tabela.css'), 'utf-8');
    expect(css).toContain('@media print');
    expect(css).toContain(':host([modo="documento"])');
    expect(css).toContain('break-inside: avoid');
    expect(css).toContain('table-header-group');
  });

  it('modo="documento" desativa virtualização, controles de ordenação/resize e seleção', () => {
    const dados = Array.from({ length: 60 }, (_, i) => ({
      id: i + 1,
      nome: `Gleba ${i + 1}`
    }));

    tabela.modo = 'documento';
    tabela.colunas = [
      { id: 'id', rotulo: 'ID', ordenavel: true },
      { id: 'nome', rotulo: 'Denominação', ordenavel: true }
    ];
    tabela.dados = dados;

    const linhas = tabela.shadowRoot?.querySelectorAll('tbody tr[data-index]');
    const espacadores = tabela.shadowRoot?.querySelectorAll('tbody tr.ui-tabela__virtual-spacer');
    expect(linhas?.length).toBe(60);
    expect(espacadores?.length).toBe(0);

    expect(tabela.shadowRoot?.querySelector('.ui-tabela__resizer')).toBeNull();
    expect(tabela.shadowRoot?.querySelector('.ui-tabela__sort-icon')).toBeNull();
    expect(tabela.shadowRoot?.querySelector('.ui-tabela__ordenar')).toBeNull();

    let sortDisparado = false;
    tabela.addEventListener('ui-sort', () => { sortDisparado = true; });
    (tabela.shadowRoot?.querySelector('th') as HTMLElement)?.click();
    expect(sortDisparado).toBe(false);

    (linhas?.[0] as HTMLElement)?.click();
    expect(tabela.itemSelecionado).toBeNull();
  });

  it('beforeprint expande todas as linhas virtualizadas e afterprint restaura a janela', () => {
    const dados = Array.from({ length: 60 }, (_, i) => ({
      id: i + 1,
      nome: `Linha ${i + 1}`
    }));

    tabela.colunas = [
      { id: 'id', rotulo: 'ID' },
      { id: 'nome', rotulo: 'Nome' }
    ];
    tabela.dados = dados;

    const antes = tabela.shadowRoot?.querySelectorAll('tbody tr[data-index]').length ?? 0;
    expect(antes).toBeLessThan(60);

    window.dispatchEvent(new Event('beforeprint'));
    const durantePrint = tabela.shadowRoot?.querySelectorAll('tbody tr[data-index]').length ?? 0;
    expect(durantePrint).toBe(60);

    window.dispatchEvent(new Event('afterprint'));
    const depoisPrint = tabela.shadowRoot?.querySelectorAll('tbody tr[data-index]').length ?? 0;
    expect(depoisPrint).toBeLessThan(60);
  });

  it('disconnectedCallback limpa listeners de impressão sem vazamento', () => {
    const dados = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, nome: `L${i}` }));
    tabela.colunas = [{ id: 'id', rotulo: 'ID' }];
    tabela.dados = dados;
    const antes = tabela.shadowRoot?.querySelectorAll('tbody tr[data-index]').length ?? 0;

    tabela.remove();
    window.dispatchEvent(new Event('beforeprint'));
    const aposRemover = tabela.shadowRoot?.querySelectorAll('tbody tr[data-index]').length ?? 0;
    expect(aposRemover).toBe(antes);
  });

  it('aplica classes de quebra de linha por coluna e não força nowrap com larguraMaxima', () => {
    tabela.colunas = [
      { id: 'codigo', rotulo: 'Código', quebrarLinha: false },
      { id: 'descricao', rotulo: 'Descrição', larguraMaxima: 180, quebrarLinha: true }
    ];
    tabela.dados = [{ codigo: '001', descricao: 'Texto bem longo de matrícula rural' }];

    const ths = tabela.shadowRoot?.querySelectorAll('thead th');
    const tds = tabela.shadowRoot?.querySelectorAll('tbody tr td');

    expect(ths?.[0]?.classList.contains('ui-tabela__celula--sem-quebra')).toBe(true);
    expect(ths?.[1]?.classList.contains('ui-tabela__celula--quebrar')).toBe(true);
    expect(tds?.[0]?.classList.contains('ui-tabela__celula--sem-quebra')).toBe(true);
    expect(tds?.[1]?.classList.contains('ui-tabela__celula--quebrar')).toBe(true);
    expect((tds?.[1] as HTMLElement)?.style.whiteSpace).not.toBe('nowrap');
  });

  it('suporta <tfoot> (rodape) e ocultação de cabeçalho (sem-cabecalho)', () => {
    tabela.colunas = [
      { id: 'vertice', rotulo: 'Vértice' },
      { id: 'distancia', rotulo: 'Distância', alinhamento: 'direita' }
    ];
    tabela.dados = [{ vertice: 'V-01', distancia: '120,00 m' }];
    tabela.rodape = [{ vertice: 'Vértice Final', distancia: '120,00 m' }];

    const tfoot = tabela.shadowRoot?.querySelector('tfoot') as HTMLTableSectionElement;
    expect(tfoot.hidden).toBe(false);
    expect(tfoot.querySelectorAll('tr').length).toBe(1);
    expect(tfoot.querySelectorAll('td')[0]?.textContent).toBe('Vértice Final');
    expect(tfoot.querySelectorAll('td')[1]?.style.textAlign).toBe('right');

    tabela.rodape = [];
    expect(tfoot.hidden).toBe(true);
    expect(tfoot.querySelectorAll('tr').length).toBe(0);

    tabela.semCabecalho = true;
    const thead = tabela.shadowRoot?.querySelector('thead') as HTMLTableSectionElement;
    expect(thead.hidden).toBe(true);
    expect(thead.getAttribute('aria-hidden')).toBe('true');

    tabela.semCabecalho = false;
    expect(thead.hidden).toBe(false);
    expect(thead.getAttribute('aria-hidden')).toBeNull();
  });

  it('carrega entrada declarativa via <script type="application/json"> único ou separados', () => {
    const el1 = document.createElement('ui-tabela') as UITabela;
    el1.innerHTML = `
      <script type="application/json">
        {
          "colunas": [{"id": "campo", "rotulo": "Campo"}, {"id": "valor", "rotulo": "Valor"}],
          "dados": [{"campo": "Cartório", "valor": "1º Ofício"}],
          "rodape": [{"campo": "Total", "valor": "1"}]
        }
      </script>
    `;
    document.body.appendChild(el1);

    expect(el1.colunas.length).toBe(2);
    expect(el1.dados.length).toBe(1);
    expect(el1.rodape.length).toBe(1);
    expect(el1.shadowRoot?.querySelectorAll('tbody tr').length).toBe(1);
    expect(el1.shadowRoot?.querySelectorAll('tfoot tr').length).toBe(1);

    const el2 = document.createElement('ui-tabela') as UITabela;
    el2.innerHTML = `
      <script type="application/json" data-tabela="colunas">[{"id":"a","rotulo":"A"}]</script>
      <script type="application/json" data-tabela="dados">[{"a":"ok"}]</script>
      <script type="application/json" data-tabela="rodape">[{"a":"fim"}]</script>
    `;
    document.body.appendChild(el2);
    expect(el2.shadowRoot?.querySelector('tbody td')?.textContent).toBe('ok');
    expect(el2.shadowRoot?.querySelector('tfoot td')?.textContent).toBe('fim');
  });

  it('carrega entrada declarativa via atributos JSON e degrada graciosamente com JSON inválido', () => {
    const el = document.createElement('ui-tabela') as UITabela;
    el.setAttribute('colunas', '[{"id":"k","rotulo":"Chave"}]');
    el.setAttribute('dados', '[{"k":"v"}]');
    el.setAttribute('rodape', '{json invalido');
    document.body.appendChild(el);

    expect(el.colunas.length).toBe(1);
    expect(el.dados.length).toBe(1);
    expect(el.rodape.length).toBe(0);

    expect(parseJsonSeguro(null)).toBeNull();
    expect(parseJsonSeguro('')).toBeNull();
    expect(parseJsonSeguro('{malformado')).toBeNull();
  });
});
