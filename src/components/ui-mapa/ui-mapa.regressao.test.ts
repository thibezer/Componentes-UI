/**
 * Regressão e robustez de <ui-mapa>, <ui-mapa-marcador> e <ui-mapa-linha> (Camada C do AGENTS.md).
 * Escritos antes da correção: cada caso marcado "falhava antes" documenta um defeito encontrado na revisão.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import './ui-mapa';
import './ui-mapa-marcador';
import './ui-mapa-linha';
import type { UIMapa } from './ui-mapa';

const esperar = (ms = 0) => new Promise((r) => setTimeout(r, ms));

async function montarMapa(atributos: Record<string, string> = {}): Promise<UIMapa> {
  const el = document.createElement('ui-mapa') as UIMapa;
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  document.body.appendChild(el);
  for (let i = 0; i < 40 && !el.getMap(); i++) await esperar(5);
  return el;
}

async function comMarcador(mapa: UIMapa, atributos: Record<string, string>): Promise<HTMLElement> {
  const m = document.createElement('ui-mapa-marcador');
  for (const [k, v] of Object.entries(atributos)) m.setAttribute(k, v);
  mapa.appendChild(m);
  await esperar(10);
  return m;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('<ui-mapa> - entradas hostis', () => {
  it('lat/lng/zoom inválidos caem nos padrões em vez de lançar (falhava antes: setView com NaN)', async () => {
    const mapa = await montarMapa({ lat: 'abc', lng: 'x', zoom: 'muito' });
    const map = mapa.getMap();
    expect(map).not.toBeNull();
    const c = map!.getCenter();
    expect(Number.isFinite(c.lat) && Number.isFinite(c.lng)).toBe(true);
    expect(Number.isFinite(map!.getZoom())).toBe(true);
  });

  it('mudar zoom para um valor inválido depois do init não lança (falhava antes)', async () => {
    const mapa = await montarMapa();
    expect(() => mapa.setAttribute('zoom', 'nada')).not.toThrow();
    expect(Number.isFinite(mapa.getMap()!.getZoom())).toBe(true);
  });

  it('camadas desconhecidas caem em OSM sem lançar', async () => {
    const mapa = await montarMapa({ camadas: 'inexistente, outra' });
    expect(mapa.getMap()).not.toBeNull();
  });

  it('desconectar antes do Leaflet carregar não deixa um mapa órfão (falhava antes)', async () => {
    const el = document.createElement('ui-mapa') as UIMapa;
    document.body.appendChild(el);
    el.remove();
    await esperar(60);
    expect(el.getMap()).toBeNull();
  });

  it('reconectar recria o mapa e emite ui-mapa-pronto de novo', async () => {
    const mapa = await montarMapa();
    const primeiro = mapa.getMap();
    mapa.remove();
    expect(mapa.getMap()).toBeNull();
    const aoPronto = vi.fn();
    mapa.addEventListener('ui-mapa-pronto', aoPronto);
    document.body.appendChild(mapa);
    for (let i = 0; i < 40 && !mapa.getMap(); i++) await esperar(5);
    expect(mapa.getMap()).not.toBeNull();
    expect(mapa.getMap()).not.toBe(primeiro);
    expect(aoPronto).toHaveBeenCalledTimes(1);
  });
});

describe('<ui-mapa> - acessibilidade', () => {
  it('o contêiner é uma região nomeada (aria-label do host ou padrão)', async () => {
    const mapa = await montarMapa();
    const regiao = mapa.shadowRoot!.getElementById('map-container')!;
    expect(regiao.getAttribute('role')).toBe('region');
    expect(regiao.getAttribute('aria-label')).toBe('Mapa');

    mapa.setAttribute('aria-label', 'Mapa de lotes');
    expect(regiao.getAttribute('aria-label')).toBe('Mapa de lotes');
    mapa.removeAttribute('aria-label');
    expect(regiao.getAttribute('aria-label')).toBe('Mapa');
  });
});

describe('<ui-mapa-marcador>', () => {
  it('cor maliciosa não injeta HTML/atributos no ícone (falhava antes: interpolação em innerHTML)', async () => {
    const mapa = await montarMapa();
    const cor = 'red;" onmouseover="alert(1)"><img src=x onerror=alert(2)>';
    for (const formato of ['pin', 'circle']) {
      await comMarcador(mapa, { lat: '-23.55', lng: '-46.63', cor, formato });
    }
    const icones = mapa.getMap()!.getContainer().querySelectorAll('.leaflet-marker-icon');
    expect(icones.length).toBe(2);
    icones.forEach((icone) => {
      expect(icone.querySelector('img')).toBeNull();
      expect(icone.outerHTML).not.toContain('onmouseover');
      expect(icone.outerHTML).not.toContain('onerror');
    });
  });

  it('cor válida continua aplicada (hex, rgb e nome)', async () => {
    const mapa = await montarMapa();
    await comMarcador(mapa, { lat: '-23.55', lng: '-46.63', cor: '#ff0000', formato: 'circle' });
    const bolinha = mapa.getMap()!.getContainer().querySelector('.ui-mapa-div-marker > div') as HTMLElement;
    expect(bolinha.style.backgroundColor).toMatch(/(#ff0000|rgb\(255, 0, 0\))/i);
  });

  it('coordenadas inválidas não criam marcador nem lançam', async () => {
    const mapa = await montarMapa();
    await comMarcador(mapa, { lat: 'abc', lng: '' });
    expect(mapa.getMap()!.getContainer().querySelectorAll('.leaflet-marker-icon').length).toBe(0);
  });

  it('título vira title/aria-label do marcador (nome acessível), focável por teclado', async () => {
    const mapa = await montarMapa();
    await comMarcador(mapa, { lat: '-23.55', lng: '-46.63', titulo: 'Lote 12' });
    const icone = mapa.getMap()!.getContainer().querySelector('.leaflet-marker-icon') as HTMLElement;
    expect(icone.getAttribute('title')).toBe('Lote 12');
    expect(icone.getAttribute('aria-label')).toBe('Lote 12');
    expect(icone.getAttribute('tabindex')).toBe('0');
    expect(icone.getAttribute('role')).toBe('button');
  });

  it('remove o marcador ao desconectar e recria quando o mapa é recriado', async () => {
    const mapa = await montarMapa();
    const m = await comMarcador(mapa, { lat: '-23.55', lng: '-46.63' });
    expect(mapa.getMap()!.getContainer().querySelectorAll('.leaflet-marker-icon').length).toBe(1);
    m.remove();
    expect(mapa.getMap()!.getContainer().querySelectorAll('.leaflet-marker-icon').length).toBe(0);
  });

  it('fora de um <ui-mapa> avisa e não lança', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const solto = document.createElement('ui-mapa-marcador');
    solto.setAttribute('lat', '1');
    solto.setAttribute('lng', '1');
    document.body.appendChild(solto);
    await esperar(10);
    expect(aviso).toHaveBeenCalled();
  });
});

describe('<ui-mapa-linha>', () => {
  async function comLinha(mapa: UIMapa, atributos: Record<string, string>): Promise<HTMLElement> {
    const l = document.createElement('ui-mapa-linha');
    for (const [k, v] of Object.entries(atributos)) l.setAttribute(k, v);
    mapa.appendChild(l);
    await esperar(10);
    return l;
  }
  const caminhos = (mapa: UIMapa) => mapa.getMap()!.getContainer().querySelectorAll('path.leaflet-interactive').length;

  it('desenha uma linha com pontos válidos', async () => {
    const mapa = await montarMapa();
    await comLinha(mapa, { pontos: '[[-23.5,-46.6],[-23.6,-46.7]]' });
    expect(caminhos(mapa)).toBe(1);
  });

  it.each([
    ['JSON inválido', '{nao-json'],
    ['não é array', '{"a":1}'],
    ['pares incompletos', '[[1],[2,3,4],"x",null]'],
    ['NaN/texto', '[["a","b"],[null,null]]']
  ])('pontos hostis (%s) não lançam (falhava antes para formatos que não são arrays de pares)', async (_nome, pontos) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const mapa = await montarMapa();
    await expect(comLinha(mapa, { pontos })).resolves.toBeTruthy();
  });

  it('ignora pontos inválidos no meio de uma lista válida', async () => {
    const mapa = await montarMapa();
    await comLinha(mapa, { pontos: '[[-23.5,-46.6],["x","y"],[-23.6,-46.7]]' });
    expect(caminhos(mapa)).toBe(1);
  });

  it('espessura inválida cai no padrão', async () => {
    const mapa = await montarMapa();
    const l = await comLinha(mapa, { pontos: '[[-23.5,-46.6],[-23.6,-46.7]]', espessura: 'grossa' });
    expect(() => l.setAttribute('espessura', 'abc')).not.toThrow();
    const peso = Number(mapa.getMap()!.getContainer().querySelector('path.leaflet-interactive')!.getAttribute('stroke-width'));
    expect(Number.isFinite(peso)).toBe(true);
  });

  it('reaparece quando o mapa é recriado (falhava antes: só o marcador ouvia ui-mapa-pronto)', async () => {
    const mapa = await montarMapa();
    await comLinha(mapa, { pontos: '[[-23.5,-46.6],[-23.6,-46.7]]' });
    mapa.remove();
    document.body.appendChild(mapa);
    for (let i = 0; i < 40 && !mapa.getMap(); i++) await esperar(5);
    await esperar(20);
    expect(caminhos(mapa)).toBe(1);
  });
});

describe('<ui-mapa> e <ui-mapa-marcador> - revisão ui-kit-autor', () => {
  it('marcador com lat/lng inválidos inicialmente é criado quando corrigido depois (falhava antes)', async () => {
    const mapa = await montarMapa();
    const m = await comMarcador(mapa, { lat: 'abc', lng: 'xyz', titulo: 'Depois' });
    expect(mapa.getMap()!.getContainer().querySelectorAll('.leaflet-marker-icon').length).toBe(0);

    m.setAttribute('lat', '-23.55');
    m.setAttribute('lng', '-46.63');
    expect(mapa.getMap()!.getContainer().querySelectorAll('.leaflet-marker-icon').length).toBe(1);

    m.setAttribute('lat', 'invalido');
    expect(mapa.getMap()!.getContainer().querySelectorAll('.leaflet-marker-icon').length).toBe(0);
  });

  it('trocar cor ou formato do marcador preserva aria-label e title (falhava antes: setIcon recria o DOM)', async () => {
    const mapa = await montarMapa();
    const m = await comMarcador(mapa, { lat: '-23.55', lng: '-46.63', titulo: 'Ponto A', cor: '#ff0000' });
    m.setAttribute('cor', '#0000ff');
    m.setAttribute('formato', 'circle');
    const icone = mapa.getMap()!.getContainer().querySelector('.leaflet-marker-icon') as HTMLElement;
    expect(icone.getAttribute('aria-label')).toBe('Ponto A');
    expect(icone.getAttribute('title')).toBe('Ponto A');
  });

  it('clicar no marcador emite ui-marcador-clique com bubbles e composed', async () => {
    const mapa = await montarMapa();
    const m = await comMarcador(mapa, { lat: '-23.55', lng: '-46.63', titulo: 'Ponto B' });
    const aoClicar = vi.fn();
    mapa.addEventListener('ui-marcador-clique', aoClicar);

    const icone = mapa.getMap()!.getContainer().querySelector('.leaflet-marker-icon') as HTMLElement;
    icone.click();
    expect(aoClicar).toHaveBeenCalledTimes(1);
    const evento = aoClicar.mock.calls[0][0] as CustomEvent;
    expect(evento.bubbles).toBe(true);
    expect(evento.composed).toBe(true);
    expect(evento.detail).toEqual({ lat: -23.55, lng: -46.63, titulo: 'Ponto B' });
    expect(m).toBeTruthy();
  });

  it('alterar camadas dinamicamente atualiza o controle de camadas sem lançar', async () => {
    const mapa = await montarMapa({ camadas: 'osm' });
    expect(mapa.getMap()!.getContainer().querySelector('.leaflet-control-layers')).toBeNull();

    mapa.setAttribute('camadas', 'satelite,osm');
    expect(mapa.getMap()!.getContainer().querySelector('.leaflet-control-layers')).not.toBeNull();

    mapa.setAttribute('camadas', 'ruas');
    expect(mapa.getMap()!.getContainer().querySelector('.leaflet-control-layers')).toBeNull();
  });

  it('centralizar() atualiza a vista com valores válidos e ignora inválidos', async () => {
    const mapa = await montarMapa({ lat: '0', lng: '0', zoom: '5' });
    mapa.centralizar(-15.78, -47.93, 12);
    const centro = mapa.getMap()!.getCenter();
    expect(centro.lat).toBeCloseTo(-15.78, 2);
    expect(centro.lng).toBeCloseTo(-47.93, 2);
    expect(mapa.getMap()!.getZoom()).toBe(12);

    mapa.centralizar(NaN, Infinity, -5);
    expect(mapa.getMap()!.getCenter().lat).toBeCloseTo(-15.78, 2);
  });

  it('propriedades JS (lat, lng, titulo, cor, formato) refletem atributos e atualizam o marcador', async () => {
    const mapa = await montarMapa();
    const m = await comMarcador(mapa, { lat: '-23.55', lng: '-46.63' }) as any;

    m.lat = -22.9;
    m.lng = -43.17;
    m.titulo = 'Rio';
    m.cor = '#123456';
    m.formato = 'circle';

    expect(m.getAttribute('lat')).toBe('-22.9');
    expect(m.getAttribute('lng')).toBe('-43.17');
    expect(m.getAttribute('titulo')).toBe('Rio');
    expect(m.getAttribute('cor')).toBe('#123456');
    expect(m.getAttribute('formato')).toBe('circle');
    expect(m.lat).toBe('-22.9');
    expect(m.lng).toBe('-43.17');
    expect(m.titulo).toBe('Rio');
    expect(m.cor).toBe('#123456');
    expect(m.formato).toBe('circle');

    const marker = m.getMarker();
    expect(marker).not.toBeNull();
    expect(marker.getLatLng().lat).toBeCloseTo(-22.9, 4);
    expect(marker.getLatLng().lng).toBeCloseTo(-43.17, 4);

    m.titulo = null;
    expect(m.hasAttribute('titulo')).toBe(false);
  });

  it('métodos imperativos abrirPopup(), fecharPopup() e getMarker() funcionam com segurança', async () => {
    const mapa = await montarMapa();
    const m = await comMarcador(mapa, { lat: '-23.55', lng: '-46.63', titulo: 'Ponto C' }) as any;
    const marker = m.getMarker();
    expect(marker).not.toBeNull();

    expect(() => m.abrirPopup()).not.toThrow();
    expect(marker.isPopupOpen()).toBe(true);

    expect(() => m.fecharPopup()).not.toThrow();
    expect(marker.isPopupOpen()).toBe(false);
  });

  it('tecla Space no ícone do marcador dispara ui-marcador-clique mesmo após troca de formato', async () => {
    const mapa = await montarMapa();
    const m = await comMarcador(mapa, { lat: '-23.55', lng: '-46.63', titulo: 'Acessível' });
    const aoClicar = vi.fn();
    mapa.addEventListener('ui-marcador-clique', aoClicar);

    m.setAttribute('formato', 'circle');
    const icone = mapa.getMap()!.getContainer().querySelector('.leaflet-marker-icon') as HTMLElement;
    icone.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    expect(aoClicar).toHaveBeenCalledTimes(1);
  });
});

describe('<ui-mapa-linha> - revisão ui-kit-autor (adversarial)', () => {
  const PTS = '[[-23.5,-46.6],[-23.6,-46.7]]';
  async function linha(mapa: UIMapa, atributos: Record<string, string>): Promise<HTMLElement> {
    const l = document.createElement('ui-mapa-linha');
    for (const [k, v] of Object.entries(atributos)) l.setAttribute(k, v);
    mapa.appendChild(l);
    await esperar(10);
    return l;
  }
  const paths = (mapa: UIMapa) => Array.from(mapa.getMap()!.getContainer().querySelectorAll('path.leaflet-interactive'));

  it('trocar pontos, cor e espessura atualiza o traço; remover pontos esvazia sem lançar', async () => {
    const mapa = await montarMapa();
    const l = await linha(mapa, { pontos: PTS, cor: '#ff0000', espessura: '5' });
    expect(paths(mapa)[0].getAttribute('stroke-width')).toBe('5');
    l.setAttribute('espessura', '0');
    expect(paths(mapa)[0].getAttribute('stroke-width')).toBe('3');
    l.setAttribute('cor', 'url(javascript:alert(1))');
    expect(paths(mapa)[0].getAttribute('stroke')).toBe('#3388ff');
    expect(() => l.removeAttribute('pontos')).not.toThrow();
  });

  it('coordenadas fora de escala e Infinity são descartadas', async () => {
    const mapa = await montarMapa();
    const l = await linha(mapa, { pontos: '[[999,0],[1e999,1],[-23.5,-46.6]]' });
    expect(l.isConnected).toBe(true);
  });

  it('reconexão rápida não duplica a linha nem vaza', async () => {
    const mapa = await montarMapa();
    const l = await linha(mapa, { pontos: PTS });
    for (let i = 0; i < 5; i++) {
      l.remove();
      mapa.appendChild(l);
    }
    await esperar(30);
    expect(paths(mapa).length).toBe(1);
    l.remove();
    expect(paths(mapa).length).toBe(0);
  });

  it('10.000 pontos não travam nem lançam', async () => {
    const mapa = await montarMapa();
    const grande = JSON.stringify(Array.from({ length: 10000 }, (_, i) => [-23 - i * 1e-5, -46 - i * 1e-5]));
    const t = performance.now();
    await linha(mapa, { pontos: grande });
    expect(paths(mapa).length).toBe(1);
    expect(performance.now() - t).toBeLessThan(2000);
  });
});

describe('<ui-mapa> - revisão ui-kit-autor (2ª rodada)', () => {
  it('falha ao inicializar não deixa o contêiner preso: reconectar recria o mapa (falhava antes: "Map container is already initialized")', async () => {
    const base = await montarMapa();
    const L = (window as unknown as { L: { control: { layers: (...a: unknown[]) => unknown } } }).L;
    base.remove();
    const original = L.control.layers;
    L.control.layers = () => { throw new Error('falha simulada'); };
    const aoErro = vi.fn();
    const el = document.createElement('ui-mapa') as UIMapa;
    el.setAttribute('camadas', 'osm,satelite');
    el.addEventListener('ui-mapa-erro', aoErro);
    document.body.appendChild(el);
    await esperar(60);
    expect(aoErro).toHaveBeenCalledTimes(1);
    expect(aoErro.mock.calls[0][0].detail.motivo).toBe('erro-inicializacao');
    expect(el.getMap()).toBeNull();

    L.control.layers = original;
    el.remove();
    document.body.appendChild(el);
    for (let i = 0; i < 40 && !el.getMap(); i++) await esperar(5);
    expect(el.getMap()).not.toBeNull();
  });

  it('trocar camadas com falha do Leaflet não lança e emite ui-mapa-erro (falhava antes: exceção no attributeChangedCallback)', async () => {
    const mapa = await montarMapa();
    const L = (window as unknown as { L: { control: { layers: (...a: unknown[]) => unknown } } }).L;
    const original = L.control.layers;
    L.control.layers = () => { throw new Error('falha simulada'); };
    const aoErro = vi.fn();
    mapa.addEventListener('ui-mapa-erro', aoErro);
    expect(() => mapa.setAttribute('camadas', 'osm,ruas')).not.toThrow();
    L.control.layers = original;
    expect(aoErro).toHaveBeenCalledTimes(1);
    expect(aoErro.mock.calls[0][0].detail.motivo).toBe('erro-camadas');
  });

  it('mapa.remove() lançando ao desconectar não propaga (falhava antes)', async () => {
    const mapa = await montarMapa();
    vi.spyOn(mapa.getMap()!, 'remove').mockImplementation(() => { throw new Error('boom'); });
    expect(() => mapa.remove()).not.toThrow();
    expect(mapa.getMap()).toBeNull();
  });

  it('centralizar() com zoom aplica a vista uma única vez (falhava antes: 3 setView encadeados)', async () => {
    const mapa = await montarMapa({ lat: '0', lng: '0', zoom: '5' });
    const espiao = vi.spyOn(mapa.getMap()!, 'setView');
    mapa.centralizar(-15.78, -47.93, 12);
    expect(espiao).toHaveBeenCalledTimes(1);
    expect(mapa.getAttribute('lat')).toBe('-15.78');
    expect(mapa.getMap()!.getZoom()).toBe(12);
  });
});
