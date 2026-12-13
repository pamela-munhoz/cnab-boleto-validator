import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { completarCnpj, completarCpf, isCnpjValido, isCpfValido } from '../src/utils/documento';

describe('CPF', () => {
  it.each(['529.982.247-25', '52998224725'])('aceita CPF válido %s', (cpf) => {
    expect(isCpfValido(cpf)).toBe(true);
  });

  it.each([
    ['DV errado', '52998224724'],
    ['todos os dígitos iguais', '11111111111'],
    ['tamanho incorreto', '5299822472'],
  ])('rejeita CPF com %s', (_caso, cpf) => {
    expect(isCpfValido(cpf)).toBe(false);
  });

  it('propriedade: todo CPF gerado com completarCpf é válido', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^\d{9}$/), (base) => {
        fc.pre(!/^(\d)\1{8}$/.test(base));
        expect(isCpfValido(completarCpf(base))).toBe(true);
      }),
    );
  });
});

describe('CNPJ', () => {
  it.each(['11.222.333/0001-81', '11222333000181'])('aceita CNPJ válido %s', (cnpj) => {
    expect(isCnpjValido(cnpj)).toBe(true);
  });

  it.each([
    ['DV errado', '11222333000182'],
    ['todos os dígitos iguais', '00000000000000'],
    ['tamanho incorreto', '1122233300018'],
  ])('rejeita CNPJ com %s', (_caso, cnpj) => {
    expect(isCnpjValido(cnpj)).toBe(false);
  });

  it('propriedade: todo CNPJ gerado com completarCnpj é válido', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^\d{12}$/), (base) => {
        fc.pre(!/^(\d)\1{11}$/.test(base));
        expect(isCnpjValido(completarCnpj(base))).toBe(true);
      }),
    );
  });
});
