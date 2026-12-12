import { describe, it, expect, afterEach } from 'vitest';
import './ui-seletor-mapa-base';
import type { UISeletorMapaBase } from './ui-seletor-mapa-base';

afterEach(() => { document.body.innerHTML = ''; });

function criar(): UISeletorMapaBase {
  const el = document.createElement('ui-seletor-mapa-base') as UISeletorMapaBase;
  el.definirMapasBase([
    { id: 'osm', nome: 'OSM', thumbnailUrl: 'https://exemplo.test/a.png' },
    { id: 'dark', nome: 'Dark' },
    { id: 'sat', nome: 'Sat' }
  ]);
  el.setAttribute('mapa-base-ativo', 'dark');
  document.body.appendChild(el);
  return el;
}
const sr = (el: UISeletorMapaBase) => el.shadowRoot!;

describe('ui-seletor-mapa-base: revisão', () => {
  it('desabilitado trava o gatilho, fecha o popover e impede abrir', () => {
    const el = criar();
    el.abrir();
    expect(el.aberto).toBe(true);
    el.desabilitado = true;
    expect(el.aberto).toBe(false);
    expect((sr(el).getElementById('basemap-trigger') as HTMLButtonElement).disabled).toBe(true);
    el.abrir();
    el.alternar();
    expect(el.aberto).toBe(false);
    el.desabilitado = false;
    el.abrir();
    expect(el.aberto).toBe(true);
  });

  it('selecionar id fora da lista não muda o mapa nem dispara evento', () => {
    const el = criar();
    let eventos = 0;
    el.addEventListener('ui-mapa-base-alterado', () => eventos++);
    el.selecionar('inexistente');
    expect(el.mapaBaseAtivo).toBe('dark');
    expect(eventos).toBe(0);
    el.selecionar('sat');
    expect(el.mapaBaseAtivo).toBe('sat');
    expect(eventos).toBe(1);
  });

  it('abrir pelo teclado foca o mapa ativo e as setas/Home/End navegam', () => {
    const el = criar();
    const gatilho = sr(el).getElementById('basemap-trigger') as HTMLButtonElement;
    gatilho.click(); // click sintético: detail === 0, como Enter/Espaço
    const itens = Array.from(sr(el).querySelectorAll<HTMLElement>('.ui-basemap-item'));
    expect(sr(el).activeElement).toBe(itens[1]);
    const lista = sr(el).getElementById('basemap-list')!;
    const tecla = (key: string) => lista.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    itens[1].focus();
    tecla('ArrowDown');
    expect(sr(el).activeElement).toBe(itens[2]);
    tecla('Home');
    expect(sr(el).activeElement).toBe(itens[0]);
    tecla('End');
    expect(sr(el).activeElement).toBe(itens[2]);
    tecla('ArrowUp');
    expect(sr(el).activeElement).toBe(itens[1]);
  });

  it('miniaturas externas não enviam referrer', () => {
    const el = criar();
    el.abrir();
    const img = sr(el).querySelector('img.ui-basemap-item-preview') as HTMLImageElement;
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer');
  });
});

describe('ui-seletor-mapa-base: revisão 2.30 (catálogo, posição, miniaturas)', () => {
  it('id ativo fora da lista não mostra outro mapa como ativo no gatilho', () => {
    const el = criar();
    el.mapaBaseAtivo = 'esri_light';
    expect(sr(el).getElementById('basemap-label')!.textContent).toBe('Mapa Base');
    expect(sr(el).querySelectorAll('.ui-basemap-item.active').length).toBe(0);
  });

  it('contador acompanha a lista e usa singular', () => {
    const el = criar();
    expect(sr(el).getElementById('popover-count')!.textContent).toBe('3 opções');
    el.definirMapasBase([{ id: 'a', nome: 'A' }]);
    expect(sr(el).getElementById('popover-count')!.textContent).toBe('1 opção');
  });

  it('inline/auto ganham a classe de posição automática (antes o popover ficava sem regra)', () => {
    const el = criar();
    const wrapper = sr(el).getElementById('basemap-wrapper')!;
    expect(wrapper.classList.contains('pos-auto')).toBe(true);
    expect(wrapper.classList.contains('abre-cima')).toBe(true);
    el.posicao = 'auto';
    expect(wrapper.classList.contains('pos-auto')).toBe(true);
    el.posicao = 'bottom-right';
    expect(wrapper.className).toBe('ui-basemap-wrapper pos-bottom-right');
  });

  it('miniatura de tileUrl usa o tile real do centro-miniatura; thumbnailUrl tem prioridade', () => {
    const el = document.createElement('ui-seletor-mapa-base') as UISeletorMapaBase;
    el.setAttribute('centro-miniatura', '-23.766,-53.32,12');
    el.definirMapasBase([
      { id: 't', nome: 'T', tileUrl: 'https://{s}.tiles.test/{z}/{x}/{y}.png' },
      { id: 'f', nome: 'F', thumbnailUrl: 'https://exemplo.test/f.png', tileUrl: 'https://tiles.test/{z}/{x}/{y}' },
      { id: 'x', nome: 'X', tileUrl: 'javascript:alert(1)//{z}' }
    ]);
    document.body.appendChild(el);
    el.abrir();
    const imgs = Array.from(sr(el).querySelectorAll<HTMLImageElement>('img.ui-basemap-item-preview'));
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual([
      'https://a.tiles.test/12/1441/2326.png',
      'https://exemplo.test/f.png'
    ]);
    expect(sr(el).querySelectorAll('.ui-basemap-item-preview-none').length).toBe(1);
  });

  it('mudar centro-miniatura dentro do mesmo tile não recria as imagens', () => {
    const el = document.createElement('ui-seletor-mapa-base') as UISeletorMapaBase;
    el.setAttribute('centro-miniatura', '-23.766,-53.32,12');
    el.definirMapasBase([{ id: 't', nome: 'T', tileUrl: 'https://tiles.test/{z}/{x}/{y}' }]);
    document.body.appendChild(el);
    el.abrir();
    const antes = sr(el).querySelector('img.ui-basemap-item-preview');
    el.setAttribute('centro-miniatura', '-23.7661,-53.3201,12');
    expect(sr(el).querySelector('img.ui-basemap-item-preview')).toBe(antes);
    el.setAttribute('centro-miniatura', '10,10,12');
    expect(sr(el).querySelector('img.ui-basemap-item-preview')).not.toBe(antes);
  });

  it('miniatura que falha vira o ícone neutro', () => {
    const el = criar();
    el.abrir();
    const img = sr(el).querySelector('img.ui-basemap-item-preview') as HTMLImageElement;
    img.dispatchEvent(new Event('error'));
    expect(sr(el).querySelector('img.ui-basemap-item-preview')).toBeNull();
    expect(sr(el).querySelectorAll('.ui-basemap-item-preview-none').length).toBe(3);
  });

  it('padrões do kit não usam fotos de banco de imagens', () => {
    const el = document.createElement('ui-seletor-mapa-base') as UISeletorMapaBase;
    document.body.appendChild(el);
    expect(el.mapasBase.some((m) => /unsplash/.test(m.thumbnailUrl ?? ''))).toBe(false);
    expect(el.mapasBase.filter((m) => m.tileUrl).length).toBe(6);
  });

  it('miniaturas da lista só são pedidas na 1ª abertura', () => {
    const el = criar();
    expect(sr(el).querySelectorAll('img.ui-basemap-item-preview').length).toBe(0);
    expect(sr(el).querySelectorAll('.ui-basemap-item-preview.pendente').length).toBe(1);
    el.abrir();
    expect(sr(el).querySelectorAll('img.ui-basemap-item-preview').length).toBe(1);
    expect(sr(el).querySelectorAll('.pendente').length).toBe(0);
  });

  it('centro muda com o popover fechado: imagens só trocam na próxima abertura', () => {
    const el = document.createElement('ui-seletor-mapa-base') as UISeletorMapaBase;
    el.definirMapasBase([{ id: 't', nome: 'T', tileUrl: 'https://tiles.test/{z}/{x}/{y}' }]);
    document.body.appendChild(el);
    el.abrir();
    el.fechar();
    el.setAttribute('centro-miniatura', '10,10,12');
    const src = () => sr(el).querySelector('img.ui-basemap-item-preview')!.getAttribute('src');
    expect(src()).toBe('https://tiles.test/2/2/2');
    el.abrir();
    expect(src()).not.toBe('https://tiles.test/2/2/2');
  });

  it('OSM padrão usa subdomínio (compatível com CSP *.tile.openstreetmap.org)', () => {
    const el = document.createElement('ui-seletor-mapa-base') as UISeletorMapaBase;
    document.body.appendChild(el);
    expect(el.mapasBase.find((m) => m.id === 'osm')!.tileUrl).toMatch(/^https:\/\/\{s\}\.tile\.openstreetmap\.org\//);
  });
});

describe('ui-seletor-mapa-base: revisão ui-kit-autor (segurança, acessibilidade, ciclo de vida)', () => {
  it('higieniza SVG de item.icone contra XSS (remove script e onclick)', () => {
    const el = document.createElement('ui-seletor-mapa-base') as UISeletorMapaBase;
    el.definirMapasBase([
      {
        id: 'cad',
        nome: 'CAD',
        icone: '<svg viewBox="0 0 24 24" onclick="alert(1)"><circle cx="12" cy="12" r="5"></circle><script>alert(2)</script></svg>'
      }
    ]);
    el.mapaBaseAtivo = 'cad';
    document.body.appendChild(el);
    el.abrir();

    const thumbSvg = sr(el).querySelector('#thumb-container svg');
    expect(thumbSvg).not.toBeNull();
    expect(thumbSvg!.getAttribute('onclick')).toBeNull();
    expect(thumbSvg!.querySelector('script')).toBeNull();
    expect(thumbSvg!.querySelector('circle')).not.toBeNull();

    const itemSvg = sr(el).querySelector('.ui-basemap-item-preview-none svg');
    expect(itemSvg?.querySelector('script')).toBeNull();
    expect(itemSvg?.querySelector('circle')).not.toBeNull();
  });

  it('ignora entradas hostis em definirMapasBase, selecionar e mapaBaseAtivo', () => {
    const el = criar();
    el.definirMapasBase(null as any);
    expect(el.mapasBase.length).toBe(3);

    el.definirMapasBase([
      null as any,
      { id: '', nome: 'Inválido' },
      { id: 'valido', nome: '' }
    ]);
    expect(el.mapasBase.map((m) => m.id)).toEqual(['valido']);
    expect(el.mapasBase[0].nome).toBe('valido');

    el.selecionar(null as any);
    el.mapaBaseAtivo = null as any;
    expect(el.hasAttribute('mapa-base-ativo')).toBe(false);
  });

  it('reconectar no DOM não duplica listeners', () => {
    const el = criar();
    document.body.removeChild(el);
    document.body.appendChild(el);
    const gatilho = sr(el).getElementById('basemap-trigger') as HTMLButtonElement;
    gatilho.click();
    expect(el.aberto).toBe(true);
    gatilho.click();
    expect(el.aberto).toBe(false);
  });

  it('expõe listbox semântico, roving tabindex, parts e abertura por ArrowDown no gatilho', () => {
    const el = criar();
    const gatilho = sr(el).getElementById('basemap-trigger') as HTMLButtonElement;
    const lista = sr(el).getElementById('basemap-list')!;
    expect(lista.getAttribute('role')).toBe('listbox');
    expect(gatilho.getAttribute('aria-controls')).toBe('basemap-list');

    const itens = Array.from(sr(el).querySelectorAll<HTMLElement>('.ui-basemap-item'));
    expect(itens.map((i) => i.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
    expect(itens[1].getAttribute('part')).toContain('item-ativo');
    expect(itens[0].getAttribute('part')).toBe('item');

    gatilho.focus();
    gatilho.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(el.aberto).toBe(true);
    const itensAbertos = Array.from(sr(el).querySelectorAll<HTMLElement>('.ui-basemap-item'));
    expect(sr(el).activeElement).toBe(itensAbertos[1]);
  });

  it('respeita compacto e desabilitado definidos antes de conectar ao DOM', () => {
    const el = document.createElement('ui-seletor-mapa-base') as UISeletorMapaBase;
    el.setAttribute('compacto', '');
    el.setAttribute('desabilitado', '');
    el.setAttribute('aberto', '');
    document.body.appendChild(el);

    const gatilho = sr(el).getElementById('basemap-trigger') as HTMLButtonElement;
    expect(gatilho.disabled).toBe(true);
    expect(gatilho.classList.contains('compacto')).toBe(true);
    expect(el.aberto).toBe(false);
  });
});
