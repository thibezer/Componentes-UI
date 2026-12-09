import { describe, it, expect, afterEach, vi } from 'vitest';
import './ui-editor-bloco';
import type { UIEditorBloco } from './ui-editor-bloco';

const tick = async (): Promise<void> => { await Promise.resolve(); await Promise.resolve(); };
function criar(attrs: Record<string, string> = {}): UIEditorBloco {
  const el = document.createElement('ui-editor-bloco') as UIEditorBloco;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  document.body.appendChild(el);
  return el;
}
const sr = (el: UIEditorBloco): ShadowRoot => el.shadowRoot as ShadowRoot;
const q = <T extends Element>(el: UIEditorBloco, s: string): T => sr(el).querySelector(s) as T;
const clicar = (b: Element): void => { b.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true })); };
function digitar(c: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, valor: string, evento: 'input' | 'change' = 'input'): void {
  c.value = valor;
  c.dispatchEvent(new Event(evento, { bubbles: true, composed: true }));
}
const campo = (el: UIEditorBloco, chave: string) => q<HTMLInputElement>(el, `[data-chave="${chave}"]`);
const eventos = (el: UIEditorBloco, nome: string) => { const l: any[] = []; el.addEventListener(nome, (e) => l.push((e as CustomEvent).detail)); return l; };

afterEach(() => { document.body.innerHTML = ''; });

describe('<ui-editor-bloco>', () => {
  it('registra o elemento e monta a estrutura inicial', async () => {
    const el = criar();
    await tick();
    expect(customElements.get('ui-editor-bloco')).toBeDefined();
    expect(q(el, '.barra')).not.toBeNull();
    expect(q(el, '.lateral')).not.toBeNull();
    expect(q(el, '.estado').textContent).toBe('Definição válida');
    expect(campo(el, 'nome').value).toBe('novo-bloco');
    expect(q(el, 'svg')).not.toBeNull();
  });

  it('adicionar um parâmetro pelo botão aparece na lista e emite ui-bloco-alterado', async () => {
    const el = criar();
    const alt = eventos(el, 'ui-bloco-alterado');
    await tick();
    q<HTMLSelectElement>(el, '[data-tipo="parametros"]').value = 'rotacao';
    clicar(q(el, '[data-acao="adicionar"][data-secao="parametros"]'));
    await tick();
    const itens = sr(el).querySelectorAll('[data-itens="parametros"] [role="option"]');
    expect(itens).toHaveLength(1);
    expect(itens[0].textContent).toContain('rotacao');
    expect(alt).toHaveLength(1);
    expect(alt[0].valida).toBe(true);
    expect(alt[0].definicao.parametros[0].tipo).toBe('rotacao');
    expect(campo(el, 'id').value).toBe('rotacao1'); // o formulário do item novo
  });

  it('digitar num campo grava a cada tecla sem refazer o formulário e valida', async () => {
    const el = criar();
    await tick();
    el.adicionar('parametros', 'linear');
    await tick();
    const padrao = campo(el, 'padrao');
    const antes = padrao;
    digitar(padrao, '5');
    digitar(padrao, '55');
    await tick();
    expect(campo(el, 'padrao')).toBe(antes); // mesmo nó: o foco não se perde
    expect((el.definicao.parametros as any[])[0].padrao).toBe(55);
    // número inválido não grava e marca o campo
    digitar(padrao, 'abc');
    expect(padrao.getAttribute('aria-invalid')).toBe('true');
    expect((el.definicao.parametros as any[])[0].padrao).toBe(55);
    // desfazer: as duas digitações do mesmo campo são um passo só
    el.desfazer();
    expect((el.definicao.parametros as any[])[0].padrao).toBe(1);
  });

  it('definição inválida mostra os erros e bloqueia o Salvar; válida emite ui-bloco-salvar', async () => {
    const el = criar();
    const salvar = eventos(el, 'ui-bloco-salvar');
    await tick();
    el.definirCampo('geral', 0, 'nome', '');
    await tick();
    expect(q<HTMLElement>(el, ".estado").dataset.valida).toBe('nao');
    expect(sr(el).querySelectorAll('.erros li').length).toBeGreaterThan(0);
    expect(q<HTMLButtonElement>(el, '[data-acao="salvar"]').disabled).toBe(true);
    expect(el.salvar()).toBe(false);
    expect(salvar).toHaveLength(0);
    el.definirCampo('geral', 0, 'nome', 'meu-bloco');
    await tick();
    expect(q<HTMLButtonElement>(el, '[data-acao="salvar"]').disabled).toBe(false);
    clicar(q(el, '[data-acao="salvar"]'));
    expect(salvar).toHaveLength(1);
    expect(salvar[0].definicao.nome).toBe('meu-bloco');
    expect(el.definicaoValida?.nome).toBe('meu-bloco');
  });

  it('a prévia desenha o bloco e acompanha os valores de teste', async () => {
    const el = criar();
    el.definicao = {
      nome: 'p', parametros: [{ id: 'dx', tipo: 'linear', padrao: 1 }],
      elementos: [{ id: 'a', geometria: { tipo: 'Point', coordenada: [0, 0] } }],
      acoes: [{ tipo: 'mover', elementos: ['a'], parametro: 'dx', direcao: [1, 0] }]
    };
    await tick();
    expect(sr(el).querySelectorAll('svg .forma')).toHaveLength(1);
    const teste = q<HTMLInputElement>(el, '[data-parametro="dx"]');
    const vb1 = q<SVGElement>(el, 'svg').getAttribute('viewBox');
    digitar(teste, '50');
    await tick();
    expect(q<SVGElement>(el, 'svg').getAttribute('viewBox')).not.toBe(vb1);
  });

  it('JSON: aplicar atualiza a definição; JSON inválido avisa e não muda nada', async () => {
    const el = criar();
    const inv = eventos(el, 'ui-bloco-json-invalido');
    await tick();
    expect(el.aplicarJson('{"nome":"vindo-do-json","parametros":[],"elementos":[],"acoes":[]}')).toBe(true);
    expect(el.definicao.nome).toBe('vindo-do-json');
    expect(el.aplicarJson('{nome')).toBe(false);
    expect(el.aplicarJson('[1,2]')).toBe(false);
    expect(el.aplicarJson('null')).toBe(false);
    expect(inv).toHaveLength(3);
    expect(el.definicao.nome).toBe('vindo-do-json');
    expect(q(el, '.json-erro').textContent).not.toBe('');
    // pelo botão
    clicar(q(el, '[data-acao="alternar-json"]'));
    expect(q<HTMLElement>(el, '.json').hidden).toBe(false);
    q<HTMLTextAreaElement>(el, '.json textarea').value = '{"nome":"pelo-botao"}';
    clicar(q(el, '[data-acao="aplicar-json"]'));
    expect(el.definicao.nome).toBe('pelo-botao');
  });

  it('atributo definicao carrega o JSON; atributo inválido não derruba', async () => {
    const el = criar({ definicao: '{"nome":"do-atributo"}' });
    await tick();
    expect(el.definicao.nome).toBe('do-atributo');
    const inv = eventos(el, 'ui-bloco-json-invalido');
    el.setAttribute('definicao', '{quebrado');
    expect(inv).toHaveLength(1);
    expect(el.definicao.nome).toBe('do-atributo');
  });

  it('somente-leitura não deixa editar', async () => {
    const el = criar({ 'somente-leitura': '' });
    await tick();
    const alt = eventos(el, 'ui-bloco-alterado');
    expect(el.adicionar('parametros', 'linear')).toBe(-1);
    expect(el.definirCampo('geral', 0, 'nome', 'x')).toBe(false);
    expect(el.desfazer()).toBe(false);
    expect(alt).toHaveLength(0);
    expect(campo(el, 'nome').disabled).toBe(true);
    expect(q<HTMLButtonElement>(el, '[data-acao="salvar"]').disabled).toBe(true);
  });

  it('desfazer/refazer por botões e por Ctrl+Z fora de campo de texto', async () => {
    const el = criar();
    await tick();
    el.adicionar('elementos', 'Point');
    await tick();
    expect(sr(el).querySelectorAll('[data-itens="elementos"] [role="option"]')).toHaveLength(1);
    q<HTMLElement>(el, '[data-itens="elementos"] [role="option"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, composed: true }));
    await tick();
    expect(sr(el).querySelectorAll('[data-itens="elementos"] [role="option"]')).toHaveLength(0);
    clicar(q(el, '[data-acao="refazer"]'));
    await tick();
    expect(sr(el).querySelectorAll('[data-itens="elementos"] [role="option"]')).toHaveLength(1);
    // em campo de texto o Ctrl+Z é do campo
    const nome = campo(el, 'nome');
    const ev = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, composed: true, cancelable: true });
    nome.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
  });

  it('Delete na lista remove o item selecionado; setas movem a seleção', async () => {
    const el = criar();
    el.adicionar('elementos', 'Point');
    el.adicionar('elementos', 'Circle');
    await tick();
    const opt = () => q<HTMLElement>(el, '[role="option"][aria-selected="true"]');
    opt().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, composed: true }));
    await tick();
    expect(el.selecao).toEqual({ secao: 'elementos', indice: 0 });
    opt().dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, composed: true }));
    await tick();
    expect(el.definicao.elementos).toHaveLength(1);
  });

  it('renomear pelo campo id acerta as referências', async () => {
    const el = criar();
    el.adicionar('parametros', 'linear');
    el.adicionar('elementos', 'Point');
    el.adicionar('acoes', 'mover');
    await tick();
    el.selecionar('elementos', 0);
    await tick();
    digitar(campo(el, 'id'), 'poste', 'change');
    await tick();
    expect((el.definicao.acoes as any[])[0].elementos).toEqual(['poste']);
    digitar(campo(el, 'id'), 'poste', 'change'); // repetir o próprio id: sem erro de uso
    el.adicionar('elementos', 'Point');
    await tick();
    digitar(campo(el, 'id'), 'poste', 'change');
    expect(campo(el, 'id').getAttribute('aria-invalid')).toBe('true');
  });

  it('ciclo de vida: reconectar não duplica eventos; desconectar solta os ouvintes', async () => {
    const el = criar();
    await tick();
    const alt = eventos(el, 'ui-bloco-alterado');
    const pai = el.parentElement as HTMLElement;
    pai.removeChild(el);
    pai.appendChild(el);
    pai.removeChild(el);
    pai.appendChild(el);
    await tick();
    clicar(q(el, '[data-acao="adicionar"][data-secao="elementos"]'));
    expect(alt).toHaveLength(1);
    pai.removeChild(el);
    clicar(q(el, '[data-acao="adicionar"][data-secao="elementos"]'));
    expect(alt).toHaveLength(1); // desconectado: o clique não faz nada
  });

  it('muitas operações seguidas atualizam a tela uma vez por quadro', async () => {
    const el = criar();
    await tick();
    const espiao = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (let i = 0; i < 30; i++) el.adicionar('elementos', 'Point');
    await tick();
    expect(sr(el).querySelectorAll('[data-itens="elementos"] [role="option"]')).toHaveLength(30);
    expect(espiao).not.toHaveBeenCalled();
    espiao.mockRestore();
  });
});
