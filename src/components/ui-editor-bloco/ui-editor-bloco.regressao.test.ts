import { describe, it, expect, afterEach } from 'vitest';
import './ui-editor-bloco';
import type { UIEditorBloco } from './ui-editor-bloco';

const tick = async (): Promise<void> => { await Promise.resolve(); await Promise.resolve(); };
function criar(): UIEditorBloco {
  const el = document.createElement('ui-editor-bloco') as UIEditorBloco;
  document.body.appendChild(el);
  return el;
}
const sr = (el: UIEditorBloco): ShadowRoot => el.shadowRoot as ShadowRoot;
afterEach(() => { document.body.innerHTML = ''; });

describe('<ui-editor-bloco>: entradas hostis e regressões', () => {
  it('texto com HTML na definição nunca vira marcação', async () => {
    const el = criar();
    const ataque = '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>';
    el.definicao = {
      nome: ataque, descricao: ataque,
      parametros: [{ id: 'p', tipo: 'texto', padrao: ataque, rotulo: ataque }],
      elementos: [{ id: 'a', geometria: { tipo: 'Text', coordenada: [0, 0], texto: ataque }, nome: ataque, estilo: { corTraco: 'red;}</style><img src=x onerror=alert(1)>' } }],
      acoes: []
    };
    await tick();
    el.selecionar('elementos', 0);
    await tick();
    expect(sr(el).querySelector('img')).toBeNull();
    expect(sr(el).querySelector('.editor script')).toBeNull();
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
    // o texto aparece como texto
    expect(sr(el).textContent).toContain('<img src=x');
  });

  it('definição com tipos trocados, nulos e arrays vazios não derruba a tela', async () => {
    const el = criar();
    for (const ruim of [
      { parametros: null, elementos: 'x', acoes: 5 },
      { nome: 5, versao: 'a', guia: {}, pontoBase: 'z', parametros: [null, 1, 'a', []], elementos: [null, { id: 5 }], acoes: [null, { tipo: {} }] },
      { parametros: [{ id: 'a' }, { tipo: 'linear' }], elementos: [{ geometria: null }], acoes: [{ tipo: 'esticar', janela: 'x' }] }
    ]) {
      el.definicao = ruim;
      for (const s of ['parametros', 'elementos', 'acoes'] as const) {
        const n = (el.definicao[s] as unknown[]).length;
        for (let i = 0; i < n; i++) el.selecionar(s, i);
      }
      el.selecionar('geral');
      await tick();
      expect(el.validar().ok).toBe(false);
      expect(sr(el).querySelector('.editor')).not.toBeNull();
    }
  });

  it('aceita JSON com __proto__ sem poluir Object', async () => {
    const el = criar();
    el.aplicarJson('{"nome":"x","__proto__":{"poluido":true},"parametros":[{"id":"a","tipo":"linear","padrao":1,"__proto__":{"p":1}}]}');
    await tick();
    expect(({} as Record<string, unknown>).poluido).toBeUndefined();
    expect(({} as Record<string, unknown>).p).toBeUndefined();
  });

  it('cliques rápidos e repetidos em adicionar/remover/desfazer mantêm o estado consistente', async () => {
    const el = criar();
    await tick();
    for (let i = 0; i < 20; i++) {
      el.adicionar('parametros', 'linear');
      el.adicionar('elementos', 'Point');
    }
    for (let i = 0; i < 40; i++) el.desfazer();
    expect(el.definicao.parametros).toEqual([]);
    expect(el.definicao.elementos).toEqual([]);
    for (let i = 0; i < 40; i++) el.refazer();
    expect((el.definicao.parametros as unknown[]).length).toBe(20);
    expect(new Set((el.definicao.parametros as Array<{ id: string }>).map((p) => p.id)).size).toBe(20);
    await tick();
    expect(sr(el).querySelectorAll('[data-itens="parametros"] [role="option"]')).toHaveLength(20);
  });

  it('atributo enorme e valores setados como não-objeto são recusados', async () => {
    const el = criar();
    el.definicao = 42;
    el.definicao = undefined;
    el.definicao = [];
    el.definicao = '"só texto"';
    el.setAttribute('definicao', 'x'.repeat(1_100_000));
    await tick();
    expect(el.definicao.nome).toBe('novo-bloco');
  });

  it('prévia: coordenadas absurdas e NaN não quebram o SVG', async () => {
    const el = criar();
    el.definicao = {
      nome: 'g',
      elementos: [
        { id: 'a', geometria: { tipo: 'Point', coordenada: [1e15, -1e15] } },
        { id: 'b', geometria: { tipo: 'Circle', centro: [0, 0], raioMetros: 1e9 } }
      ]
    };
    await tick();
    const vb = sr(el).querySelector('svg')?.getAttribute('viewBox') ?? '';
    expect(vb).not.toMatch(/NaN|Infinity/);
  });

  it('duas instâncias não compartilham estado', async () => {
    const a = criar();
    const b = criar();
    a.adicionar('elementos', 'Point');
    expect(a.definicao.elementos).toHaveLength(1);
    expect(b.definicao.elementos).toHaveLength(0);
  });

  it('itens inválidos (null/número) no array não desalinham a edição: o índice da tela é o do item válido', async () => {
    const el = criar();
    el.definicao = { parametros: [null, { id: 'a', tipo: 'linear', padrao: 1 }, 5, { id: 'b', tipo: 'linear', padrao: 2 }] };
    await tick();
    expect(el.definirCampo('parametros', 0, 'padrao', 9)).toBe(true);
    expect(el.duplicar('parametros', 1)).toBe(2);
    expect(el.mover('parametros', 0, 1)).toBe(true);
    expect(el.remover('parametros', 2)).toBe(true);
    const ids = (el.definicao.parametros as unknown[]).filter((p) => p && typeof p === 'object').map((p) => (p as { id: string }).id);
    expect(ids).toEqual(['b', 'a']);
    expect(((el.definicao.parametros as Array<{ id: string; padrao: number } | null>).find((p) => p?.id === 'a'))?.padrao).toBe(9);
    expect(el.remover('parametros', 5)).toBe(false);
    expect(el.desfazer()).toBe(true);
  });
});

describe('<ui-editor-bloco>: revisão (somente-leitura, histórico, valores de teste)', () => {
  it('voltar de somente-leitura reabilita Aplicar JSON e os botões de edição', async () => {
    const el = criar();
    el.setAttribute('somente-leitura', '');
    await tick();
    const aplicar = sr(el).querySelector<HTMLButtonElement>('[data-acao="aplicar-json"]');
    expect(aplicar?.disabled).toBe(true);
    el.removeAttribute('somente-leitura');
    await tick();
    expect(aplicar?.disabled).toBe(false);
  });

  it('digitar e sair do campo (input + change) é um único passo de desfazer', async () => {
    const el = criar();
    await tick();
    const campo = sr(el).querySelector<HTMLInputElement>('input[data-chave="nome"]') as HTMLInputElement;
    campo.value = 'casa';
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    campo.dispatchEvent(new Event('change', { bubbles: true }));
    expect(el.definicao.nome).toBe('casa');
    expect(el.desfazer()).toBe(true);
    expect(el.definicao.nome).toBe('novo-bloco');
  });

  it('definirCampo com o mesmo valor não gera passo nem evento', async () => {
    const el = criar();
    let n = 0;
    el.addEventListener('ui-bloco-alterado', () => n++);
    expect(el.definirCampo('geral', 0, 'nome', 'novo-bloco')).toBe(false);
    expect(n).toBe(0);
    expect(el.desfazer()).toBe(false);
  });

  it('valor de teste numérico apagado volta ao padrão em vez de virar 0', async () => {
    const el = criar();
    el.definicao = { nome: 'x', parametros: [{ id: 'l', tipo: 'linear', padrao: 5 }] };
    await tick();
    const campo = sr(el).querySelector<HTMLInputElement>('input[data-parametro="l"]') as HTMLInputElement;
    campo.value = '7';
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    expect((el as unknown as { valoresTeste: Record<string, unknown> }).valoresTeste.l).toBe(7);
    campo.value = '';
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    expect('l' in (el as unknown as { valoresTeste: Record<string, unknown> }).valoresTeste).toBe(false);
  });
});
