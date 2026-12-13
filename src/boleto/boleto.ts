import { modulo10, modulo11Boleto } from '../utils/modulo';
import { dataDoFator, fatorDaData } from './fatorVencimento';

/**
 * Boleto bancário (padrão FEBRABAN — não cobre guias de arrecadação iniciadas por 8).
 *
 * Código de barras (44 posições):
 *   1–3 banco | 4 moeda | 5 DV geral | 6–9 fator de vencimento | 10–19 valor | 20–44 campo livre
 *
 * Linha digitável (47 posições, 5 campos):
 *   campo 1: banco + moeda + campo livre[1–5]  + DV (módulo 10)
 *   campo 2: campo livre[6–15]                 + DV (módulo 10)
 *   campo 3: campo livre[16–25]                + DV (módulo 10)
 *   campo 4: DV geral do código de barras (módulo 11)
 *   campo 5: fator de vencimento + valor
 */

export type DadosBoleto = {
  banco: string;
  moeda: string;
  vencimento: Date | null;
  fatorVencimento: number;
  valor: number;
  campoLivre: string;
};

export type ResultadoValidacao =
  | { valido: true; dados: DadosBoleto; codigoBarras: string }
  | { valido: false; erros: string[] };

const somenteDigitos = (v: string) => v.replace(/[\s.\-]/g, '');

export function linhaParaCodigoBarras(linha: string): string {
  const l = somenteDigitos(linha);
  if (!/^\d{47}$/.test(l)) throw new Error('A linha digitável deve ter 47 dígitos');

  return l.slice(0, 4) + l[32] + l.slice(33, 47) + l.slice(4, 9) + l.slice(10, 20) + l.slice(21, 31);
}

export function codigoBarrasParaLinha(codigo: string): string {
  if (!/^\d{44}$/.test(codigo)) throw new Error('O código de barras deve ter 44 dígitos');

  const campoLivre = codigo.slice(19, 44);
  const c1 = codigo.slice(0, 4) + campoLivre.slice(0, 5);
  const c2 = campoLivre.slice(5, 15);
  const c3 = campoLivre.slice(15, 25);

  return (
    c1 + modulo10(c1) +
    c2 + modulo10(c2) +
    c3 + modulo10(c3) +
    codigo[4] +
    codigo.slice(5, 19)
  );
}

/** Calcula o DV geral (posição 5) a partir das outras 43 posições do código de barras. */
export function dvGeral(codigo: string): number {
  return modulo11Boleto(codigo.slice(0, 4) + codigo.slice(5));
}

export function validarCodigoBarras(codigo: string, referencia?: Date): ResultadoValidacao {
  const c = somenteDigitos(codigo);
  if (!/^\d{44}$/.test(c)) return { valido: false, erros: ['O código de barras deve ter 44 dígitos numéricos'] };
  if (c.startsWith('8')) return { valido: false, erros: ['Código iniciado por 8 é guia de arrecadação, não boleto bancário'] };

  const erros: string[] = [];
  const esperado = dvGeral(c);
  if (Number(c[4]) !== esperado) erros.push(`DV geral inválido: esperado ${esperado}, encontrado ${c[4]}`);
  if (c[3] !== '9') erros.push(`Código de moeda inválido: esperado 9 (Real), encontrado ${c[3]}`);

  if (erros.length) return { valido: false, erros };

  const fator = Number(c.slice(5, 9));
  return {
    valido: true,
    codigoBarras: c,
    dados: {
      banco: c.slice(0, 3),
      moeda: c[3]!,
      fatorVencimento: fator,
      vencimento: dataDoFator(fator, referencia),
      valor: Number(c.slice(9, 19)) / 100,
      campoLivre: c.slice(19, 44),
    },
  };
}

export function validarLinhaDigitavel(linha: string, referencia?: Date): ResultadoValidacao {
  const l = somenteDigitos(linha);
  if (!/^\d{47}$/.test(l)) return { valido: false, erros: ['A linha digitável deve ter 47 dígitos numéricos'] };

  const erros: string[] = [];
  const campos = [
    { nome: 'campo 1', corpo: l.slice(0, 9), dv: l[9]! },
    { nome: 'campo 2', corpo: l.slice(10, 20), dv: l[20]! },
    { nome: 'campo 3', corpo: l.slice(21, 31), dv: l[31]! },
  ];
  for (const { nome, corpo, dv } of campos) {
    const esperado = modulo10(corpo);
    if (Number(dv) !== esperado) erros.push(`DV do ${nome} inválido: esperado ${esperado}, encontrado ${dv}`);
  }
  if (erros.length) return { valido: false, erros };

  return validarCodigoBarras(linhaParaCodigoBarras(l), referencia);
}

/** Monta um código de barras válido — base para gerar massa de teste. */
export function montarCodigoBarras(params: {
  banco: string;
  vencimento: Date | null;
  valor: number;
  campoLivre: string;
}): string {
  const { banco, vencimento, valor, campoLivre } = params;
  if (!/^\d{3}$/.test(banco)) throw new Error('Banco deve ter 3 dígitos');
  if (!/^\d{25}$/.test(campoLivre)) throw new Error('Campo livre deve ter 25 dígitos');
  if (valor < 0 || valor > 99_999_999.99) throw new Error('Valor fora do intervalo permitido');

  const fator = vencimento ? fatorDaData(vencimento) : 0;
  const semDv =
    banco + '9' + String(fator).padStart(4, '0') + String(Math.round(valor * 100)).padStart(10, '0') + campoLivre;
  const dv = modulo11Boleto(semDv);
  return semDv.slice(0, 4) + dv + semDv.slice(4);
}

/** Formata a linha digitável como impressa no boleto: AAAAA.AAAAA BBBBB.BBBBBB CCCCC.CCCCCC D EEEEEEEEEEEEEE */
export function formatarLinhaDigitavel(linha: string): string {
  const l = somenteDigitos(linha);
  return `${l.slice(0, 5)}.${l.slice(5, 10)} ${l.slice(10, 15)}.${l.slice(15, 21)} ${l.slice(21, 26)}.${l.slice(26, 32)} ${l[32]} ${l.slice(33)}`;
}
