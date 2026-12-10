// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { solicitarTexto } from '../src/components/ui-modal/modal-solicitar-texto';

describe('solicitarTexto sem document (SSR)', () => {
  it('resolve null', async () => {
    expect(await solicitarTexto({ titulo: 'T', rotuloConfirmar: 'Salvar' })).toBeNull();
  });
});
