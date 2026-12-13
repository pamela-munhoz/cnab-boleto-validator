/**
 * Cálculos de dígito verificador usados no padrão FEBRABAN de boletos.
 */

const onlyDigits = (value: string) => /^\d+$/.test(value);

/**
 * Módulo 10 — usado nos três primeiros campos da linha digitável.
 * Multiplica os dígitos da direita para a esquerda por 2, 1, 2, 1...,
 * soma os algarismos de cada produto (ex.: 14 → 1 + 4) e calcula o complemento para 10.
 */
export function modulo10(numero: string): number {
  if (!onlyDigits(numero)) throw new Error(`modulo10: valor não numérico "${numero}"`);

  let soma = 0;
  let peso = 2;
  for (let i = numero.length - 1; i >= 0; i--) {
    const produto = Number(numero[i]) * peso;
    soma += produto > 9 ? Math.floor(produto / 10) + (produto % 10) : produto;
    peso = peso === 2 ? 1 : 2;
  }
  return (10 - (soma % 10)) % 10;
}

/**
 * Módulo 11 do código de barras de boleto bancário.
 * Pesos de 2 a 9 da direita para a esquerda; se o resultado for 0, 10 ou 11, o DV é 1.
 */
export function modulo11Boleto(numero: string): number {
  if (!onlyDigits(numero)) throw new Error(`modulo11: valor não numérico "${numero}"`);

  let soma = 0;
  let peso = 2;
  for (let i = numero.length - 1; i >= 0; i--) {
    soma += Number(numero[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const dv = 11 - (soma % 11);
  return dv === 0 || dv === 10 || dv === 11 ? 1 : dv;
}
