import { describe, expect, it } from 'vitest';
import { alterarCampo, gerarRemessa, tituloPadrao } from '../src/cnab240/builder';
import { validarCnab240 } from '../src/cnab240/validator';
import {
  CONTROLE,
  DETALHE,
  HEADER_ARQUIVO,
  HEADER_LOTE,
  SEGMENTO_P,
  SEGMENTO_Q,
  TRAILER_ARQUIVO,
  TRAILER_LOTE,
  type Campo,
} from '../src/cnab240/layout';

/**
 * Estratégia: partir de um arquivo VÁLIDO gerado pelo builder e quebrar UMA regra por vez.
 * Assim cada cenário prova que o validador detecta exatamente aquele problema.
 *
 * Layout do arquivo padrão (1 lote, 1 título):
 *   linha 1: header de arquivo | 2: header de lote | 3: segmento P | 4: segmento Q
 *   linha 5: trailer de lote   | 6: trailer de arquivo
 */
const valido = gerarRemessa();
const codigos = (conteudo: string) => validarCnab240(conteudo).ocorrencias.map((o) => o.codigo);

describe('CNAB 240 — arquivo válido', () => {
  it('aceita remessa gerada pelo builder sem nenhuma ocorrência', () => {
    const r = validarCnab240(valido);

    expect(r.ocorrencias).toEqual([]);
    expect(r).toMatchObject({
      valido: true,
      tipo: 'remessa',
      banco: '001',
      totais: { linhas: 6, lotes: 1, titulos: 1, valorTotal: 150.9 },
    });
  });

  it('soma títulos e valores de vários lotes', () => {
    const arquivo = gerarRemessa({
      lotes: [
        [tituloPadrao({ valorCentavos: 10_000 }), tituloPadrao({ valorCentavos: 25_050 })],
        [tituloPadrao({ valorCentavos: 99 })],
      ],
    });
    const r = validarCnab240(arquivo);

    expect(r.valido).toBe(true);
    expect(r.totais).toEqual({ linhas: 12, lotes: 2, titulos: 3, valorTotal: 351.49 });
  });

  it('aceita pagador pessoa jurídica (CNPJ)', () => {
    const arquivo = gerarRemessa({
      lotes: [[tituloPadrao({ pagador: { tipo: '2', documento: '11222333000181', nome: 'Empresa X', cep: '01310100', uf: 'SP' } })]],
    });
    expect(validarCnab240(arquivo).valido).toBe(true);
  });

  it('aceita quebra de linha Unix (LF) além de Windows (CRLF)', () => {
    expect(validarCnab240(valido.replace(/\r\n/g, '\n')).valido).toBe(true);
  });

  it('identifica arquivo de retorno pelo header', () => {
    let retorno = alterarCampo(valido, 1, HEADER_ARQUIVO.codigoRemessaRetorno, '2');
    retorno = alterarCampo(retorno, 2, HEADER_LOTE.tipoOperacao, 'T');
    expect(validarCnab240(retorno)).toMatchObject({ valido: true, tipo: 'retorno' });
  });
});

describe('CNAB 240 — regras de estrutura', () => {
  it('rejeita arquivo vazio', () => {
    expect(codigos('')).toEqual(['ARQUIVO_VAZIO']);
  });

  it('rejeita linhas com tamanho diferente de 240 e para a validação', () => {
    const linhas = valido.split('\r\n');
    linhas[2] = linhas[2]!.slice(0, 239);
    const r = validarCnab240(linhas.join('\r\n'));

    expect(r.ocorrencias).toEqual([expect.objectContaining({ linha: 3, codigo: 'TAMANHO_LINHA' })]);
  });

  it('exige header de arquivo na primeira linha e trailer na última', () => {
    let arquivo = alterarCampo(valido, 1, CONTROLE.tipoRegistro, '1');
    arquivo = alterarCampo(arquivo, 6, CONTROLE.tipoRegistro, '5');
    expect(codigos(arquivo)).toEqual(expect.arrayContaining(['HEADER_ARQUIVO_AUSENTE', 'TRAILER_ARQUIVO_AUSENTE']));
  });

  it('detecta detalhe fora de lote e lote não fechado', () => {
    const linhas = valido.split('\r\n');
    // Remove o trailer de lote (linha 5) e o header de lote (linha 2)
    const semTrailer = [linhas[0], linhas[1], linhas[2], linhas[3], linhas[5], ''].join('\r\n');
    const semHeader = [linhas[0], linhas[2], linhas[3], linhas[4], linhas[5], ''].join('\r\n');

    expect(codigos(semTrailer)).toContain('LOTE_NAO_FECHADO');
    expect(codigos(semHeader)).toEqual(expect.arrayContaining(['DETALHE_FORA_DE_LOTE', 'TRAILER_SEM_LOTE']));
  });

  it('detecta header de lote aberto antes de fechar o anterior', () => {
    const linhas = valido.split('\r\n');
    const arquivo = [linhas[0], linhas[1], linhas[2], linhas[3], linhas[1], linhas[4], linhas[5], ''].join('\r\n');
    expect(codigos(arquivo)).toContain('LOTE_NAO_FECHADO');
  });

  it('detecta Segmento P sem o Segmento Q correspondente', () => {
    const linhas = valido.split('\r\n');
    const semQ = [linhas[0], linhas[1], linhas[2], linhas[4], linhas[5], ''].join('\r\n');
    expect(codigos(semQ)).toContain('SEGMENTO_Q_AUSENTE');
  });

  it('detecta Segmento P como último detalhe antes do trailer de arquivo', () => {
    const linhas = valido.split('\r\n');
    const arquivo = [linhas[0], linhas[1], linhas[2], linhas[5], ''].join('\r\n');
    expect(codigos(arquivo)).toEqual(expect.arrayContaining(['SEGMENTO_Q_AUSENTE', 'LOTE_NAO_FECHADO']));
  });
});

type Cenario = { caso: string; linha: number; campo: Campo; valor: string; codigo: string };

const cenarios: Cenario[] = [
  { caso: 'código remessa/retorno inválido', linha: 1, campo: HEADER_ARQUIVO.codigoRemessaRetorno, valor: '7', codigo: 'CODIGO_REMESSA_RETORNO' },
  { caso: 'data de geração inexistente', linha: 1, campo: HEADER_ARQUIVO.dataGeracao, valor: '31022026', codigo: 'DATA_INVALIDA' },
  { caso: 'banco divergente no detalhe', linha: 3, campo: CONTROLE.banco, valor: '341', codigo: 'BANCO_DIVERGENTE' },
  { caso: 'tipo de registro desconhecido', linha: 3, campo: CONTROLE.tipoRegistro, valor: '4', codigo: 'TIPO_REGISTRO_INVALIDO' },
  { caso: 'número de lote errado no header de lote', linha: 2, campo: CONTROLE.lote, valor: '0002', codigo: 'NUMERO_LOTE' },
  { caso: 'número de lote errado no detalhe', linha: 3, campo: CONTROLE.lote, valor: '0003', codigo: 'NUMERO_LOTE' },
  { caso: 'tipo de operação incompatível com remessa', linha: 2, campo: HEADER_LOTE.tipoOperacao, valor: 'T', codigo: 'TIPO_OPERACAO' },
  { caso: 'sequencial do registro fora de ordem', linha: 4, campo: DETALHE.sequencialRegistro, valor: '00005', codigo: 'SEQUENCIAL_REGISTRO' },
  { caso: 'vencimento inexistente', linha: 3, campo: SEGMENTO_P.vencimento, valor: '32132026', codigo: 'DATA_INVALIDA' },
  { caso: 'data de emissão não numérica', linha: 3, campo: SEGMENTO_P.dataEmissao, valor: '10/12/26', codigo: 'DATA_INVALIDA' },
  { caso: 'valor com letras', linha: 3, campo: SEGMENTO_P.valor, valor: '00000000001509A', codigo: 'VALOR_INVALIDO' },
  { caso: 'valor zerado', linha: 3, campo: SEGMENTO_P.valor, valor: '0'.repeat(15), codigo: 'VALOR_ZERADO' },
  { caso: 'CPF do pagador inválido', linha: 4, campo: SEGMENTO_Q.inscricaoPagador, valor: '000052998224724', codigo: 'CPF_INVALIDO' },
  { caso: 'tipo de inscrição inválido', linha: 4, campo: SEGMENTO_Q.tipoInscricaoPagador, valor: '9', codigo: 'TIPO_INSCRICAO' },
  { caso: 'nome do pagador em branco', linha: 4, campo: SEGMENTO_Q.nomePagador, valor: ' '.repeat(40), codigo: 'NOME_PAGADOR_VAZIO' },
  { caso: 'UF inexistente', linha: 4, campo: SEGMENTO_Q.uf, valor: 'XX', codigo: 'UF_INVALIDA' },
  { caso: 'CEP com letras', linha: 4, campo: SEGMENTO_Q.cep, valor: '1520A', codigo: 'CEP_INVALIDO' },
  { caso: 'total de registros do lote divergente', linha: 5, campo: TRAILER_LOTE.quantidadeRegistros, valor: '000009', codigo: 'TOTAL_REGISTROS_LOTE' },
  { caso: 'total de lotes divergente', linha: 6, campo: TRAILER_ARQUIVO.quantidadeLotes, valor: '000002', codigo: 'TOTAL_LOTES' },
  { caso: 'total de registros do arquivo divergente', linha: 6, campo: TRAILER_ARQUIVO.quantidadeRegistros, valor: '000099', codigo: 'TOTAL_REGISTROS_ARQUIVO' },
];

describe('CNAB 240 — regras de campo (data-driven)', () => {
  it.each(cenarios)('detecta $caso → $codigo', ({ linha, campo, valor, codigo }) => {
    const arquivo = alterarCampo(valido, linha, campo, valor);
    const r = validarCnab240(arquivo);

    expect(r.valido).toBe(false);
    expect(r.ocorrencias).toContainEqual(expect.objectContaining({ linha, codigo, severidade: 'erro' }));
  });

  it('CNPJ inválido no Segmento Q', () => {
    let arquivo = alterarCampo(valido, 4, SEGMENTO_Q.tipoInscricaoPagador, '2');
    arquivo = alterarCampo(arquivo, 4, SEGMENTO_Q.inscricaoPagador, '011222333000180');
    expect(codigos(arquivo)).toContain('CNPJ_INVALIDO');
  });

  it('número do documento vazio gera apenas aviso (não invalida o arquivo)', () => {
    const arquivo = alterarCampo(valido, 3, SEGMENTO_P.numeroDocumento, ' '.repeat(15));
    const r = validarCnab240(arquivo);

    expect(r.valido).toBe(true);
    expect(r.ocorrencias).toEqual([expect.objectContaining({ codigo: 'NUMERO_DOCUMENTO_VAZIO', severidade: 'aviso' })]);
  });

  it('informa campo e posição na ocorrência, como no manual do banco', () => {
    const arquivo = alterarCampo(valido, 3, SEGMENTO_P.valor, '0'.repeat(15));
    expect(validarCnab240(arquivo).ocorrencias[0]).toMatchObject({
      linha: 3,
      campo: 'Valor nominal do título',
      posicao: '86-100',
    });
  });
});

describe('builder de massa de teste', () => {
  it('rejeita valor com tamanho diferente do campo', () => {
    expect(() => alterarCampo(valido, 3, SEGMENTO_P.valor, '123')).toThrow('esperado 15 caracteres');
  });
});
