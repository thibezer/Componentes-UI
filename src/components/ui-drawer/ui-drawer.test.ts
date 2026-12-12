import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './ui-drawer';
import { UIDrawer } from './ui-drawer';
import { UIBus } from '../../core/ui-bus';
import { initZeroJSTriggers } from '../../core/zero-js-triggers';

describe('Web Component: <ui-drawer>', () => {
  let drawer: UIDrawer;

  beforeEach(() => {
    document.body.innerHTML = '';
    document.body.style.overflow = '';
    drawer = document.createElement('ui-drawer') as UIDrawer;
    document.body.appendChild(drawer);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    document.body.style.overflow = '';
  });

  it('deve registrar o elemento <ui-drawer> e os aliases W3C', () => {
    expect(customElements.get('ui-drawer')).toBeDefined();
    expect(customElements.get('ui-sheet')).toBeDefined();
    expect(customElements.get('ui-painel-lateral')).toBeDefined();
    expect(customElements.get('ui-gaveta')).toBeDefined();
  });

  it('deve abrir, fechar e alternar via métodos imperativos emitindo eventos com bubbles e composed', () => {
    const eventosAbrir: CustomEvent[] = [];
    const eventosFechar: CustomEvent[] = [];
    drawer.addEventListener('ui-abrir', (e) => eventosAbrir.push(e as CustomEvent));
    drawer.addEventListener('ui-fechar', (e) => eventosFechar.push(e as CustomEvent));

    expect(drawer.aberto).toBe(false);

    drawer.abrir();
    expect(drawer.aberto).toBe(true);
    expect(eventosAbrir).toHaveLength(1);
    expect(eventosAbrir[0].bubbles).toBe(true);
    expect(eventosAbrir[0].composed).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');

    drawer.fechar();
    expect(drawer.aberto).toBe(false);
    expect(eventosFechar).toHaveLength(1);
    expect(eventosFechar[0].bubbles).toBe(true);
    expect(eventosFechar[0].composed).toBe(true);
    expect(document.body.style.overflow).toBe('');

    drawer.alternar();
    expect(drawer.aberto).toBe(true);
    drawer.alternar();
    expect(drawer.aberto).toBe(false);
  });

  it('deve emitir eventos e sincronizar estado ao abrir/fechar por atributo ou propriedade', () => {
    const spyAbrir = vi.fn();
    const spyFechar = vi.fn();
    drawer.addEventListener('ui-abrir', spyAbrir);
    drawer.addEventListener('ui-fechar', spyFechar);

    drawer.setAttribute('open', '');
    expect(drawer.aberto).toBe(true);
    expect(spyAbrir).toHaveBeenCalledTimes(1);

    drawer.aberto = false;
    expect(drawer.hasAttribute('open')).toBe(false);
    expect(drawer.hasAttribute('aberto')).toBe(false);
    expect(spyFechar).toHaveBeenCalledTimes(1);
  });

  it('deve fechar ao clicar no backdrop ou no botão fechar, respeitando estatico', () => {
    drawer.abrir();
    const backdrop = drawer.shadowRoot?.querySelector('.ui-drawer__backdrop') as HTMLElement;
    backdrop.click();
    expect(drawer.aberto).toBe(false);

    drawer.abrir();
    const closeBtn = drawer.shadowRoot?.querySelector('.ui-drawer__close') as HTMLButtonElement;
    closeBtn.click();
    expect(drawer.aberto).toBe(false);

    drawer.setAttribute('estatico', '');
    drawer.abrir();
    backdrop.click();
    expect(drawer.aberto).toBe(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(drawer.aberto).toBe(true);
  });

  it('deve fechar apenas o drawer do topo com Escape, incluindo aliases', () => {
    const gaveta = document.createElement('ui-gaveta') as UIDrawer;
    document.body.appendChild(gaveta);

    drawer.abrir();
    gaveta.abrir();
    expect(document.body.style.overflow).toBe('hidden');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(gaveta.aberto).toBe(false);
    expect(drawer.aberto).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(drawer.aberto).toBe(false);
    expect(document.body.style.overflow).toBe('');
  });

  it('não deve fechar com Escape se houver um ui-modal aberto por cima', () => {
    drawer.abrir();
    const modal = document.createElement('ui-modal');
    modal.setAttribute('aberto', '');
    document.body.appendChild(modal);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(drawer.aberto).toBe(true);
  });

  it('deve configurar atributos ARIA, título, descrição e largura com segurança', () => {
    const painel = drawer.shadowRoot?.querySelector('.ui-drawer__painel') as HTMLElement;
    expect(painel.getAttribute('aria-label')).toBe('Painel lateral');
    expect(painel.getAttribute('aria-hidden')).toBe('true');

    drawer.setAttribute('titulo', 'Detalhes da Camada');
    drawer.setAttribute('descricao', 'Edite os parâmetros abaixo');
    drawer.setAttribute('largura', '520');
    drawer.abrir();

    const tituloEl = drawer.shadowRoot?.querySelector('.ui-drawer__titulo') as HTMLElement;
    const descEl = drawer.shadowRoot?.querySelector('.ui-drawer__descricao') as HTMLElement;

    expect(tituloEl.textContent).toBe('Detalhes da Camada');
    expect(descEl.textContent).toBe('Edite os parâmetros abaixo');
    expect(painel.getAttribute('aria-labelledby')).toBe(tituloEl.id);
    expect(painel.getAttribute('aria-describedby')).toBe(descEl.id);
    expect(painel.getAttribute('aria-hidden')).toBe('false');
    expect(drawer.style.getPropertyValue('--ui-drawer-largura')).toBe('520px');

    drawer.setAttribute('largura', '60vw');
    expect(drawer.style.getPropertyValue('--ui-drawer-largura')).toBe('60vw');

    drawer.setAttribute('largura', '   ');
    expect(drawer.style.getPropertyValue('--ui-drawer-largura')).toBe('');

    drawer.setAttribute('aria-label', 'Rótulo customizado');
    expect(painel.getAttribute('aria-label')).toBe('Rótulo customizado');
    expect(painel.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('deve mapear corretamente as posições em português e inglês', () => {
    expect(drawer.posicao).toBe('direita');
    drawer.setAttribute('posicao', 'esquerda');
    expect(drawer.posicao).toBe('esquerda');
    drawer.setAttribute('position', 'bottom');
    drawer.removeAttribute('posicao');
    expect(drawer.posicao).toBe('baixo');
    drawer.setAttribute('position', 'top');
    expect(drawer.posicao).toBe('cima');
  });

  it('deve ocultar o rodapé quando vazio e exibir quando houver slot rodape ou footer', () => {
    const footer = drawer.shadowRoot?.querySelector('.ui-drawer__footer') as HTMLElement;
    expect(footer.style.display).toBe('none');

    const btn = document.createElement('button');
    btn.setAttribute('slot', 'rodape');
    btn.textContent = 'Salvar';
    drawer.appendChild(btn);

    // Simula disparo de slotchange no ambiente de teste
    const slot = drawer.shadowRoot?.querySelector('slot[name="rodape"]') as HTMLSlotElement;
    slot.dispatchEvent(new Event('slotchange'));
    expect(footer.style.display).toBe('flex');
  });

  it('deve gerenciar focus trap (Tab/Shift+Tab) e devolver o foco ao gatilho ao fechar', async () => {
    const gatilho = document.createElement('button');
    gatilho.textContent = 'Abrir';
    document.body.appendChild(gatilho);
    gatilho.focus();

    const input = document.createElement('input');
    input.type = 'text';
    drawer.appendChild(input);

    drawer.abrir();
    await new Promise((r) => setTimeout(r, 10));
    expect(document.activeElement).toBe(input);

    const closeBtn = drawer.shadowRoot?.querySelector('.ui-drawer__close') as HTMLButtonElement;
    const evTab = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    window.dispatchEvent(evTab);
    expect(evTab.defaultPrevented).toBe(true);
    expect(drawer.shadowRoot?.activeElement || document.activeElement).toBe(closeBtn);

    drawer.fechar();
    expect(document.activeElement).toBe(gatilho);
  });

  it('não deve falhar ao fechar se o elemento gatilho tiver sido removido do DOM', async () => {
    const gatilho = document.createElement('button');
    document.body.appendChild(gatilho);
    gatilho.focus();

    drawer.abrir();
    gatilho.remove();

    expect(() => drawer.fechar()).not.toThrow();
  });

  it('deve limpar listeners e scroll lock ao desconectar e funcionar normalmente ao reconectar', () => {
    const spyAbrir = vi.fn();
    const spyFechar = vi.fn();
    drawer.addEventListener('ui-abrir', spyAbrir);
    drawer.addEventListener('ui-fechar', spyFechar);

    drawer.abrir();
    expect(document.body.style.overflow).toBe('hidden');
    expect(spyAbrir).toHaveBeenCalledTimes(1);

    drawer.remove();
    expect(document.body.style.overflow).toBe('');

    // Fecha antes de reconectar e testa que reconexão não duplica listeners
    drawer.fechar();
    expect(spyFechar).toHaveBeenCalledTimes(0);

    document.body.appendChild(drawer);
    drawer.abrir();
    expect(spyAbrir).toHaveBeenCalledTimes(2);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(spyFechar).toHaveBeenCalledTimes(1);
  });

  it('deve integrar com UIBus e triggers Zero-JS (target-drawer / dismiss-drawer)', () => {
    initZeroJSTriggers();
    const painelLateral = document.createElement('ui-painel-lateral') as UIDrawer;
    painelLateral.id = 'painel-teste';
    document.body.appendChild(painelLateral);

    const btnAbrir = document.createElement('button');
    btnAbrir.setAttribute('target-drawer', 'painel-teste');
    document.body.appendChild(btnAbrir);
    btnAbrir.click();

    expect(painelLateral.aberto).toBe(true);

    expect(UIBus.fecharDrawer()).toBe(true);
    expect(painelLateral.aberto).toBe(false);
  });
});
