import { describe, it, expect, afterEach, vi } from 'vitest';
import L from 'leaflet';
import { GerenciadorFeicoes } from '../src/components/ui-canvas-cad/cad-feicoes';
import { CanvasLayerManager } from '../src/gerencigeo-canvas/layer_manager';
import { RegraVersoes } from '../src/gerencigeo-canvas/feature_versoes';
import { lerMarcasDeBloco } from '../src/gerencigeo-canvas/blocos';
import '../src/components/ui-canvas-cad';
import { UIBus } from '../src/core/ui-bus';
import { CANAL_COMANDOS_CAD } from '../src/components/ui-canvas-cad/cad-comandos-bus';
import { itensDoInspetor, parametrosDoInspetor, validarDefinicao } from '../src/gerencigeo-canvas/blocos';
import type { Feicao, GeometriaFeicao } from '../src/gerencigeo-canvas/feature_types';

afterEach(() => { document.body.innerHTML = ''; });

function novo() {
  const el = document.createElement('div');
  Object.defineProperty(el, 'clientWidth', { value: 800 });
  Object.defineProperty(el, 'clientHeight', { value: 600 });
  document.body.appendChild(el);
  const map = L.map(el, { preferCanvas: true, center: [-23.505, -46.595], zoom: 16 });
  const lm = new CanvasLayerManager([]);
  const eventos: Array<[string, any]> = [];
  const regra = new RegraVersoes();
  const g = new GerenciadorFeicoes({ obterLayerManager: () => lm, obterMapa: () => map, regra, emitir: (e, d) => eventos.push([e, d]) });
  lm.attachMap(map, { config: {}, graphicScale: {}, onLayerAction: () => undefined, regraVersoes: regra } as never);
  const ev = (nome: string) => eventos.filter(([e]) => e === nome).map(([, d]) => d);
  return { g, lm, eventos, ev };
}

// definição genérica (nada de domínio): faixa = eixo + duas bordas em outra camada
const FAIXA = {
  nome: 'faixa', guia: 'linha',
  parametros: [{ tipo: 'linear', id: 'largura', padrao: 6, min: 1, max: 50 }],
  elementos: [
    { id: 'eixo', geometria: '@guia', nome: 'Eixo' },
    { id: 'borda', geometria: '@acao', camadaId: 'bordas', nome: 'Borda {chave}' }
  ],
  acoes: [{ tipo: 'deslocar-paralelo', de: '@guia', distancia: 'largura / 2', lados: ['esquerda', 'direita'], gera: 'borda' }]
};
const LINHA: GeometriaFeicao = { tipo: 'LineString', coordenadas: [[-23.5, -46.6], [-23.5, -46.598]] };
const ids = (g: GerenciadorFeicoes, c: string) => g.obterFeicoes(c).map((f) => f.id).sort();

function comBloco(extra: Record<string, unknown> = {}) {
  const t = novo();
  expect(t.g.registrarBloco({ ...FAIXA, ...extra }).ok).toBe(true);
  const r = t.g.inserirBloco('faixa', { camadaId: 'vias', guia: LINHA, grupoId: 'g1', parametros: { largura: 8 } });
  if (!r.ok) throw new Error(r.detalhe);
  t.eventos.length = 0;
  return { ...t, r };
}

describe('blocos no canvas: inserir', () => {
  it('grava mestre e membros em camadas diferentes, com um só aposDados e um só evento de bloco', () => {
    const t = novo();
    t.g.registrarBloco(FAIXA);
    const apos = vi.spyOn(t.g as unknown as { aposDados: () => void }, 'aposDados');
    const r = t.g.inserirBloco('faixa', { camadaId: 'vias', guia: LINHA, grupoId: 'g1' });
    expect(r.ok).toBe(true);
    expect(ids(t.g, 'vias')).toEqual(['g1', 'g1:eixo:1']);
    expect(ids(t.g, 'bordas')).toEqual(['g1:borda:direita', 'g1:borda:esquerda']);
    expect(apos).toHaveBeenCalledTimes(1);
    expect(t.ev('cad-bloco-inserido')).toHaveLength(1);
    expect(t.eventos.filter(([e]) => e.startsWith('cad-feicao-'))).toHaveLength(0);
  });

  it('recusa definição não registrada, grupo repetido e guia inválida, sem lançar e sem gravar', () => {
    const t = novo();
    expect(t.g.inserirBloco('nada', { camadaId: 'vias', guia: LINHA })).toMatchObject({ ok: false, motivo: 'definicao-ausente' });
    t.g.registrarBloco(FAIXA);
    expect(t.g.inserirBloco('faixa', { camadaId: 'vias', guia: { tipo: 'Point', coordenada: [0, 1] } as never })).toMatchObject({ ok: false, motivo: 'guia-invalida' });
    t.g.inserirBloco('faixa', { camadaId: 'vias', guia: LINHA, grupoId: 'g1' });
    expect(t.g.inserirBloco('faixa', { camadaId: 'vias', guia: LINHA, grupoId: 'g1' }).ok).toBe(false);
    expect(t.ev('cad-bloco-erro').length).toBe(3);
    expect(ids(t.g, 'vias')).toEqual(['g1', 'g1:eixo:1']);
  });

  it('registrar definição inválida devolve os erros', () => {
    const t = novo();
    const r = t.g.registrarBloco({ nome: 'x', acoes: [{ tipo: 'voar' }] });
    expect(r.ok).toBe(false);
    expect(r.erros.length).toBeGreaterThan(0);
    expect(t.g.listarBlocos()).toHaveLength(0);
  });
});

describe('blocos no canvas: seleção', () => {
  it('selecionar um membro seleciona o bloco inteiro (todas as camadas)', () => {
    const t = comBloco();
    t.g.selecionarFeicoes([{ camadaId: 'bordas', id: 'g1:borda:esquerda' }]);
    expect(t.g.obterFeicoesSelecionadas().map((f) => f.id).sort()).toEqual(['g1', 'g1:borda:direita', 'g1:borda:esquerda', 'g1:eixo:1']);
    expect(t.ev('cad-selecao')).toHaveLength(1);
  });

  it('política de seleção "membro" seleciona só o clicado', () => {
    const t = comBloco({ politicas: { selecao: 'membro' } });
    t.g.selecionarFeicoes([{ camadaId: 'bordas', id: 'g1:borda:esquerda' }]);
    expect(t.g.obterFeicoesSelecionadas()).toHaveLength(1);
  });

  it('subtrair um membro tira o bloco inteiro da seleção', () => {
    const t = comBloco();
    t.g.selecionarFeicoes([{ camadaId: 'vias', id: 'g1' }]);
    t.g.alternarSelecaoFeicao({ camadaId: 'bordas', id: 'g1:borda:direita' });
    expect(t.g.obterFeicoesSelecionadas()).toHaveLength(0);
  });
});

describe('blocos no canvas: exclusão', () => {
  it('remover o mestre leva os membros de todas as camadas', () => {
    const t = comBloco();
    expect(t.g.removerFeicao('vias', 'g1')).toBe(true);
    expect(ids(t.g, 'vias')).toEqual([]);
    expect(ids(t.g, 'bordas')).toEqual([]);
    expect(t.ev('cad-bloco-removido')).toHaveLength(1);
  });

  it('remover um membro isolado é recusado (política padrão) e nada muda', () => {
    const t = comBloco();
    const r = t.g.aplicarLote('bordas', { remover: ['g1:borda:esquerda'] });
    expect(r.removidas).toBe(0);
    expect(r.recusadas).toEqual(['g1:borda:esquerda']);
    expect(ids(t.g, 'bordas')).toHaveLength(2);
  });

  it('com exclusaoMembro "permitir", o membro sai e o resto fica', () => {
    const t = comBloco({ politicas: { exclusaoMembro: 'permitir' } });
    expect(t.g.removerFeicao('bordas', 'g1:borda:esquerda')).toBe(true);
    expect(ids(t.g, 'bordas')).toEqual(['g1:borda:direita']);
  });

  it('membro bloqueado sobrevive à exclusão do mestre como feição comum', () => {
    const t = comBloco();
    t.g.atualizarFeicao('vias', 'g1:eixo:1', { bloqueada: true });
    t.g.removerFeicao('vias', 'g1');
    const sobrou = t.g.obterFeicoes('vias');
    expect(sobrou.map((f) => f.id)).toEqual(['g1:eixo:1']);
    expect(lerMarcasDeBloco(sobrou[0])).toBeNull();
    expect(ids(t.g, 'bordas')).toEqual([]);
  });
});

describe('blocos no canvas: regeração', () => {
  it('editar parâmetro regera só o que mudou, num evento, preservando edição do usuário', () => {
    const t = comBloco();
    t.g.atualizarFeicao('bordas', 'g1:borda:esquerda', { propriedades: { dono: 'Maria' }, estilo: { corTraco: '#ff0000' } });
    t.eventos.length = 0;
    const antes = t.g.obterFeicoes('bordas').find((f) => f.id === 'g1:borda:esquerda')!.geometria;
    const r = t.g.editarBloco('g1', { parametros: { largura: 20 } });
    expect(r.ok).toBe(true);
    const esq = t.g.obterFeicoes('bordas').find((f) => f.id === 'g1:borda:esquerda')!;
    expect(esq.geometria).not.toEqual(antes);
    expect(esq.propriedades.dono).toBe('Maria');
    expect(esq.estilo?.corTraco).toBe('#ff0000');
    expect(t.ev('cad-bloco-regerado')).toHaveLength(1);
    expect(t.eventos.filter(([e]) => e.startsWith('cad-feicao-'))).toHaveLength(0);
    expect(lerMarcasDeBloco(t.g.obterFeicoes('vias').find((f) => f.id === 'g1')!)!.params).toEqual({ largura: 20 });
  });

  it('editar o mestre por fora (atualizarFeicao ou vértices) regera os membros', () => {
    const t = comBloco();
    const antes = JSON.stringify(t.g.obterFeicoes('bordas'));
    t.g.atualizarFeicao('vias', 'g1', { geometria: { tipo: 'LineString', coordenadas: [[-23.5, -46.6], [-23.5, -46.597]] } });
    expect(JSON.stringify(t.g.obterFeicoes('bordas'))).not.toBe(antes);
    expect(t.ev('cad-bloco-regerado')).toHaveLength(1);
  });

  it('renomear o mestre não regera nada', () => {
    const t = comBloco();
    t.g.atualizarFeicao('vias', 'g1', { propriedades: { nome: 'Rua X' } });
    expect(t.ev('cad-bloco-regerado')).toHaveLength(0);
  });

  it('mover desloca a guia e os membros acompanham', () => {
    const t = comBloco();
    const antes = (t.g.obterFeicoes('vias').find((f) => f.id === 'g1')!.geometria as { coordenadas: number[][] }).coordenadas[0];
    expect(t.g.moverBloco('g1', 0, 100).ok).toBe(true);
    const depois = (t.g.obterFeicoes('vias').find((f) => f.id === 'g1')!.geometria as { coordenadas: number[][] }).coordenadas[0];
    expect(depois[0]).toBeGreaterThan(antes[0]);
    const borda = (t.g.obterFeicoes('bordas')[0].geometria as { coordenadas: number[][] }).coordenadas[0];
    expect(borda[0]).toBeGreaterThan(antes[0] + 0.0005);
  });

  it('bloquear o mestre bloqueia os membros', () => {
    const t = comBloco();
    t.g.atualizarFeicao('vias', 'g1', { bloqueada: true });
    expect(t.g.obterFeicoes('bordas').every((f) => f.bloqueada)).toBe(true);
    t.g.atualizarFeicao('vias', 'g1', { bloqueada: false });
    expect(t.g.obterFeicoes('bordas').some((f) => f.bloqueada)).toBe(false);
  });

  it('erro na avaliação deixa o bloco como está e avisa', () => {
    const t = comBloco();
    const antes = JSON.stringify(t.g.obterFeicoes('bordas'));
    const r = t.g.editarBloco('g1', { guia: { tipo: 'LineString', coordenadas: [[NaN, 0], [1, 1]] } as never });
    expect(r.ok).toBe(false);
    expect(JSON.stringify(t.g.obterFeicoes('bordas'))).toBe(antes);
    expect(t.ev('cad-bloco-erro')).toHaveLength(1);
  });

  it('bloco desconhecido ou definição removida do registro: erro estruturado', () => {
    const t = comBloco();
    expect(t.g.editarBloco('nao-existe', {})).toMatchObject({ ok: false, motivo: 'bloco-desconhecido' });
    expect(t.g.explodirBloco(undefined as never)).toMatchObject({ ok: false });
  });
});

describe('blocos no canvas: explodir, desfazer e duplicar', () => {
  it('explodir solta todas as feições (sem marcas) e a regeração deixa de existir', () => {
    const t = comBloco();
    expect(t.g.explodirBloco('g1').ok).toBe(true);
    for (const f of [...t.g.obterFeicoes('vias'), ...t.g.obterFeicoes('bordas')]) expect(lerMarcasDeBloco(f)).toBeNull();
    expect(t.g.obterBloco('g1')).toBeNull();
    expect(t.ev('cad-bloco-explodido')).toHaveLength(1);
    expect(ids(t.g, 'bordas')).toHaveLength(2);
  });

  it('definição com permitirExplodir=false recusa', () => {
    const t = comBloco({ comportamento: { permitirExplodir: false } });
    expect(t.g.explodirBloco('g1')).toMatchObject({ ok: false, motivo: 'explodir-proibido' });
  });

  it('o patch inverso desfaz uma regeração e uma inserção', () => {
    const t = comBloco();
    const estado = () => JSON.stringify([t.g.obterFeicoes('vias'), t.g.obterFeicoes('bordas')]);
    const antes = estado();
    const r = t.g.editarBloco('g1', { parametros: { largura: 30 } });
    if (!r.ok) throw new Error('falhou');
    expect(estado()).not.toBe(antes);
    expect(t.g.desfazerBloco(r.inverso)).not.toBeNull();
    expect(estado()).toBe(antes);

    const nova = t.g.inserirBloco('faixa', { camadaId: 'vias', guia: LINHA, grupoId: 'g2' });
    if (!nova.ok) throw new Error('falhou');
    expect(ids(t.g, 'bordas')).toHaveLength(4);
    t.g.desfazerBloco(nova.inverso);
    expect(estado()).toBe(antes);
  });

  it('patch inválido não lança', () => {
    const t = comBloco();
    expect(t.g.desfazerBloco(null as never)).toBeNull();
    expect(() => t.g.desfazerBloco({ camadas: { x: null } } as never)).not.toThrow();
  });

  it('duplicar o mestre duplica o bloco inteiro num grupo novo; duplicar um membro dá feição comum', () => {
    const t = comBloco();
    const c = t.g.duplicarFeicao('vias', 'g1', { norteM: 50 });
    expect(c).not.toBeNull();
    const novoGrupo = lerMarcasDeBloco(c!)!.grupoId;
    expect(novoGrupo).not.toBe('g1');
    expect(ids(t.g, 'bordas')).toHaveLength(4);
    const copia = t.g.duplicarFeicao('bordas', 'g1:borda:esquerda', { lesteM: 5 });
    expect(copia).not.toBeNull();
    expect(lerMarcasDeBloco(copia!)).toBeNull();
    expect(t.g.obterBloco('g1')!.membros).toHaveLength(3); // o grupo original não ganhou intruso
  });

  it('buffer de um membro não herda as marcas', () => {
    const t = comBloco();
    const b = t.g.gerarBuffer('vias', 'g1:eixo:1', 3);
    expect(b).not.toBeNull();
    expect(lerMarcasDeBloco(b!)).toBeNull();
  });
});

describe('blocos no canvas: edição de vértices', () => {
  it('membro não abre edição de vértices (motivo membro-de-bloco)', () => {
    const t = comBloco();
    expect(t.g.iniciarEdicao('bordas', 'g1:borda:esquerda')).toMatchObject({ ok: false, motivo: 'membro-de-bloco' });
    expect(t.ev('cad-edicao-recusada')).toHaveLength(1);
  });

  it('o mestre continua editável', () => {
    const t = comBloco();
    expect(t.g.iniciarEdicao('vias', 'g1').ok).toBe(true);
    t.g.pararEdicao();
  });
});

describe('blocos no canvas: prévia do mestre arrastado', () => {
  it('prevê os membros existentes com a guia nova sem gravar nada', () => {
    const t = comBloco();
    const antes = JSON.stringify([t.g.obterFeicoes('vias'), t.g.obterFeicoes('bordas')]);
    const apos = vi.spyOn(t.g as unknown as { aposDados: () => void }, 'aposDados');
    const mestre = t.g.obterFeicoes('vias').find((f) => f.id === 'g1')!;
    const n = t.g.previsualizarBloco({ ...mestre, geometria: { tipo: 'LineString', coordenadas: [[-23.5, -46.6], [-23.49, -46.598]] } });
    expect(n).toBe(3);
    expect(JSON.stringify([t.g.obterFeicoes('vias'), t.g.obterFeicoes('bordas')])).toBe(antes);
    expect(apos).not.toHaveBeenCalled();
    expect(t.eventos).toHaveLength(0);
  });

  it('feição comum, bloco sem definição e entrada hostil não lançam e devolvem 0', () => {
    const t = comBloco();
    expect(t.g.previsualizarBloco({ id: 'x', camadaId: 'vias', geometria: LINHA, propriedades: {} } as Feicao)).toBe(0);
    expect(() => t.g.previsualizarBloco(null as never)).not.toThrow();
  });
});

describe('blocos no canvas: dados antigos', () => {
  it('definirFeicoes com um bloco legado (sem chave nem versão) mantém o bloco e regera na primeira edição, sem apagar dados do app', () => {
    const t = novo();
    t.g.registrarBloco(FAIXA);
    t.g.definirFeicoes('vias', [
      { id: 'm', geometria: LINHA, propriedades: { grupo_id: 'g', grupo_tipo: 'faixa', grupo_papel: 'mestre', grupo_params: '{"largura":6}' } },
      { id: 'a', geometria: LINHA, propriedades: { grupo_id: 'g', grupo_tipo: 'faixa', grupo_papel: 'eixo', nome: 'Eixo manual', dono: 'Joana' } }
    ]);
    t.g.definirFeicoes('bordas', [
      { id: 'b1', geometria: LINHA, propriedades: { grupo_id: 'g', grupo_tipo: 'faixa', grupo_papel: 'borda', nome: 'B1 manual' } },
      { id: 'b2', geometria: LINHA, propriedades: { grupo_id: 'g', grupo_tipo: 'faixa', grupo_papel: 'borda', nome_auto: true, nome: 'auto' } }
    ]);
    expect(t.g.obterBloco('g')!.membros).toHaveLength(3);
    const r = t.g.editarBloco('g', { parametros: { largura: 10 } });
    expect(r.ok).toBe(true);
    const por = new Map([...t.g.obterFeicoes('vias'), ...t.g.obterFeicoes('bordas')].map((f) => [f.id, f]));
    expect(por.get('a')!.propriedades.dono).toBe('Joana');
    expect(por.get('a')!.propriedades.nome).toBe('Eixo manual');
    expect(por.get('b1')!.propriedades.nome).toBe('B1 manual');
    // legado casa por ordem: b1 é a 1ª (esquerda), b2 a 2ª (direita), e o nome automático é trocado
    expect(por.get('b2')!.propriedades.nome).toBe('Borda direita');
    expect(lerMarcasDeBloco(por.get('m') as Feicao)!.legado).toBe(false);
  });

  it('com as marcas no desenho mas sem a definição registrada, nada é regerado nem lançado', () => {
    const t = novo();
    t.g.definirFeicoes('vias', [{ id: 'm', geometria: LINHA, propriedades: { grupo_id: 'g', grupo_tipo: 'sumida', grupo_papel: 'mestre' } }]);
    expect(() => t.g.atualizarFeicao('vias', 'm', { geometria: { tipo: 'LineString', coordenadas: [[-23.5, -46.6], [-23.4, -46.6]] } })).not.toThrow();
    expect(t.g.editarBloco('g', {})).toMatchObject({ ok: false, motivo: 'definicao-ausente' });
    expect(t.g.removerFeicao('vias', 'm')).toBe(true);
  });
});

describe('blocos no canvas: marcas sem definição registrada (legado do app)', () => {
  it('seguem como feições comuns: seleção individual, edição, exclusão de um membro e do mestre sem cascata', () => {
    const t = novo();
    const marca = (papel: string) => ({ grupo_id: 'L', grupo_tipo: 'rua-do-app', grupo_papel: papel });
    t.g.definirFeicoes('c', [
      { id: 'm', geometria: LINHA, propriedades: marca('mestre') },
      { id: 'a', geometria: LINHA, propriedades: marca('pista') },
      { id: 'b', geometria: LINHA, propriedades: marca('calcada') }
    ]);
    t.g.selecionarFeicoes([{ camadaId: 'c', id: 'a' }]);
    expect(t.g.obterFeicoesSelecionadas().map((f) => f.id)).toEqual(['a']);
    expect(t.g.iniciarEdicao('c', 'a').ok).toBe(true);
    t.g.pararEdicao();
    expect(t.g.removerFeicao('c', 'a')).toBe(true);
    expect(t.g.removerFeicao('c', 'm')).toBe(true);
    expect(t.g.obterFeicoes('c').map((f) => f.id)).toEqual(['b']); // sem cascata: o app é quem gerencia esse legado
    expect(t.ev('cad-bloco-removido')).toHaveLength(0);
  });
});

describe('blocos no canvas: índice de grupos', () => {
  it('feições comuns não pagam o índice: remover e selecionar não reindexam o desenho', () => {
    const t = novo();
    t.g.definirFeicoes('c', Array.from({ length: 50 }, (_, i) => ({ id: `p${i}`, geometria: { tipo: 'Point', coordenada: [-23.5 + i * 1e-4, -46.6] } })));
    const todas = vi.spyOn((t.g as unknown as { repositorio: { todas: () => unknown } }).repositorio, 'todas');
    t.g.removerFeicao('c', 'p0');
    t.g.selecionarFeicoes([{ camadaId: 'c', id: 'p1' }]);
    t.g.atualizarFeicao('c', 'p2', { propriedades: { x: 1 } });
    expect(todas).not.toHaveBeenCalled();
  });

  it('dados trocados por fora do repositório não deixam o índice velho', () => {
    const t = comBloco();
    expect(t.g.obterBloco('g1')!.membros).toHaveLength(3);
    t.lm.setLayerData('bordas', { feicoes: [] }); // camada esvaziada direto no gerenciador de camadas
    expect(t.g.obterBloco('g1')!.membros).toHaveLength(1);
  });
});

describe('blocos no canvas: desempenho', () => {
  it('bloco de 1000 membros insere e regera dentro do orçamento', () => {
    const t = novo();
    t.g.registrarBloco({
      nome: 'cerca', guia: 'linha', parametros: [{ tipo: 'linear', id: 'vao', padrao: 1, min: 0.5 }],
      elementos: [{ id: 'poste', geometria: { tipo: 'Circle', centro: [0, 0], raioMetros: 0.1 } }],
      acoes: [{ tipo: 'matriz', elemento: 'poste', modo: 'ao-longo-da-guia', passo: 'vao' }]
    });
    const guia = { tipo: 'LineString', coordenadas: [[-23.5, -46.6], [-23.5, -46.59]] } as never; // ~1 km
    const t0 = performance.now();
    const r = t.g.inserirBloco('cerca', { camadaId: 'c', guia, grupoId: 'cerca1' });
    expect(r.ok).toBe(true);
    expect(t.g.obterFeicoes('c').length).toBeGreaterThan(900);
    const t1 = performance.now();
    t.g.editarBloco('cerca1', { parametros: { vao: 1.2 } });
    expect(performance.now() - t0).toBeLessThan(3000);
    expect(performance.now() - t1).toBeLessThan(1500);
  });
});

describe('blocos: comandos pelo ui-bus (cad:comando)', () => {
  function elemento(id: string) {
    const el = document.createElement('ui-canvas-cad') as HTMLElement & { registrarBloco: (d: unknown) => { ok: boolean }; obterBloco: (g: string) => unknown };
    el.id = id;
    document.body.appendChild(el);
    return el;
  }

  it('executa comandos da lista no alvo certo e recusa o resto', () => {
    const a = elemento('cad-a');
    const b = elemento('cad-b');
    const recusas: unknown[] = [];
    a.addEventListener('cad-comando-recusado', (e) => recusas.push((e as CustomEvent).detail));
    UIBus.emit(CANAL_COMANDOS_CAD, { alvo: 'cad-a', comando: 'registrarBloco', args: [FAIXA] });
    expect(a.registrarBloco({ ...FAIXA, versao: 1 }).ok).toBe(true); // já registrado: mesma versão substitui
    UIBus.emit(CANAL_COMANDOS_CAD, { alvo: 'cad-a', comando: 'inserirBloco', args: ['faixa', { camadaId: 'vias', guia: LINHA, grupoId: 'viaBus' }] });
    expect(a.obterBloco('viaBus')).not.toBeNull();
    expect(b.obterBloco('viaBus')).toBeNull(); // o outro canvas não obedeceu
    UIBus.emit(CANAL_COMANDOS_CAD, { alvo: 'cad-a', comando: 'destruir', args: [] });
    UIBus.emit(CANAL_COMANDOS_CAD, { alvo: 'cad-a', comando: 'constructor', args: [] });
    UIBus.emit(CANAL_COMANDOS_CAD, null);
    expect(recusas).toHaveLength(2);
    a.remove();
    b.remove();
    // desconectado: não ouve mais
    UIBus.emit(CANAL_COMANDOS_CAD, { comando: 'destruir' });
    expect(recusas).toHaveLength(2);
  });
});

describe('blocos: inspetor (mapper puro)', () => {
  const def = validarDefinicao({
    nome: 'x', guia: 'ponto',
    parametros: [
      { tipo: 'linear', id: 'largura', rotulo: 'Largura', padrao: 6, min: 1, max: 20 },
      { tipo: 'linear', id: 'meia', padrao: 3, formula: 'largura / 2' },
      { tipo: 'rotacao', id: 'giro', padrao: 0 },
      { tipo: 'inverter', id: 'inv', padrao: false },
      { tipo: 'consulta', id: 'modelo', padrao: 'a' }
    ],
    tabela: [{ id: 'a', rotulo: 'Modelo A', valores: { largura: 4 } }, { id: 'b', valores: { largura: 9 } }],
    elementos: [], acoes: []
  }).definicao!;

  it('gera um item por parâmetro, com limites, unidade, fórmula somente leitura e opções da tabela', () => {
    const itens = itensDoInspetor(def, { modelo: 'b' });
    expect(itens.map((i) => i.id)).toEqual(['bloco.param.largura', 'bloco.param.meia', 'bloco.param.giro', 'bloco.param.inv', 'bloco.param.modelo']);
    expect(itens[0]).toMatchObject({ rotulo: 'Largura', tipo: 'numero', valor: 9, min: 1, max: 20, unidade: 'm' });
    expect(itens[1]).toMatchObject({ somenteLeitura: true, valor: 4.5 });
    expect(itens[3].tipo).toBe('booleano');
    expect(itens[4]).toMatchObject({ tipo: 'selecao', opcoes: [{ id: 'a', rotulo: 'Modelo A' }, { id: 'b', rotulo: 'b' }] });
  });

  it('volta só o que é do bloco e é válido; ignora o resto e entradas hostis', () => {
    expect(parametrosDoInspetor(def, { 'bloco.param.largura': 12, 'bloco.param.inexistente': 1, 'outra.coisa': 3, 'bloco.param.inv': true, 'bloco.param.giro': NaN }))
      .toEqual({ largura: 12, inv: true });
    for (const x of [null, undefined, 'x', 3, []]) expect(parametrosDoInspetor(def, x)).toEqual({});
    expect(itensDoInspetor(def, null)).toHaveLength(5);
  });
});
