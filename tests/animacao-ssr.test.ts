// @vitest-environment node
import { describe, it, expect } from 'vitest';

/* SSR (Camada D): importar o sistema de animação em Node, sem DOM, não pode lançar; as funções degradam sem efeito. */
describe('sistema de animação em SSR (Node sem DOM)', () => {
  it('importa o entrypoint, o core e o componente sem ReferenceError', async () => {
    const anim = await import('../src/animacao');
    await import('../src/core/animacao');
    await import('../src/components/ui-animar');
    expect(typeof anim.animar).toBe('function');
    expect(anim.listarPresets()).toContain('fade');
  });

  it('animar/escalonar/sequencia/movimentoReduzido não lançam sem DOM', async () => {
    const { animar, escalonar, sequencia, movimentoReduzido, resolverDuracao, cancelarAnimacao } = await import('../src/animacao');
    expect(await animar(null, 'fade').terminada).toBe(false);
    expect(await escalonar(null, 'fade').terminada).toBe(false);
    expect(await sequencia([]).terminada).toBe(true);
    expect(movimentoReduzido()).toBe(false);
    expect(resolverDuracao(null, 'rapida')).toBe(150);
    expect(() => cancelarAnimacao(null)).not.toThrow();
  });
});
