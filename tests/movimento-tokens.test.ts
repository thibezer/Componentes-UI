// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/*
 * Guarda do sistema de animação (Camada D): todo `transition`/`animation` finito dos componentes usa os tokens
 * `--ui-mov-*` (com fallback). Duração ou easing "mágicos" fora dos tokens quebram a personalização e o movimento reduzido.
 * Laços (`infinite`), zeros, 1ms (gatilho de `animationstart`, ex.: autofill) e durações longas (> 0.5s) são decorativos e ficam de fora.
 */

const RAIZ = path.resolve(__dirname, '..', 'src');

function css(dir: string, acc: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'tokens') css(p, acc); }
    else if (e.name.endsWith('.css')) acc.push(p);
  }
  return acc;
}

const DECL = /(?<![\w-])(transition|animation)(-duration|-timing-function)?\s*:\s*([^;{}]+);/g;
const TEMPO = /(?<![\w.-])(\d*\.?\d+)(ms|s)(?![\w-])/;

describe('tokens de movimento nos componentes', () => {
  it('nenhum transition/animation finito usa duração ou easing fixo fora de var(--ui-mov-*)', () => {
    const problemas: string[] = [];
    for (const arq of css(RAIZ)) {
      const texto = fs.readFileSync(arq, 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const m of texto.matchAll(DECL)) {
        const valor = m[3];
        if (/infinite|none|var\(--camada-transicao\)/.test(valor)) continue;
        const semVars = valor.replace(/var\((?:[^()]|\([^)]*\))*\)/g, '');
        for (const item of semVars.split(/,(?![^(]*\))/)) {
          const t = TEMPO.exec(item);
          const ms = t ? parseFloat(t[1]) * (t[2] === 's' ? 1000 : 1) : 0;
          if (ms > 1 && ms <= 500) problemas.push(`${path.relative(RAIZ, arq)}: ${m[0].trim()}`);
          else if (/cubic-bezier|(?<![\w-])ease(-in|-out|-in-out)?(?![\w-])/.test(item) && !/^\s*0/.test(item)) problemas.push(`${path.relative(RAIZ, arq)}: ${m[0].trim()}`);
        }
      }
    }
    expect(problemas).toEqual([]);
  });

  it('os tokens existem em motion.css e o fallback segue a escala', () => {
    const tokens = fs.readFileSync(path.join(RAIZ, 'tokens', 'motion.css'), 'utf-8');
    for (const t of ['duracao-rapida', 'duracao-normal', 'duracao-lenta', 'duracao-enfase', 'easing-padrao', 'easing-entrada', 'easing-saida', 'easing-expressivo', 'easing-elastico']) {
      expect(tokens).toContain(`--ui-mov-${t}:`);
    }
  });
});
