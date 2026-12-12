#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Evita que o `npm publish` (`prepublishOnly`) rode testes e build uma segunda vez
 * quando `npm run gate:full` já foi executado para a mesma versão e árvore de código.
 */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STAMP_PATH = path.join(RAIZ, 'node_modules', '.cache', 'ui-kit-gate-stamp.json');
const CAMINHOS_MONITORADOS = [
  'src',
  'tests',
  'scripts',
  'vite.config.ts',
  'tsconfig.json',
  'custom-elements-manifest.config.mjs',
];
const ARTEFATOS_OBRIGATORIOS = [
  'dist/index.js',
  'dist/index.cjs',
  'dist/index.d.ts',
  'dist/ui-kit.css',
  'dist/custom-elements.json',
];

function git(cmd) {
  try {
    return execSync(cmd, { cwd: RAIZ, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

function lerVersaoPacote() {
  try {
    const pkg = JSON.parse(readFileSync(path.join(RAIZ, 'package.json'), 'utf8'));
    return typeof pkg.version === 'string' ? pkg.version : null;
  } catch {
    return null;
  }
}

function haMudancasPendentesNosMonitorados() {
  const status = git(`git status --porcelain -- ${CAMINHOS_MONITORADOS.join(' ')}`);
  return status === null || status.length > 0;
}

function calcularImpressaoDigital() {
  const version = lerVersaoPacote();
  if (!version) return null;
  if (haMudancasPendentesNosMonitorados()) return null;

  const hashes = {};
  for (const caminho of CAMINHOS_MONITORADOS) {
    const h = git(`git rev-parse HEAD:${caminho}`);
    if (!h) return null;
    hashes[caminho] = h;
  }

  return { version, hashes };
}

function distIntegro() {
  return ARTEFATOS_OBRIGATORIOS.every((rel) => existsSync(path.join(RAIZ, rel)));
}

export function limparStamp() {
  try {
    if (existsSync(STAMP_PATH)) unlinkSync(STAMP_PATH);
  } catch {
    // Melhor esforço: se não existir ou falhar, ignore.
  }
}

function marcar() {
  if (!distIntegro()) {
    console.warn('⚠️ [Gate Stamp] dist/ incompleto; stamp não gravado.');
    return;
  }
  const fp = calcularImpressaoDigital();
  if (!fp) {
    console.log('ℹ️ [Gate Stamp] Há alterações não commitadas em código/testes; stamp não gravado.');
    limparStamp();
    return;
  }
  mkdirSync(path.dirname(STAMP_PATH), { recursive: true });
  writeFileSync(STAMP_PATH, JSON.stringify({ ...fp, markedAt: new Date().toISOString() }, null, 2), 'utf8');
  console.log(`✅ [Gate Stamp] Validação registrada para v${fp.version}.`);
}

function stampValido() {
  if (!distIntegro() || !existsSync(STAMP_PATH)) return false;
  const atual = calcularImpressaoDigital();
  if (!atual) return false;

  try {
    const salvo = JSON.parse(readFileSync(STAMP_PATH, 'utf8'));
    if (salvo.version !== atual.version || !salvo.hashes) return false;
    return CAMINHOS_MONITORADOS.every((c) => salvo.hashes[c] === atual.hashes[c]);
  } catch {
    return false;
  }
}

function verificarOuRodar() {
  if (stampValido()) {
    const version = lerVersaoPacote();
    console.log(`✅ [Prepublish] gate:full já validado para v${version} e dist/ íntegro. Pulando re-execução de testes e build.\n`);
    return;
  }

  console.log('ℹ️ [Prepublish] Stamp ausente ou desatualizado. Executando gate:full completo...\n');
  execSync('npm run gate:full', { cwd: RAIZ, stdio: 'inherit' });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const acao = process.argv[2];
  if (acao === 'mark') marcar();
  else if (acao === 'verify-or-run') verificarOuRodar();
  else if (acao === 'clear') limparStamp();
  else {
    console.error('Uso: node scripts/gate-stamp.mjs <mark|verify-or-run|clear>');
    process.exit(1);
  }
}
