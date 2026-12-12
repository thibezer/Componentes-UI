import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './ui-switch';
import type { UISwitch } from './ui-switch';

describe('UISwitch — Regressão e Robustez', () => {
  let form: HTMLFormElement;
  let sw: UISwitch;

  beforeEach(() => {
    form = document.createElement('form');
    sw = document.createElement('ui-switch') as UISwitch;
    sw.setAttribute('name', 'notificacoes');
    sw.setAttribute('value', 'sim');
    form.appendChild(sw);
    document.body.appendChild(form);
  });

  afterEach(() => {
    if (document.body.contains(form)) {
      document.body.removeChild(form);
    }
  });

  it('suporta aliases ativo, ligado e checked de forma consistente', () => {
    sw.setAttribute('ligado', '');
    expect(sw.ativo).toBe(true);
    expect(sw.checked).toBe(true);

    sw.checked = false;
    expect(sw.ativo).toBe(false);
    expect(sw.hasAttribute('ligado')).toBe(false);

    sw.setAttribute('checked', '');
    expect(sw.ativo).toBe(true);

    sw.ativo = false;
    expect(sw.hasAttribute('checked')).toBe(false);
    expect(sw.hasAttribute('ativo')).toBe(false);
  });

  it('dispara ui-change e change com bubbles/composed e detail correto ao clicar e usar teclado', () => {
    const uiChanges: CustomEvent[] = [];
    const nativeChanges: Event[] = [];
    form.addEventListener('ui-change', (e) => uiChanges.push(e as CustomEvent));
    form.addEventListener('change', (e) => nativeChanges.push(e));

    const container = sw.shadowRoot!.querySelector('.ui-switch') as HTMLElement;
    container.click();

    expect(sw.ativo).toBe(true);
    expect(uiChanges).toHaveLength(1);
    expect(uiChanges[0].bubbles).toBe(true);
    expect(uiChanges[0].composed).toBe(true);
    expect(uiChanges[0].detail).toEqual({ ativo: true, value: 'sim' });
    expect(nativeChanges).toHaveLength(1);

    container.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(sw.ativo).toBe(false);
    expect(uiChanges).toHaveLength(2);
    expect(uiChanges[1].detail).toEqual({ ativo: false, value: 'sim' });

    container.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(sw.ativo).toBe(true);
    expect(uiChanges).toHaveLength(3);
  });

  it('não vaza listeners nem duplica eventos após desconexão e reconexão no DOM', () => {
    const spy = vi.fn();
    sw.addEventListener('ui-change', spy);

    form.removeChild(sw);
    form.appendChild(sw);
    form.removeChild(sw);
    form.appendChild(sw);

    const container = sw.shadowRoot!.querySelector('.ui-switch') as HTMLElement;
    container.click();

    expect(spy).toHaveBeenCalledTimes(1);
    expect(sw.ativo).toBe(true);
  });

  it('preserva _defaultChecked após reconexão no DOM para formResetCallback', () => {
    expect(sw.ativo).toBe(false);

    sw.alternar();
    expect(sw.ativo).toBe(true);

    // Move o elemento no DOM após já ter sido alternado
    const outroContainer = document.createElement('div');
    document.body.appendChild(outroContainer);
    outroContainer.appendChild(sw);

    sw.formResetCallback();
    expect(sw.ativo).toBe(false);

    document.body.removeChild(outroContainer);
  });

  it('não envia valor no FormData quando disabled mesmo se estiver ativo', () => {
    sw.ativo = true;
    expect(new FormData(form).get('notificacoes')).toBe('sim');

    sw.disabled = true;
    expect(new FormData(form).get('notificacoes')).toBeNull();

    const container = sw.shadowRoot!.querySelector('.ui-switch') as HTMLElement;
    expect(container.getAttribute('tabindex')).toBe('-1');
    expect(container.getAttribute('aria-disabled')).toBe('true');

    container.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(sw.ativo).toBe(true); // Não alternou enquanto disabled

    sw.disabled = false;
    expect(new FormData(form).get('notificacoes')).toBe('sim');
    expect(container.getAttribute('tabindex')).toBe('0');
    expect(container.hasAttribute('aria-disabled')).toBe(false);
  });

  it('respeita formDisabledCallback e limpa _formDisabled ao remover atributo fora de fieldset', () => {
    sw.formDisabledCallback(true);
    expect(sw.disabled).toBe(true);

    sw.setAttribute('disabled', '');
    sw.removeAttribute('disabled');
    expect(sw.disabled).toBe(false);
  });

  it('lida com entradas hostis em value, name e tamanho sem quebrar', () => {
    sw.value = null as unknown as string;
    expect(sw.hasAttribute('value')).toBe(false);
    expect(sw.value).toBe('on');

    sw.name = undefined as unknown as string;
    expect(sw.hasAttribute('name')).toBe(false);
    expect(sw.name).toBe('');

    sw.setAttribute('tamanho', 'gigante-invalido');
    const container = sw.shadowRoot!.querySelector('.ui-switch') as HTMLElement;
    expect(container.classList.contains('ui-switch--md')).toBe(true);

    sw.setAttribute('size', 'sm');
    sw.removeAttribute('tamanho');
    expect(container.classList.contains('ui-switch--sm')).toBe(true);
  });

  it('sincroniza rótulo interno, posição à esquerda e aria-label externo', () => {
    const container = sw.shadowRoot!.querySelector('.ui-switch') as HTMLElement;
    const labelEl = sw.shadowRoot!.querySelector('.ui-switch__label') as HTMLElement;

    sw.setAttribute('aria-label', 'Modo escuro');
    expect(container.getAttribute('aria-label')).toBe('Modo escuro');
    expect(labelEl.style.display).toBe('none');

    sw.setAttribute('label', 'Receber alertas');
    sw.setAttribute('posicao-label', 'esquerda');
    expect(labelEl.textContent).toBe('Receber alertas');
    expect(labelEl.style.display).toBe('inline');
    expect(container.getAttribute('aria-labelledby')).toBe(labelEl.id);
    expect(container.hasAttribute('aria-label')).toBe(false);
    expect(container.classList.contains('ui-switch--label-esquerda')).toBe(true);
  });

  it('restaura estado via formStateRestoreCallback com string e boolean', () => {
    sw.formStateRestoreCallback('sim', 'restore');
    expect(sw.ativo).toBe(true);

    sw.formStateRestoreCallback('outro', 'restore');
    expect(sw.ativo).toBe(false);

    sw.formStateRestoreCallback(true, 'autocomplete');
    expect(sw.ativo).toBe(true);
  });

  it('delega focus() para o elemento interno e registra alias ui-toggle', () => {
    sw.focus();
    const container = sw.shadowRoot!.querySelector('.ui-switch') as HTMLElement;
    expect(sw.shadowRoot!.activeElement).toBe(container);

    const toggleAlias = document.createElement('ui-toggle') as UISwitch;
    document.body.appendChild(toggleAlias);
    expect(toggleAlias.ativo).toBe(false);
    toggleAlias.alternar();
    expect(toggleAlias.ativo).toBe(true);
    document.body.removeChild(toggleAlias);
  });
});
