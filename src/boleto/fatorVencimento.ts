/**
 * Fator de vencimento do boleto (posições 6–9 do código de barras).
 *
 * Regra original: número de dias desde 07/10/1997 (fator 1000 = 03/07/2000).
 * O fator chegou a 9999 em 21/02/2025 e, pela regra FEBRABAN, voltou para 1000 em 22/02/2025.
 * Por isso um mesmo fator corresponde a duas datas possíveis; escolhemos a do ciclo
 * mais próximo de uma data de referência (por padrão, hoje).
 *
 * Fator 0000 indica boleto sem vencimento definido.
 */

const DIA_MS = 24 * 60 * 60 * 1000;
const BASE_CICLO_1 = Date.UTC(1997, 9, 7); // 07/10/1997 (fator 0)
const BASE_CICLO_2 = Date.UTC(2025, 1, 22); // 22/02/2025 (fator 1000)

const toUtcMidnight = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

export function dataDoFator(fator: number, referencia: Date = new Date()): Date | null {
  if (!Number.isInteger(fator) || fator < 0 || fator > 9999) {
    throw new Error(`Fator de vencimento inválido: ${fator}`);
  }
  if (fator === 0) return null;

  const ciclo1 = BASE_CICLO_1 + fator * DIA_MS;
  const ciclo2 = fator >= 1000 ? BASE_CICLO_2 + (fator - 1000) * DIA_MS : Number.NaN;

  if (Number.isNaN(ciclo2)) return new Date(ciclo1);

  const ref = toUtcMidnight(referencia);
  return new Date(Math.abs(ciclo2 - ref) <= Math.abs(ciclo1 - ref) ? ciclo2 : ciclo1);
}

export function fatorDaData(data: Date): number {
  const dia = toUtcMidnight(data);
  if (dia >= BASE_CICLO_2) {
    const fator = 1000 + Math.round((dia - BASE_CICLO_2) / DIA_MS);
    if (fator > 9999) throw new Error('Data além do segundo ciclo do fator de vencimento');
    return fator;
  }
  const fator = Math.round((dia - BASE_CICLO_1) / DIA_MS);
  if (fator < 1000) throw new Error('Data anterior a 03/07/2000 não é representável');
  return fator;
}
