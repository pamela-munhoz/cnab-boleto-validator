/**
 * Validação de CPF e CNPJ (dígitos verificadores).
 * Usada para conferir o pagador no Segmento Q do CNAB 240.
 */

const digits = (value: string) => value.replace(/\D/g, '');

function dvComPesos(base: string, pesos: number[]): number {
  const soma = base.split('').reduce((acc, d, i) => acc + Number(d) * pesos[i]!, 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

export function isCpfValido(valor: string): boolean {
  const cpf = digits(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;

  const dv1 = dvComPesos(cpf.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]);
  const dv2 = dvComPesos(cpf.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  return cpf.endsWith(`${dv1}${dv2}`);
}

export function isCnpjValido(valor: string): boolean {
  const cnpj = digits(valor);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;

  const dv1 = dvComPesos(cnpj.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const dv2 = dvComPesos(cnpj.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return cnpj.endsWith(`${dv1}${dv2}`);
}

/** Gera os dígitos verificadores para uma base — útil para criar massa de teste válida. */
export function completarCpf(base9: string): string {
  const dv1 = dvComPesos(base9, [10, 9, 8, 7, 6, 5, 4, 3, 2]);
  const dv2 = dvComPesos(base9 + dv1, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  return `${base9}${dv1}${dv2}`;
}

export function completarCnpj(base12: string): string {
  const dv1 = dvComPesos(base12, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const dv2 = dvComPesos(base12 + dv1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return `${base12}${dv1}${dv2}`;
}
