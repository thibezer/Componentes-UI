/**
 * solicitarTexto: substituto acessível de window.prompt (Camadas B/C do AGENTS.md).
 */
import { describe, it, expect, afterEach } from 'vitest';
import './ui-modal';
import { solicitarTexto } from './modal-solicitar-texto';
import { elementoAtivoProfundo } from './modal-foco';

const modal = () => document.querySelector('ui-modal') as any;
const botao = (papel: string) => document.querySelector<HTMLElement>(`ui-modal [data-confirmar="${papel}"]`)!;
const campo = () => document.querySelector<any>('ui-modal ui-campo-texto')!;
const inner = () => campo().shadowRoot.querySelector('input') as HTMLInputElement;
const erro = () => document.querySelector<HTMLElement>('ui-modal [role="alert"]')!;
const digitar = (texto: string) => {
  inner().value = texto;
  inner().dispatchEvent(new Event('input', { bubbles: true, composed: true }));
};
const enter = () => inner().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
const base = { titulo: 'Renomear prancha', rotuloConfirmar: 'Renomear prancha' };
const esperar = (ms = 5) => new Promise((r) => setTimeout(r, ms));

afterEach(() => {
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});

describe('solicitarTexto', () => {
  it('confirma por clique e resolve o texto com trim', async () => {
    const p = solicitarTexto(base);
    digitar('  Planta baixa  ');
    botao('confirmar').click();
    expect(await p).toBe('Planta baixa');
  });

  it('Enter confirma', async () => {
    const p = solicitarTexto(base);
    digitar('Corte');
    enter();
    expect(await p).toBe('Corte');
  });

  it('cancelar, Esc e ✕ resolvem null', async () => {
    let p = solicitarTexto(base);
    botao('cancelar').click();
    expect(await p).toBeNull();
    await esperar(10);

    p = solicitarTexto(base);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(await p).toBeNull();
    await esperar(10);

    p = solicitarTexto(base);
    modal().dispatchEvent(new CustomEvent('ui-fechar'));
    expect(await p).toBeNull();
  });

  it('fundo (fechar do modal) resolve null', async () => {
    const p = solicitarTexto(base);
    modal().fechar();
    expect(await p).toBeNull();
  });

  it('valorInicial vem preenchido e selecionado, com foco no campo', async () => {
    const p = solicitarTexto({ ...base, valorInicial: 'Prancha 1', placeholder: 'Nome' });
    expect(inner().value).toBe('Prancha 1');
    expect(inner().selectionStart).toBe(0);
    expect(inner().selectionEnd).toBe('Prancha 1'.length);
    expect(inner().placeholder).toBe('Nome');
    expect(elementoAtivoProfundo()).toBe(inner());
    botao('cancelar').click();
    await p;
  });

  it('rótulo do campo padrão é o título; mensagem aparece como apoio', async () => {
    const p = solicitarTexto({ ...base, mensagem: 'Use um nome curto.' });
    expect(campo().getAttribute('label')).toBe('Renomear prancha');
    expect(modal().textContent).toContain('Use um nome curto.');
    botao('cancelar').click();
    await p;
  });

  it('confirmar fica desabilitado para vazio e para inválido, com erro anunciado', async () => {
    const p = solicitarTexto({ ...base, validar: (t) => (t.length > 5 ? 'Muito longo.' : null) });
    expect(botao('confirmar').hasAttribute('disabled')).toBe(true);
    digitar('abc');
    expect(botao('confirmar').hasAttribute('disabled')).toBe(false);
    digitar('abcdefgh');
    expect(botao('confirmar').hasAttribute('disabled')).toBe(true);
    expect(erro().hidden).toBe(false);
    expect(erro().textContent).toBe('Muito longo.');
    expect(campo().hasAttribute('erro')).toBe(true);
    expect(campo().getAttribute('aria-describedby')).toBe(erro().id);
    expect(inner().getAttribute('aria-invalid')).toBe('true');
    enter();
    botao('confirmar').click();
    await esperar();
    expect(document.querySelector('ui-modal')).not.toBeNull();
    digitar('ok');
    expect(erro().hidden).toBe(true);
    expect(inner().hasAttribute('aria-invalid')).toBe(false);
    enter();
    expect(await p).toBe('ok');
  });

  it('só espaços conta como vazio', async () => {
    const p = solicitarTexto(base);
    digitar('   ');
    expect(botao('confirmar').hasAttribute('disabled')).toBe(true);
    enter();
    botao('cancelar').click();
    expect(await p).toBeNull();
  });

  it('permitirVazio aceita texto vazio', async () => {
    const p = solicitarTexto({ ...base, permitirVazio: true, valorInicial: 'x' });
    digitar('');
    expect(botao('confirmar').hasAttribute('disabled')).toBe(false);
    botao('confirmar').click();
    expect(await p).toBe('');
  });

  it('maxLength limita o campo', async () => {
    const p = solicitarTexto({ ...base, maxLength: 4 });
    expect(campo().getAttribute('maxlength')).toBe('4');
    expect(inner().maxLength).toBe(4);
    botao('cancelar').click();
    await p;
  });

  it('validar que lança vira erro, sem rejeitar', async () => {
    const p = solicitarTexto({ ...base, validar: () => { throw new Error('x'); } });
    digitar('a');
    expect(botao('confirmar').hasAttribute('disabled')).toBe(true);
    botao('cancelar').click();
    expect(await p).toBeNull();
  });

  it('textos entram como texto (sem HTML)', async () => {
    const p = solicitarTexto({ ...base, mensagem: '<img src=x onerror=alert(1)>', titulo: '<b>x</b>' });
    expect(modal().querySelector('img')).toBeNull();
    botao('cancelar').click();
    await p;
  });

  it('remove o modal do DOM e devolve o foco ao gatilho', async () => {
    const gatilho = document.createElement('button');
    document.body.appendChild(gatilho);
    gatilho.focus();
    const p = solicitarTexto(base);
    digitar('a');
    enter();
    await p;
    await esperar(30);
    expect(document.querySelector('ui-modal')).toBeNull();
    expect(document.activeElement).toBe(gatilho);
  });

  it('dois modais empilhados: Esc fecha só o do topo', async () => {
    const p1 = solicitarTexto({ ...base, titulo: 'Um' });
    const p2 = solicitarTexto({ ...base, titulo: 'Dois' });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(await p2).toBeNull();
    await esperar(10);
    expect(document.querySelectorAll('ui-modal').length).toBe(1);
    expect(document.querySelector('ui-modal')!.getAttribute('titulo')).toBe('Um');
    const c = document.querySelector<any>('ui-modal ui-campo-texto');
    c.shadowRoot.querySelector('input').value = 'z';
    c.shadowRoot.querySelector('input').dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    botao('confirmar').click();
    expect(await p1).toBe('z');
  });

  it('cliques repetidos não resolvem duas vezes', async () => {
    const p = solicitarTexto(base);
    digitar('a');
    botao('confirmar').click();
    expect(() => botao('confirmar').click()).not.toThrow();
    expect(await p).toBe('a');
  });
});
