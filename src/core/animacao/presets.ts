import type { ContextoPreset, DefinicaoPreset } from './tipos';

/**
 * Presets embutidos. Funções puras que devolvem keyframes; só animam `transform`/`opacity` (compositor),
 * exceto `colapsar`/`expandir`, que animam `height` com a medida real do elemento.
 */

const sair = (quadros: DefinicaoPreset['quadros']): DefinicaoPreset => ({ quadros, duracao: 'rapida', easing: 'saida', manter: true });
const entrar = (quadros: DefinicaoPreset['quadros']): DefinicaoPreset => ({ quadros, duracao: 'normal', easing: 'entrada' });

const deslocar = (x: number, y: number): Keyframe[] => [
  { opacity: 0, transform: `translate(${x}px, ${y}px)` },
  { opacity: 1, transform: 'translate(0, 0)' },
];

const PRESETS: Record<string, DefinicaoPreset> = {
  'fade': entrar(() => [{ opacity: 0 }, { opacity: 1 }]),
  'fade-sair': sair(() => [{ opacity: 1 }, { opacity: 0 }]),
  'slide-cima': entrar(({ distancia }) => deslocar(0, distancia)),
  'slide-baixo': entrar(({ distancia }) => deslocar(0, -distancia)),
  'slide-esquerda': entrar(({ distancia }) => deslocar(distancia, 0)),
  'slide-direita': entrar(({ distancia }) => deslocar(-distancia, 0)),
  'slide-cima-sair': sair(({ distancia }) => [
    { opacity: 1, transform: 'translate(0, 0)' },
    { opacity: 0, transform: `translate(0, ${-distancia}px)` },
  ]),
  'escala': entrar(() => [
    { opacity: 0, transform: 'scale(0.92)' },
    { opacity: 1, transform: 'scale(1)' },
  ]),
  'escala-sair': sair(() => [
    { opacity: 1, transform: 'scale(1)' },
    { opacity: 0, transform: 'scale(0.92)' },
  ]),
  'colapsar': {
    medeTamanho: true, manter: true, duracao: 'normal', easing: 'padrao',
    quadros: ({ altura }: ContextoPreset) => [{ height: `${altura}px`, opacity: 1 }, { height: '0px', opacity: 0 }],
  },
  'expandir': {
    medeTamanho: true, duracao: 'normal', easing: 'padrao',
    quadros: ({ altura }: ContextoPreset) => [{ height: '0px', opacity: 0 }, { height: `${altura}px`, opacity: 1 }],
  },
  'tremer': {
    duracao: 'lenta', easing: 'linear',
    quadros: ({ distancia }: ContextoPreset) => {
      const d = distancia / 2;
      return [0, 1, 2, 3, 4].map((i) => ({ transform: `translateX(${i === 0 || i === 4 ? 0 : i % 2 ? -d : d}px)` }));
    },
  },
  'pulsar': {
    duracao: 'lenta', easing: 'padrao',
    quadros: () => [{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }],
  },
};

const registro = new Map<string, DefinicaoPreset>(Object.entries(PRESETS));

/** Registra (ou substitui) um preset do aplicativo. Nomes vazios ou definições inválidas são ignorados (devolve false). */
export function registrarPreset(nome: string, definicao: DefinicaoPreset): boolean {
  if (typeof nome !== 'string' || !nome.trim() || !definicao || typeof definicao.quadros !== 'function') return false;
  registro.set(nome.trim(), definicao);
  return true;
}

export function obterPreset(nome: string): DefinicaoPreset | undefined {
  return registro.get(nome);
}

export function listarPresets(): string[] {
  return [...registro.keys()];
}
