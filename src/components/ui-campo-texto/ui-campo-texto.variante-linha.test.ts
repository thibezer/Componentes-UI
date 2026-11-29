import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const ler = (arq: string) => fs.readFileSync(path.resolve(__dirname, arq), 'utf-8');

describe('variante="linha" (apenas linha inferior, sem preenchimento)', () => {
  it.each([
    ['../ui-campo-texto/ui-campo-texto.css', '.ui-campo-texto__wrapper'],
    ['../ui-area-texto/ui-area-texto.css', '.ui-area-texto__wrapper'],
  ])('%s remove fundo e bordas laterais e mantém só a borda inferior', (arq, wrapper) => {
    const css = ler(arq);
    for (const nome of ['linha', 'sublinhado', 'underline']) {
      expect(css).toContain(`:host([variante="${nome}"]) ${wrapper}`);
    }
    const bloco = css.slice(css.indexOf(`:host([variante="linha"]) ${wrapper},`));
    expect(bloco).toContain('background: transparent !important;');
    expect(bloco).toContain('border: none;');
    expect(bloco).toContain('border-bottom: 1px solid');
    expect(bloco).toContain('border-radius: 0;');
  });
});
