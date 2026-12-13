import { describe, expect, it } from 'vitest';
import { modulo10, modulo11Boleto } from '../src/utils/modulo';

describe('modulo10', () => {
  it.each([
    ['001905009', 5],
    ['4014481606', 9],
    ['0680935031', 4],
    ['0', 0],
  ])('DV de %s é %i', (numero, dv) => {
    expect(modulo10(numero)).toBe(dv);
  });

  it('rejeita valores não numéricos', () => {
    expect(() => modulo10('12a4')).toThrow('não numérico');
  });
});

describe('modulo11Boleto', () => {
  it('calcula o DV geral do exemplo clássico do Banco do Brasil', () => {
    expect(modulo11Boleto('0019373700000001000500940144816060680935031')).toBe(3);
  });

  it('retorna 1 quando o cálculo resultaria em 0, 10 ou 11', () => {
    // soma múltipla de 11 → resto 0 → 11 - 0 = 11 → DV 1
    expect(modulo11Boleto('0')).toBe(1);
  });

  it('rejeita valores não numéricos', () => {
    expect(() => modulo11Boleto('00x')).toThrow('não numérico');
  });
});
