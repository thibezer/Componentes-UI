import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import L from 'leaflet';
import { MapaCore } from '../src/gerencigeo-canvas/mapa_core';
import { UIBus } from '../src/core/ui-bus';

const CSS = fs.readFileSync(path.resolve(__dirname, '../src/components/ui-canvas-cad/ui-canvas-cad.css'), 'utf-8');

describe('sem-barra-rapida esconde só a barra rápida', () => {
  const alvos = Array.from(CSS.matchAll(/:host\(\[sem-barra-rapida\]\)\s+([^,{]+)/g), (m) => m[1].trim());
  const barra = (classes: string) => Object.assign(document.createElement('div'), { className: classes });

  it('a barra rápida é escondida e a de desenho continua visível', () => {
    expect(alvos.length).toBeGreaterThan(0);
    expect(alvos.some((s) => barra('cad-quick-toolbar').matches(s))).toBe(true);
    expect(alvos.some((s) => barra('cad-quick-toolbar cad-draw-toolbar').matches(s))).toBe(false);
  });
});

describe('pré-carga de tiles respeita o mapa base', () => {
  const limites = L.latLngBounds([-23.77, -53.33], [-23.76, -53.32]);

  function preCarregar(camada: unknown): string[] {
    const urls: string[] = [];
    vi.stubGlobal('Image', class { set src(v: string) { urls.push(v); } });
    const core = new MapaCore({ layerManager: { getLayerDef: () => camada } });
    core.map = { getZoom: () => 15 } as unknown as L.Map;
    core.preCarregarTilesRegiao(limites);
    return urls;
  }

  afterEach(() => vi.unstubAllGlobals());

  it('sem a camada de satélite, ou com ela oculta, não faz requisição', () => {
    expect(preCarregar(undefined)).toEqual([]);
    expect(preCarregar({ id: 'satelite', tipo: 'tile', visivel: false })).toEqual([]);
  });

  it('usa a URL e os subdomínios da camada do app', () => {
    const urls = preCarregar({ id: 'satelite', tipo: 'tile', visivel: true, dados: { url: 'https://{s}.exemplo.test/{z}/{x}/{y}.png', subdomains: ['a'] } });
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.every((u) => /^https:\/\/a\.exemplo\.test\/\d+\/\d+\/\d+\.png$/.test(u))).toBe(true);
  });

  it('sem URL própria usa o satélite padrão', () => {
    expect(preCarregar({ id: 'satelite', tipo: 'tile', visivel: true })[0]).toContain('.google.com/vt/');
  });

  it('URL com variável desconhecida não lança nem requisita', () => {
    expect(preCarregar({ id: 'satelite', tipo: 'tile', visivel: true, dados: { url: 'https://x.test/{chave}/{z}' } })).toEqual([]);
  });
});

describe('tema trocado direto no <html>', () => {
  const html = document.documentElement;
  const esperar = () => new Promise((r) => setTimeout(r, 20));

  afterEach(async () => {
    html.removeAttribute('data-tema');
    html.classList.remove('dark', 'light');
    await esperar();
  });

  it('emite tema:alterado uma vez por mudança', async () => {
    UIBus.definirTema('escuro');
    await esperar();
    const ouvinte = vi.fn();
    const desligar = UIBus.on('tema:alterado', ouvinte);

    html.setAttribute('data-tema', 'claro');
    await esperar();
    expect(ouvinte.mock.calls).toEqual([[{ tema: 'claro' }]]);

    html.classList.add('outra-classe');
    await esperar();
    expect(ouvinte).toHaveBeenCalledTimes(1);

    UIBus.definirTema('escuro');
    await esperar();
    expect(ouvinte).toHaveBeenCalledTimes(2);

    html.classList.remove('outra-classe');
    desligar();
  });
});
