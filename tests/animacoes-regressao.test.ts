import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import '../src/components/ui-texto-editavel/ui-texto-editavel';
import '../src/components/ui-drawer/ui-drawer';

const css = (rel: string) => readFileSync(join(__dirname, '..', 'src', 'components', rel), 'utf-8');
const esperar = (ms = 5) => new Promise((r) => setTimeout(r, ms));

describe('animações: movimento reduzido', () => {
  it.each([
    'ui-camadas/ui-camadas.css', 'ui-modal/ui-modal.css', 'ui-drawer/ui-drawer.css', 'ui-alerta/ui-alerta.css',
    'ui-botao/ui-botao.css', 'ui-lista-flutuante/ui-lista-flutuante.css', 'ui-segmented/ui-segmented.css',
    'ui-tooltip/ui-tooltip.css', 'ui-switch/ui-switch.css', 'ui-checkbox/ui-checkbox.css', 'ui-radio/ui-radio.css',
    'ui-seletor-mapa-base/ui-seletor-mapa-base.css'
  ])('%s respeita prefers-reduced-motion', (arq) => {
    expect(css(arq)).toContain('prefers-reduced-motion: reduce');
  });

  it('pulseDanger não é infinito', () => {
    expect(css('ui-camadas/ui-camadas.css')).not.toMatch(/animation: pulseDanger[^;]*infinite/);
  });

  it('toast não tem @starting-style disputando com a animação de entrada', () => {
    expect(css('ui-alerta/ui-alerta.css')).not.toContain('@starting-style');
  });
});

describe('animações: foco agendado', () => {
  it('ui-texto-editavel: editar e desconectar não foca depois', async () => {
    const el = document.createElement('ui-texto-editavel') as any;
    document.body.appendChild(el);
    const foco = vi.spyOn(el.inputElement, 'focus');
    el.editar();
    el.remove();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    expect(foco).not.toHaveBeenCalled();
  });

  it('ui-drawer: abrir() agenda um único foco inicial', async () => {
    const el = document.createElement('ui-drawer') as any;
    document.body.appendChild(el);
    const foco = vi.spyOn(el.painelElement, 'focus');
    el.abrir();
    await esperar();
    expect(foco.mock.calls.length).toBeLessThanOrEqual(1);
    el.remove();
  });

  it('ui-drawer: fechar antes do foco inicial não move o foco', async () => {
    const el = document.createElement('ui-drawer') as any;
    document.body.appendChild(el);
    const foco = vi.spyOn(el.painelElement, 'focus');
    el.abrir();
    el.fechar();
    await esperar();
    expect(foco).not.toHaveBeenCalled();
    el.remove();
  });
});
