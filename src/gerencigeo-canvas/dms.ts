/* Conversões DD <-> DMS (L2, puras, sem dependências). Reexportadas por `feature_algoritmos`. */

/** `-23.5` -> `23°30'00.00"S`. `eixo` escolhe N/S ou L/O (leste/oeste). Nunca lança. */
export function ddParaDms(valor: number, eixo: 'lat' | 'lon', casas = 2): string {
  if (!Number.isFinite(valor)) return '—';
  const c = Number.isFinite(casas) ? Math.max(0, Math.min(10, Math.trunc(casas))) : 2;
  const hemisferio = eixo === 'lat' ? (valor < 0 ? 'S' : 'N') : valor < 0 ? 'O' : 'L';
  const abs = Math.abs(valor);
  let graus = Math.floor(abs);
  let minutos = Math.floor((abs - graus) * 60);
  let segundos = Number(((abs - graus - minutos / 60) * 3600).toFixed(c));
  if (segundos >= 60) {
    segundos = 0;
    minutos += 1;
  }
  if (minutos >= 60) {
    minutos = 0;
    graus += 1;
  }
  const seg = segundos.toFixed(c).padStart(c ? c + 3 : 2, '0');
  return `${graus}°${String(minutos).padStart(2, '0')}'${seg}"${hemisferio}`;
}

/**
 * Converte DMS para graus decimais.
 * - Aceita `23°30'00.00"S`, `S 23°30'00"`, `23º30’00”S`, `23 30 0 S`, `-23°30'`, `+23°30'`, vírgula decimal.
 * - Rejeita contradição sinal/hemisfério (`-23°30'N`, `-46°E`), hemisfério duplicado ou no eixo errado (`eixo`).
 * - Respeita símbolos posicionais (`23°30"S` = graus e segundos, sem minutos).
 * - Só o último componente pode ter decimais e os graus vão até 180.
 */
export function dmsParaDd(texto: string, eixo?: 'lat' | 'lon'): number | null {
  if (typeof texto !== 'string') return null;
  let t = texto
    .trim()
    .toUpperCase()
    .replace(/,/g, '.')
    .replace(/º/g, '°')
    .replace(/[’′]/g, "'")
    .replace(/[”″]/g, '"');
  if (!t) return null;

  const hemInicio = /^([NSLEOW])(?:\s|$)/.exec(t)?.[1];
  const hemFim = /([NSLEOW])$/.exec(t)?.[1];
  // rejeita hemisfério no início e no fim ao mesmo tempo
  if (hemInicio && hemFim && t.length > 1) return null;
  const hem = hemFim ?? hemInicio;
  const corpo = (hemInicio ? t.slice(1) : hemFim ? t.slice(0, -1) : t).trim();
  if (!corpo || !/^[+\-\d\s°'".]+$/.test(corpo)) return null;

  if (eixo === 'lat' && hem && !/[NS]/.test(hem)) return null;
  if (eixo === 'lon' && hem && !/[LEOW]/.test(hem)) return null;

  // detecta grau + segundo explícitos sem minuto (ex.: `23°30"S`)
  const semMinuto = corpo.includes('"') && !corpo.includes("'");

  const partes = corpo.match(/[+-]?[\d.]+/g);
  if (!partes || partes.length === 0 || partes.length > 3) return null;
  if (semMinuto && partes.length !== 2) return null;

  // cada componente é um número com no máximo um ponto, e só o último pode ter fração
  const numero = /^[+-]?\d+(?:\.\d+)?$/;
  if (!partes.every((p, i) => numero.test(p) && (i === partes.length - 1 || !p.includes('.')))) return null;
  if (partes.slice(1).some((p) => p.startsWith('-') || p.startsWith('+'))) return null;

  const neg = partes[0].startsWith('-');
  if (neg && (hem === 'N' || hem === 'E' || hem === 'L')) return null;

  const g = partes[0];
  const m = semMinuto ? '0' : (partes[1] ?? '0');
  const s = semMinuto ? partes[1] : (partes[2] ?? '0');

  const graus = Math.abs(Number(g));
  const minutos = Number(m);
  const segundos = Number(s);
  const maxGraus = eixo === 'lat' ? 90 : 180;
  if (!(graus <= maxGraus) || minutos < 0 || minutos >= 60 || segundos < 0 || segundos >= 60) return null;
  let dd = graus + minutos / 60 + segundos / 3600;
  if (dd > maxGraus) return null;
  if (neg || hem === 'S' || hem === 'O' || hem === 'W') dd = -dd;
  return Object.is(dd, -0) ? 0 : dd;
}
