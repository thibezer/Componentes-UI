/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(__dirname, '../src');
const arquivos = (readdirSync(raiz, { recursive: true }) as string[]).filter((a) => a.endsWith('.css'));

describe('Degradê e contorno', () => {
  it('todo fundo com degradê pinta também sob a borda (sem repetir a cor oposta no contorno)', () => {
    const faltando: string[] = [];
    for (const arquivo of arquivos) {
      const linhas = readFileSync(join(raiz, arquivo), 'utf8').split(/\r?\n/);
      linhas.forEach((linha, i) => {
        if (!linha.includes('background: var(--ui-degrade-interno')) return;
        if (!linhas[i + 1]?.includes('background-origin: border-box;')) faltando.push(`${arquivo}:${i + 1}`);
      });
    }
    expect(faltando).toEqual([]);
  });

  it('a seta de grupo da paleta recua conforme o raio do botão (não escapa do botão redondo)', () => {
    const css = readFileSync(join(raiz, 'components/ui-barra-ferramentas/ui-paleta-ferramentas.css'), 'utf8');
    const regra = css.match(/\.ui-ferr-btn--grupo::after \{[^}]*\}/)?.[0] ?? '';
    expect(regra).toContain('--ui-paleta-btn-raio');
  });
});

describe('CSS dos componentes', () => {
  it('nenhum arquivo fica com seletor solto (quebra o build, e os testes de DOM não percebem)', () => {
    const quebrados = arquivos.filter((a) => /,\s*\}/.test(readFileSync(join(raiz, a), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')));
    expect(quebrados).toEqual([]);
  });
});
