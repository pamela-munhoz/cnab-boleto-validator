import { describe, expect, it } from 'vitest';
import { dataDoFator, fatorDaData } from '../src/boleto/fatorVencimento';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const iso = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

describe('fator de vencimento', () => {
  it.each([
    [1000, '2000-07-03'],
    [3737, '2007-12-31'],
    [9999, '2025-02-21'],
  ])('ciclo original: fator %i → %s', (fator, data) => {
    expect(iso(dataDoFator(fator, d('2010-01-01')))).toBe(data);
  });

  it('virada de fevereiro/2025: o fator volta para 1000 em 22/02/2025', () => {
    expect(fatorDaData(d('2025-02-21'))).toBe(9999);
    expect(fatorDaData(d('2025-02-22'))).toBe(1000);
  });

  it('escolhe o ciclo mais próximo da data de referência', () => {
    // O fator 1000 pode ser 03/07/2000 ou 22/02/2025
    expect(iso(dataDoFator(1000, d('2001-01-01')))).toBe('2000-07-03');
    expect(iso(dataDoFator(1000, d('2025-03-01')))).toBe('2025-02-22');
  });

  it('ida e volta: data → fator → data', () => {
    for (const data of ['2026-12-13', '2027-01-15', '2030-06-30']) {
      expect(iso(dataDoFator(fatorDaData(d(data)), d(data)))).toBe(data);
    }
  });

  it('fator 0000 significa boleto sem vencimento', () => {
    expect(dataDoFator(0)).toBeNull();
  });

  it('fatores abaixo de 1000 só existem no ciclo original', () => {
    expect(iso(dataDoFator(1, d('2030-01-01')))).toBe('1997-10-08');
  });

  it.each([-1, 10_000, 1.5])('rejeita fator inválido %s', (fator) => {
    expect(() => dataDoFator(fator)).toThrow('inválido');
  });

  it('rejeita datas fora dos ciclos representáveis', () => {
    expect(() => fatorDaData(d('1999-01-01'))).toThrow();
    expect(() => fatorDaData(d('2050-01-01'))).toThrow();
  });
});
