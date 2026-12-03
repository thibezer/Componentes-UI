// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { AgendaFatias, type RelogioAgenda, type TarefaFatiada } from '../src/gerencigeo-canvas/renderers/agenda_fatias';
import { MotorFormas } from '../src/gerencigeo-canvas/motor/motor-formas';
import { PintorCanvas2D, type ContextoFormas2D } from '../src/gerencigeo-canvas/renderers/renderizador_formas';
import { projetarMercator } from '../src/gerencigeo-canvas/feature_lod';
import { caixaDaFeicao, IndiceEspacial } from '../src/gerencigeo-canvas/feature_indice';
import { limitesDaGeometria } from '../src/gerencigeo-canvas/feature_metricas';
import type { Feicao, LatLonPar } from '../src/gerencigeo-canvas/feature_types';
import type { ItemDesenho, ListaDesenho, Vista } from '../src/gerencigeo-canvas/motor/tipos';

/*
 * Troca de zoom sem bloco longo (camada A, sem DOM): agenda de fatias (cancelável por chave), aquecimento fatiado dos
 * caches do motor (sem trocar o zoom atual) e pintura fatiada que deixa exatamente o bitmap da pintura de uma vez.
 */

const mLat = 1 / 111320;
const mLon = 1 / (111320 * Math.cos((23.5 * Math.PI) / 180));
const CENTRO: LatLonPar = [-23.5, -46.6];

function vistaEm(zoom: number, w = 1200, h = 900): Vista {
  const c = projetarMercator(CENTRO[0], CENTRO[1], zoom);
  const esq = c.x - w / 2;
  const topo = c.y - h / 2;
  const escala = 256 * 2 ** zoom;
  const lon = (x: number) => (x / escala) * 360 - 180;
  const lat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / escala))) * 180) / Math.PI;
  return {
    zoom, larguraPx: w, alturaPx: h, dpr: 1, origemPx: { x: esq, y: topo },
    caixa: { minLon: lon(esq), maxLon: lon(esq + w), maxLat: lat(topo), minLat: lat(topo + h) }
  };
}

function semente(n: number): () => number {
  let s = n >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

/** O cenário do teste de estresse, em miniatura: polígonos de 14 vértices de ~90 m, linhas de 8 vértices e pontos. */
function gerar(n: number): Feicao[] {
  const rnd = semente(7);
  const fs: Feicao[] = [];
  for (let i = 0; i < n; i++) {
    const lat = CENTRO[0] + (rnd() * 2 - 1) * 0.02;
    const lon = CENTRO[1] + (rnd() * 2 - 1) * 0.02;
    const tipo = i % 4;
    if (tipo < 2) {
      const anel: LatLonPar[] = [];
      for (let v = 0; v < 14; v++) {
        const a = (v / 14) * Math.PI * 2;
        const r = 45 * (0.7 + rnd() * 0.3);
        anel.push([lat + Math.sin(a) * r * mLat, lon + Math.cos(a) * r * mLon]);
      }
      fs.push({ id: `f${i}`, camadaId: 'c', propriedades: {}, geometria: { tipo: 'Polygon', aneis: [anel] } });
    } else if (tipo === 2) {
      const coords: LatLonPar[] = [];
      for (let v = 0; v < 8; v++) coords.push([lat + (rnd() - 0.5) * 40 * mLat * v, lon + v * 30 * mLon]);
      fs.push({ id: `f${i}`, camadaId: 'c', propriedades: {}, geometria: { tipo: 'LineString', coordenadas: coords } });
    } else {
      fs.push({ id: `f${i}`, camadaId: 'c', propriedades: {}, geometria: { tipo: 'Point', coordenada: [lat, lon] } });
    }
  }
  return fs;
}

function motorCom(fs: Feicao[]): MotorFormas {
  const m = new MotorFormas();
  m.definirCamada({ id: 'c', zIndex: 1, opacidade: 1, visivel: true, interativo: true, estilo: { corPrimaria: '#38bdf8', espessuraLinha: 1.5 } });
  m.definirFeicoes('c', fs);
  return m;
}

/** Relógio de mentira: cada consulta avança `passoMs`; quadros e ociosos ficam em filas que o teste esvazia. */
function relogioFalso(passoMs = 1) {
  let t = 0;
  const quadros: Array<() => void> = [];
  const ociosos: Array<(ms: number) => void> = [];
  const relogio: RelogioAgenda = {
    agora: () => (t += passoMs),
    quadro: (cb) => { quadros.push(cb); },
    ocioso: (cb) => { ociosos.push(cb); }
  };
  return {
    relogio,
    /** Roda um quadro; devolve se havia quadro pedido. */
    quadro: (): boolean => {
      const cb = quadros.shift();
      cb?.();
      return !!cb;
    },
    ocioso: (ms = 8): boolean => {
      const cb = ociosos.shift();
      cb?.(ms);
      return !!cb;
    },
    get pedidos() { return quadros.length; }
  };
}

/** Tarefa que precisa de `n` passos (cada passo gasta uma consulta ao relógio). */
function tarefaDe(n: number, registro: string[], nome: string, relogio: () => number): TarefaFatiada & { feitos: number; cancelada: boolean } {
  const t = {
    feitos: 0,
    cancelada: false,
    passo(prazo: number): boolean {
      while (t.feitos < n) {
        t.feitos++;
        registro.push(nome);
        if (t.feitos < n && relogio() >= prazo) return false;
      }
      return true;
    },
    cancelar() { t.cancelada = true; }
  };
  return t;
}

describe('agenda de fatias', () => {
  it('cada quadro trabalha só até a fatia; a tarefa continua no quadro seguinte até terminar', () => {
    const r = relogioFalso(1);
    const agenda = new AgendaFatias(r.relogio);
    agenda.fatiaMs = 5;
    const reg: string[] = [];
    agenda.agendar('a', tarefaDe(12, reg, 'a', () => agenda.agora()));
    expect(agenda.pendentes).toBe(1);
    expect(reg).toHaveLength(0); // nada roda no agendamento: só no quadro
    r.quadro();
    const primeiro = reg.length;
    expect(primeiro).toBeGreaterThan(0);
    expect(primeiro).toBeLessThan(12);
    let quadros = 1;
    while (r.quadro()) quadros++;
    expect(reg).toHaveLength(12);
    expect(quadros).toBeGreaterThan(1);
    expect(agenda.pendentes).toBe(0);
  });

  it('mesma chave cancela a anterior (zoom seguido não acumula): só a última conclui', () => {
    const r = relogioFalso(1);
    const agenda = new AgendaFatias(r.relogio);
    agenda.fatiaMs = 3;
    const reg: string[] = [];
    const t1 = tarefaDe(20, reg, '1', () => agenda.agora());
    const t2 = tarefaDe(20, reg, '2', () => agenda.agora());
    const t3 = tarefaDe(20, reg, '3', () => agenda.agora());
    agenda.agendar('canvas', t1);
    r.quadro(); // t1 começou
    agenda.agendar('canvas', t2);
    agenda.agendar('canvas', t3);
    while (r.quadro());
    expect(t1.cancelada).toBe(true);
    expect(t2.cancelada).toBe(true);
    expect(t2.feitos).toBe(0);
    expect(t3.feitos).toBe(20);
    expect(t3.cancelada).toBe(false);
    expect(agenda.pendentes).toBe(0);
  });

  it('as tarefas rodam uma por vez, na ordem; a ociosa só roda com a fila de quadro vazia', () => {
    const r = relogioFalso(1);
    const agenda = new AgendaFatias(r.relogio);
    agenda.fatiaMs = 4;
    const reg: string[] = [];
    agenda.agendarOcioso('z', tarefaDe(3, reg, 'z', () => agenda.agora()));
    agenda.agendar('a', tarefaDe(6, reg, 'a', () => agenda.agora()));
    agenda.agendar('b', tarefaDe(6, reg, 'b', () => agenda.agora()));
    r.ocioso(); // fila de quadro cheia: o ocioso cede a vez
    expect(reg).toEqual([]);
    while (r.quadro());
    expect(reg.join('')).toBe('aaaaaabbbbbb');
    while (r.ocioso());
    expect(reg.join('')).toBe('aaaaaabbbbbbzzz');
    expect(agenda.pendentesOciosas).toBe(0);
  });

  it('tarefa que lança é descartada e registrada; as outras seguem (Regra #0)', () => {
    const r = relogioFalso(1);
    const agenda = new AgendaFatias(r.relogio);
    const reg: string[] = [];
    agenda.agendar('ruim', { passo: () => { throw new Error('quebrou'); } });
    agenda.agendar('boa', tarefaDe(2, reg, 'b', () => agenda.agora()));
    while (r.quadro());
    expect(agenda.falhas).toBe(1);
    expect(String(agenda.ultimoErro)).toContain('quebrou');
    expect(reg).toEqual(['b', 'b']);
  });

  it('cancelar, concluirAgora, esvaziar e fatia inválida (NaN, 0) não travam', () => {
    const r = relogioFalso(1);
    const agenda = new AgendaFatias(r.relogio);
    agenda.fatiaMs = Number.NaN;
    const reg: string[] = [];
    const t = tarefaDe(5, reg, 'x', () => agenda.agora());
    agenda.agendar('x', t);
    agenda.cancelar('x');
    expect(t.cancelada).toBe(true);
    expect(agenda.pendentes).toBe(0);
    agenda.agendar('y', tarefaDe(50, reg, 'y', () => agenda.agora()));
    expect(agenda.concluirAgora('y')).toBe(true);
    expect(reg.filter((x) => x === 'y')).toHaveLength(50);
    expect(agenda.concluirAgora('nada')).toBe(false);
    agenda.agendar('w', tarefaDe(30, reg, 'w', () => agenda.agora()));
    agenda.agendarOcioso('v', tarefaDe(30, reg, 'v', () => agenda.agora()));
    agenda.esvaziar();
    expect(agenda.pendentes + agenda.pendentesOciosas).toBe(0);
    while (r.quadro()); // os quadros pedidos antes não acham nada (nem lançam)
  });
});

describe('aquecimento fatiado do motor (zooms vizinhos e redesenho de vista nova)', () => {
  const fs = gerar(2000);

  it('aquecer um zoom em fatias deixa a lista dele igual à fria e não troca o zoom atual da camada', () => {
    const m = motorCom(fs);
    const frio = motorCom(fs).listaDesenho(vistaEm(16));
    m.listaDesenho(vistaEm(15)); // zoom atual: 15
    m.selecionar('c', []);
    let t = 0;
    const aq = m.criarAquecimento('c', vistaEm(16), () => (t += 1));
    let passos = 0;
    while (!aq.passo(t + 1)) passos++;
    expect(passos).toBeGreaterThan(3); // fatiado de verdade
    expect(aq.feitas).toBeGreaterThan(100);
    // o zoom atual não mudou: as estatísticas e a lista do 15 continuam as dele
    expect(m.estatisticas('c')!.marcasLOD + m.estatisticas('c')!.desenhadas).toBeGreaterThan(0);
    const quente = m.listaDesenho(vistaEm(16));
    const ids = (l: ListaDesenho) => l.camadas[0].itens.map((i) => `${i.forma}:${i.id}`).sort();
    expect(ids(quente)).toEqual(ids(frio));
    const geom = (l: ListaDesenho, id: string) => Array.from(l.camadas[0].itens.find((i) => i.id === id)?.geometriaEmPx[0] ?? []);
    for (const i of quente.camadas[0].itens.slice(0, 50)) expect(geom(quente, i.id)).toEqual(geom(frio, i.id));
  });

  it('depois do aquecimento, a lista do zoom aquecido reaproveita os itens prontos (não projeta de novo)', () => {
    const m = motorCom(fs);
    m.listaDesenho(vistaEm(15));
    m.criarAquecimento('c', vistaEm(16)).passo(Number.POSITIVE_INFINITY);
    const a = m.listaDesenho(vistaEm(16)).camadas[0].itens;
    const formas = a.filter((i) => i.forma === 'poligono' || i.forma === 'linha');
    expect(formas.length).toBeGreaterThan(0);
    // os itens da lista são os mesmos objetos que o aquecimento deixou em cache (zero alocação por forma)
    const b = m.listaDesenho({ ...vistaEm(16), origemPx: { x: vistaEm(16).origemPx!.x + 3, y: vistaEm(16).origemPx!.y } }).camadas[0].itens;
    const porId = new Map(b.map((i) => [i.id, i]));
    for (const it of formas.slice(0, 50)) expect(porId.get(it.id)).toBe(it);
  });

  it('aquecer não muda o agrupador que o hit-test usa (pontoAgrupado responde pelo zoom atual)', () => {
    const pontos: Feicao[] = Array.from({ length: 40 }, (_, i) => ({
      id: `p${i}`, camadaId: 'c', propriedades: {}, geometria: { tipo: 'Point', coordenada: [CENTRO[0] + (i % 5) * 1e-5, CENTRO[1] + Math.floor(i / 5) * 1e-5] }
    }));
    const m = motorCom(pontos);
    m.listaDesenho(vistaEm(12));
    const antes = pontos.map((p) => m.pontoAgrupado('c', p.id));
    expect(antes.some(Boolean)).toBe(true);
    m.criarAquecimento('c', vistaEm(18)).passo(Number.POSITIVE_INFINITY); // no 18 nada se agrupa
    expect(pontos.map((p) => m.pontoAgrupado('c', p.id))).toEqual(antes);
  });

  it('dados que mudam no meio recomeçam a passada; camada inexistente, oculta ou vista hostil terminam sem lançar', () => {
    const m = motorCom(fs);
    m.listaDesenho(vistaEm(15));
    let t = 0;
    const aq = m.criarAquecimento('c', vistaEm(16), () => (t += 1));
    expect(aq.passo(t + 5)).toBe(false);
    const movida: Feicao = { ...fs[0], geometria: { tipo: 'Point', coordenada: [CENTRO[0], CENTRO[1]] } };
    m.aplicarDelta('c', [movida, ...fs.slice(1)], { base: fs, mudadas: [movida], removidas: [] });
    while (!aq.passo(t + 50));
    const novos = [movida, ...fs.slice(1)];
    const chaves = (mm: MotorFormas) => mm.listaDesenho(vistaEm(16)).camadas[0].itens.map((i) => `${i.forma}:${i.id}`).sort();
    expect(chaves(m)).toEqual(chaves(motorCom(novos)));
    expect(m.criarAquecimento('nada', vistaEm(16)).passo(0)).toBe(true);
    expect(m.criarAquecimento('c', { ...vistaEm(16), zoom: Number.NaN }).passo(0)).toBe(true);
    m.definirCamada({ id: 'c', zIndex: 1, opacidade: 1, visivel: false, interativo: true, estilo: { corPrimaria: '#38bdf8', espessuraLinha: 1.5 } });
    expect(m.criarAquecimento('c', vistaEm(16)).passo(0)).toBe(true);
  });

  it('a lista guardada do zoom vale para a vista: o aquecimento termina no primeiro passo', () => {
    const m = motorCom(fs.slice(0, 200));
    m.listaDesenho(vistaEm(14)); // a vista cobre a camada inteira: lista guardada
    let consultas = 0;
    const aq = m.criarAquecimento('c', vistaEm(14), () => { consultas++; return 0; });
    expect(aq.passo(1)).toBe(true);
    expect(aq.feitas).toBe(0);
    expect(consultas).toBe(0);
  });

  it('regra de versões (`soPrevias`) numa camada sem prévias não é chamada; regra genérica sempre é', () => {
    const m = motorCom(fs.slice(0, 100));
    let chamadas = 0;
    m.definirRegra(Object.assign(() => { chamadas++; return true; }, { soPrevias: true }));
    m.listaDesenho(vistaEm(16));
    expect(chamadas).toBe(0);
    m.definirRegra((f) => { chamadas++; return f.id !== 'f0'; });
    const l = m.listaDesenho(vistaEm(16));
    expect(chamadas).toBeGreaterThan(0);
    expect(l.camadas[0].itens.some((i) => i.id === 'f0')).toBe(false);
  });
});

/** Contexto falso que grava cada chamada e cada atribuição, em ordem. */
function contextoGravador() {
  const chamadas: string[] = [];
  const gravar = (nome: string) => (...a: unknown[]) => { chamadas.push(`${nome}(${a.map((x) => (typeof x === 'number' ? x.toFixed(3) : String(x))).join(',')})`); };
  const alvo: Record<string, unknown> = {};
  const ctx = new Proxy(alvo, {
    get(_, k: string) {
      if (k in alvo) return alvo[k];
      return gravar(k);
    },
    set(_, k: string, v) {
      alvo[k] = v;
      chamadas.push(`${k}=${String(v)}`);
      return true;
    }
  }) as unknown as ContextoFormas2D;
  return { ctx, chamadas };
}

describe('pintura fatiada (PintorCanvas2D.desenharFatiado)', () => {
  const fs = gerar(1500);
  const m = motorCom(fs);
  const vista = vistaEm(16);
  const lista = m.listaDesenho(vista);

  /** Sequência de chamadas que muda o bitmap (sem as atribuições de estilo repetidas na retomada). */
  const desenho = (chamadas: string[]) => chamadas.filter((c) => /^(fillRect|moveTo|lineTo|arc|closePath|fill|stroke|clearRect)\(/.test(c));

  it('em fatias deixa exatamente o mesmo desenho, na mesma ordem e com o mesmo estilo, que a pintura de uma vez', () => {
    const a = contextoGravador();
    const pa = new PintorCanvas2D({ camada: () => ({ ctx: a.ctx, largura: 1200, altura: 900, dpr: 1 }), sobreposicao: () => null });
    const estA = pa.desenhar(lista, vista);

    const b = contextoGravador();
    const pb = new PintorCanvas2D({ camada: () => ({ ctx: b.ctx, largura: 1200, altura: 900, dpr: 1 }), sobreposicao: () => null });
    let t = 0;
    const p = pb.desenharFatiado(lista, vista, {}, () => (t += 1));
    let passos = 0;
    while (!p.passo(t + 1)) {
      passos++;
      Object.assign(b.ctx, { fillStyle: '#000000', strokeStyle: '#ff0000', globalAlpha: 0.123, lineWidth: 9 }); // alguém mexeu no contexto entre as fatias
    }
    expect(passos).toBeGreaterThan(1); // fatiado (um lote de 128 por passo com o prazo vencido)
    expect(desenho(b.chamadas)).toEqual(desenho(a.chamadas));
    expect(p.estatisticas).toEqual(estA);
    expect(pb.ultima).toEqual(estA);
    // o estilo de cada traço/preenchimento é o mesmo: entre o último "=" antes de cada desenho, o mesmo valor
    const estiloAntes = (chamadas: string[]) => {
      const estado: Record<string, string> = {};
      const saida: string[] = [];
      for (const c of chamadas) {
        const igual = /^(\w+)=(.*)$/.exec(c);
        if (igual) estado[igual[1]] = igual[2];
        // só o estilo que a operação usa: o traço não lê fillStyle, o preenchimento não lê strokeStyle nem lineWidth
        else if (/^stroke\(/.test(c)) saida.push(`${c}|${estado.strokeStyle}|${estado.globalAlpha}|${estado.lineWidth}`);
        else if (/^(fill|fillRect)\(/.test(c)) saida.push(`${c}|${estado.fillStyle}|${estado.globalAlpha}`);
      }
      return saida;
    };
    expect(estiloAntes(b.chamadas)).toEqual(estiloAntes(a.chamadas));
  });

  it('prazo já vencido ainda avança (um lote por passo) e um passo depois do fim não pinta de novo', () => {
    const g = contextoGravador();
    const p = new PintorCanvas2D({ camada: () => ({ ctx: g.ctx, largura: 1200, altura: 900, dpr: 1 }), sobreposicao: () => null });
    const pintura = p.desenharFatiado(lista, vista, {}, () => 1e9);
    let n = 0;
    while (!pintura.passo(0) && n < 100000) n++;
    const total = desenho(g.chamadas).length;
    expect(total).toBeGreaterThan(0);
    expect(pintura.passo(0)).toBe(true);
    expect(desenho(g.chamadas).length).toBe(total);
  });

  it('pintor destruído no meio para de pintar e termina', () => {
    const g = contextoGravador();
    const p = new PintorCanvas2D({ camada: () => ({ ctx: g.ctx, largura: 1200, altura: 900, dpr: 1 }), sobreposicao: () => null });
    let t = 0;
    const pintura = p.desenharFatiado(lista, vista, {}, () => (t += 1));
    expect(pintura.passo(t + 1)).toBe(false);
    const n = g.chamadas.length;
    p.destruir();
    expect(pintura.passo(Number.POSITIVE_INFINITY)).toBe(true);
    expect(g.chamadas.length).toBe(n);
  });
});

describe('índice e limites sem alocação (carga de dados)', () => {
  it('limitesDaGeometria: mesmo resultado do Math.min/Math.max, inclusive NaN e vazio', () => {
    const velho = (pts: LatLonPar[]): [LatLonPar, LatLonPar] => {
      const lats = pts.map((p) => p[0]);
      const lons = pts.map((p) => p[1]);
      return [[Math.min(...lats), Math.min(...lons)], [Math.max(...lats), Math.max(...lons)]];
    };
    const casos: LatLonPar[][] = [
      [[1, 2], [3, -4], [-5, 6]],
      [[1, Number.NaN], [2, 3]],
      [[Number.NaN, 1]],
      [[0, 0]]
    ];
    for (const anel of casos) expect(limitesDaGeometria({ tipo: 'Polygon', aneis: [anel] })).toEqual(velho(anel));
    expect(limitesDaGeometria({ tipo: 'Polygon', aneis: [] })).toEqual([[Infinity, Infinity], [-Infinity, -Infinity]]);
    expect(limitesDaGeometria({ tipo: 'LineString', coordenadas: [[1, 1]], partes: [[[1, 1], [2, 2]], [[-3, 5]]] })).toEqual([[-3, 1], [2, 5]]);
    expect(limitesDaGeometria({ tipo: 'Point', coordenada: [7, 8] })).toEqual([[7, 8], [7, 8]]);
  });

  it('índice montado em lote acha o mesmo que a varredura por envelope (10 mil feições)', () => {
    const fs = gerar(10000);
    const ix = new IndiceEspacial();
    ix.construir(fs);
    const caixa = { minLat: CENTRO[0] - 0.005, maxLat: CENTRO[0] + 0.004, minLon: CENTRO[1] - 0.003, maxLon: CENTRO[1] + 0.006 };
    const esperado = fs.filter((f) => {
      const c = caixaDaFeicao(f);
      return c.minLon <= caixa.maxLon && c.maxLon >= caixa.minLon && c.minLat <= caixa.maxLat && c.maxLat >= caixa.minLat;
    }).map((f) => f.id).sort();
    expect(ix.consultar(caixa).sort()).toEqual(esperado);
    expect(esperado.length).toBeGreaterThan(100);
  });
});

// garante o tipo usado nos auxiliares (sem efeito em tempo de execução)
export type { ItemDesenho };
