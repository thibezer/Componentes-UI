import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const SRC = path.resolve(__dirname, '../src');
const ler = (p: string) => fs.readFileSync(path.join(SRC, p), 'utf-8').replace(/\r\n/g, '\n');

describe('tema de medidas: tabela e ribbon seguem data-densidade', () => {
  const spacing = ler('tokens/spacing.css');
  const bloco = (d: string) => {
    const i = spacing.indexOf(`[data-densidade="${d}"]`);
    return spacing.slice(spacing.indexOf('{', i), spacing.indexOf('}', i));
  };

  it.each([['compacta', '4px 8px'], ['padrao', '10px 16px'], ['confortavel', '16px 20px']])(
    'preset %s define o respiro da tabela (%s)', (d, v) => {
      expect(bloco(d)).toContain(`--ui-tabela-padding-normal: ${v}`);
    });

  it('o ribbon deriva a altura dos botões pequenos de --ui-altura-sm, sem px fixo', () => {
    for (const arq of ['ui-ribbon.css', 'ferramentas-comum.css']) {
      const css = ler(`components/ui-barra-ferramentas/${arq}`);
      expect(css, arq).toContain('--ui-altura-sm');
    }
    const ribbon = ler('components/ui-barra-ferramentas/ui-ribbon.css');
    const pequeno = ribbon.slice(ribbon.indexOf('.ui-ferr-btn--pequeno {'));
    expect(pequeno.slice(0, pequeno.indexOf('}'))).not.toMatch(/height:\s*24px/);
  });

  it('o padrão (sem data-densidade) continua 24px: sm 26 - 2', () => {
    expect(spacing).toContain('--ui-altura-sm: 26px');
  });
});
