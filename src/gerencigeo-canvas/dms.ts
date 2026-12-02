/* Conversões DD <-> DMS (L2, puras, sem dependências). Reexportadas por `feature_algoritmos`. */

/** `-23.5` -> `23°30'00.00"S`. `eixo` escolhe N/S ou L/O (leste/oeste). */
export function ddParaDms(valor: number, eixo: 'lat' | 'lon', casas = 2): string {
  const hemisferio = eixo === 'lat' ? (valor < 0 ? 'S' : 'N') : valor < 0 ? 'O' : 'L';
  const abs = Math.abs(valor);
  let graus = Math.floor(abs);
  let minutos = Math.floor((abs - graus) * 60);
  let segundos = Number(((abs - graus - minutos / 60) * 3600).toFixed(casas));
  if (segundos >= 60) {
    segundos = 0;
    minutos += 1;
  }
  if (minutos >= 60) {
    minutos = 0;
    graus += 1;
  }
  const seg = segundos.toFixed(casas).padStart(casas ? casas + 3 : 2, '0');
  return `${graus}°${String(minutos).padStart(2, '0')}'${seg}"${hemisferio}`;
}

/**
 * Aceita `23°30'00.00"S`, `23 30 0 S`, `-23°30'`, vírgula decimal. Só o último componente pode ter decimais e os graus vão
 * até 180 (`-23.456.7`, `23.5 30` e `200 0 0` são recusados). Devolve `null` se não entender.
 */
export function dmsParaDd(texto: string): number | null {
  if (typeof texto !== 'string') return null;
  const t = texto.trim().toUpperCase().replace(',', '.');
  const hem = /[NSLEOW]$/.exec(t)?.[0];
  const corpo = t.replace(/[NSLEOW]$/, '').trim();
  if (!/^[-\d\s°'"′″.]+$/.test(corpo)) return null;
  const partes = corpo.match(/-?[\d.]+/g);
  if (!partes || partes.length === 0 || partes.length > 3) return null;
  // cada componente é um número com no máximo um ponto, e só o último pode ter fração
  const numero = /^-?\d+(?:\.\d+)?$/;
  if (!partes.every((p, i) => numero.test(p) && (i === partes.length - 1 || !p.includes('.')))) return null;
  if (partes.slice(1).some((p) => p.startsWith('-'))) return null;
  const [g, m = '0', s = '0'] = partes;
  const graus = Math.abs(Number(g));
  const minutos = Number(m);
  const segundos = Number(s);
  if (!(graus <= 180) || minutos < 0 || minutos >= 60 || segundos < 0 || segundos >= 60) return null;
  let dd = graus + minutos / 60 + segundos / 3600;
  if (dd > 180) return null;
  if (g.startsWith('-') || hem === 'S' || hem === 'O' || hem === 'W') dd = -dd;
  return dd;
}
