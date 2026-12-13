/**
 * Posições do layout CNAB 240 FEBRABAN usadas pelo validador.
 * As posições seguem a documentação (base 1, inclusivas), exatamente como aparecem no manual,
 * para facilitar a conferência por quem já trabalha com o layout.
 *
 * Observação: cada banco publica sua própria especificação sobre o padrão FEBRABAN.
 * Aqui estão os campos comuns a todos — campos específicos ficam no "campo livre" de cada banco.
 */

export type Campo = { inicio: number; fim: number; nome: string };

const c = (inicio: number, fim: number, nome: string): Campo => ({ inicio, fim, nome });

export const TAMANHO_LINHA = 240;

export const TIPO_REGISTRO = {
  HEADER_ARQUIVO: '0',
  HEADER_LOTE: '1',
  DETALHE: '3',
  TRAILER_LOTE: '5',
  TRAILER_ARQUIVO: '9',
} as const;

/** Campos presentes em todos os registros. */
export const CONTROLE = {
  banco: c(1, 3, 'Código do banco'),
  lote: c(4, 7, 'Lote de serviço'),
  tipoRegistro: c(8, 8, 'Tipo de registro'),
};

export const HEADER_ARQUIVO = {
  tipoInscricaoEmpresa: c(18, 18, 'Tipo de inscrição da empresa'),
  inscricaoEmpresa: c(19, 32, 'Número de inscrição da empresa'),
  nomeEmpresa: c(73, 102, 'Nome da empresa'),
  nomeBanco: c(103, 132, 'Nome do banco'),
  codigoRemessaRetorno: c(143, 143, 'Código remessa/retorno'),
  dataGeracao: c(144, 151, 'Data de geração do arquivo'),
  sequencialArquivo: c(158, 163, 'Número sequencial do arquivo'),
  versaoLayout: c(164, 166, 'Versão do layout do arquivo'),
};

export const HEADER_LOTE = {
  tipoOperacao: c(9, 9, 'Tipo de operação'),
  tipoServico: c(10, 11, 'Tipo de serviço'),
  versaoLayout: c(14, 16, 'Versão do layout do lote'),
};

export const DETALHE = {
  sequencialRegistro: c(9, 13, 'Nº sequencial do registro no lote'),
  segmento: c(14, 14, 'Código do segmento'),
  codigoMovimento: c(16, 17, 'Código de movimento'),
};

export const SEGMENTO_P = {
  nossoNumero: c(38, 57, 'Nosso número'),
  numeroDocumento: c(63, 77, 'Número do documento'),
  vencimento: c(78, 85, 'Data de vencimento'),
  valor: c(86, 100, 'Valor nominal do título'),
  dataEmissao: c(110, 117, 'Data de emissão do título'),
};

export const SEGMENTO_Q = {
  tipoInscricaoPagador: c(18, 18, 'Tipo de inscrição do pagador'),
  inscricaoPagador: c(19, 33, 'Número de inscrição do pagador'),
  nomePagador: c(34, 73, 'Nome do pagador'),
  cep: c(129, 133, 'CEP'),
  sufixoCep: c(134, 136, 'Sufixo do CEP'),
  uf: c(152, 153, 'UF'),
};

export const TRAILER_LOTE = {
  quantidadeRegistros: c(18, 23, 'Quantidade de registros do lote'),
};

export const TRAILER_ARQUIVO = {
  quantidadeLotes: c(18, 23, 'Quantidade de lotes do arquivo'),
  quantidadeRegistros: c(24, 29, 'Quantidade de registros do arquivo'),
};

export const ler = (linha: string, campo: Campo) => linha.slice(campo.inicio - 1, campo.fim);

/** Escreve um valor em uma linha de 240 posições (usado pelo builder de massa de teste). */
export function escrever(linha: string, campo: Campo, valor: string): string {
  const tamanho = campo.fim - campo.inicio + 1;
  if (valor.length !== tamanho) {
    throw new Error(`${campo.nome}: esperado ${tamanho} caracteres, recebido ${valor.length} ("${valor}")`);
  }
  return linha.slice(0, campo.inicio - 1) + valor + linha.slice(campo.fim);
}
