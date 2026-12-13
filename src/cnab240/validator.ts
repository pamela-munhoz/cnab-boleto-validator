import { isCnpjValido, isCpfValido } from '../utils/documento';
import {
  CONTROLE,
  DETALHE,
  HEADER_ARQUIVO,
  HEADER_LOTE,
  SEGMENTO_P,
  SEGMENTO_Q,
  TAMANHO_LINHA,
  TIPO_REGISTRO,
  TRAILER_ARQUIVO,
  TRAILER_LOTE,
  ler,
  type Campo,
} from './layout';

export type Severidade = 'erro' | 'aviso';

export type Ocorrencia = {
  linha: number;
  codigo: string;
  severidade: Severidade;
  mensagem: string;
  campo?: string;
  posicao?: string;
};

export type ResultadoCnab = {
  valido: boolean;
  tipo: 'remessa' | 'retorno' | 'desconhecido';
  banco: string | null;
  totais: { linhas: number; lotes: number; titulos: number; valorTotal: number };
  ocorrencias: Ocorrencia[];
};

const UFS = new Set(
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '),
);

function dataValida(ddmmaaaa: string): boolean {
  if (!/^\d{8}$/.test(ddmmaaaa)) return false;
  const dia = Number(ddmmaaaa.slice(0, 2));
  const mes = Number(ddmmaaaa.slice(2, 4));
  const ano = Number(ddmmaaaa.slice(4, 8));
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

/**
 * Valida a estrutura e as regras principais de um arquivo CNAB 240 de cobrança.
 *
 * Regras verificadas:
 *  - todas as linhas com 240 posições
 *  - ordem dos registros: header de arquivo → (header de lote → detalhes → trailer de lote)+ → trailer de arquivo
 *  - mesmo código de banco em todas as linhas
 *  - numeração de lote consistente e sequencial dos detalhes dentro do lote
 *  - totalizadores dos trailers (registros por lote, lotes e registros do arquivo)
 *  - Segmento P: datas válidas, valor numérico e maior que zero
 *  - Segmento Q: CPF/CNPJ do pagador com dígito verificador válido, UF existente
 *  - Segmento P sempre seguido do seu Segmento Q
 */
export function validarCnab240(conteudo: string): ResultadoCnab {
  const linhas = conteudo.replace(/\r\n/g, '\n').split('\n');
  while (linhas.length && linhas[linhas.length - 1] === '') linhas.pop();

  const ocorrencias: Ocorrencia[] = [];
  const add = (linha: number, codigo: string, mensagem: string, campo?: Campo, severidade: Severidade = 'erro') =>
    ocorrencias.push({
      linha,
      codigo,
      severidade,
      mensagem,
      ...(campo ? { campo: campo.nome, posicao: `${campo.inicio}-${campo.fim}` } : {}),
    });

  const totais = { linhas: linhas.length, lotes: 0, titulos: 0, valorTotal: 0 };

  if (linhas.length === 0) {
    add(0, 'ARQUIVO_VAZIO', 'Arquivo vazio');
    return { valido: false, tipo: 'desconhecido', banco: null, totais, ocorrencias };
  }

  // 1) Tamanho de linha — sem isso as demais posições não fazem sentido.
  linhas.forEach((l, i) => {
    if (l.length !== TAMANHO_LINHA) {
      add(i + 1, 'TAMANHO_LINHA', `Linha com ${l.length} posições; o CNAB 240 exige ${TAMANHO_LINHA}`);
    }
  });
  if (ocorrencias.length) {
    return { valido: false, tipo: 'desconhecido', banco: null, totais, ocorrencias };
  }

  const banco = ler(linhas[0]!, CONTROLE.banco);
  const codigoRR = ler(linhas[0]!, HEADER_ARQUIVO.codigoRemessaRetorno);
  const tipo = codigoRR === '1' ? 'remessa' : codigoRR === '2' ? 'retorno' : 'desconhecido';

  // 2) Header e trailer de arquivo.
  if (ler(linhas[0]!, CONTROLE.tipoRegistro) !== TIPO_REGISTRO.HEADER_ARQUIVO) {
    add(1, 'HEADER_ARQUIVO_AUSENTE', 'A primeira linha deve ser o header de arquivo (tipo 0)', CONTROLE.tipoRegistro);
  }
  if (tipo === 'desconhecido') {
    add(1, 'CODIGO_REMESSA_RETORNO', `Código remessa/retorno deve ser 1 ou 2, encontrado "${codigoRR}"`, HEADER_ARQUIVO.codigoRemessaRetorno);
  }
  if (!dataValida(ler(linhas[0]!, HEADER_ARQUIVO.dataGeracao))) {
    add(1, 'DATA_INVALIDA', 'Data de geração do arquivo inválida', HEADER_ARQUIVO.dataGeracao);
  }

  const ultima = linhas.length;
  if (ler(linhas[ultima - 1]!, CONTROLE.tipoRegistro) !== TIPO_REGISTRO.TRAILER_ARQUIVO) {
    add(ultima, 'TRAILER_ARQUIVO_AUSENTE', 'A última linha deve ser o trailer de arquivo (tipo 9)', CONTROLE.tipoRegistro);
  }

  // 3) Percorre os lotes.
  let loteAtual: { numero: string; linhaInicio: number; registros: number; sequencial: number } | null = null;
  let esperaSegmentoQ: number | null = null;

  for (let i = 1; i < linhas.length - 1; i++) {
    const l = linhas[i]!;
    const n = i + 1;
    const tipoReg = ler(l, CONTROLE.tipoRegistro);
    const lote = ler(l, CONTROLE.lote);

    if (ler(l, CONTROLE.banco) !== banco) {
      add(n, 'BANCO_DIVERGENTE', `Banco "${ler(l, CONTROLE.banco)}" diferente do header de arquivo ("${banco}")`, CONTROLE.banco);
    }

    if (esperaSegmentoQ !== null && !(tipoReg === TIPO_REGISTRO.DETALHE && ler(l, DETALHE.segmento) === 'Q')) {
      add(esperaSegmentoQ, 'SEGMENTO_Q_AUSENTE', 'Segmento P sem o Segmento Q correspondente na linha seguinte');
      esperaSegmentoQ = null;
    }

    switch (tipoReg) {
      case TIPO_REGISTRO.HEADER_LOTE: {
        if (loteAtual) add(n, 'LOTE_NAO_FECHADO', `Lote ${loteAtual.numero} não foi fechado com trailer de lote`);
        totais.lotes++;
        const esperado = String(totais.lotes).padStart(4, '0');
        if (lote !== esperado) {
          add(n, 'NUMERO_LOTE', `Número do lote deve ser ${esperado}, encontrado ${lote}`, CONTROLE.lote);
        }
        const op = ler(l, HEADER_LOTE.tipoOperacao);
        const opEsperada = tipo === 'remessa' ? 'R' : tipo === 'retorno' ? 'T' : null;
        if (opEsperada && op !== opEsperada) {
          add(n, 'TIPO_OPERACAO', `Tipo de operação deve ser "${opEsperada}" em arquivo de ${tipo}, encontrado "${op}"`, HEADER_LOTE.tipoOperacao);
        }
        loteAtual = { numero: lote, linhaInicio: n, registros: 1, sequencial: 0 };
        break;
      }

      case TIPO_REGISTRO.DETALHE: {
        if (!loteAtual) {
          add(n, 'DETALHE_FORA_DE_LOTE', 'Registro de detalhe fora de um lote (sem header de lote antes)');
          break;
        }
        loteAtual.registros++;
        loteAtual.sequencial++;
        if (lote !== loteAtual.numero) {
          add(n, 'NUMERO_LOTE', `Detalhe com lote ${lote} dentro do lote ${loteAtual.numero}`, CONTROLE.lote);
        }
        const seq = ler(l, DETALHE.sequencialRegistro);
        const seqEsperado = String(loteAtual.sequencial).padStart(5, '0');
        if (seq !== seqEsperado) {
          add(n, 'SEQUENCIAL_REGISTRO', `Sequencial do registro deve ser ${seqEsperado}, encontrado ${seq}`, DETALHE.sequencialRegistro);
        }
        const segmento = ler(l, DETALHE.segmento);
        if (segmento === 'P') {
          validarSegmentoP(l, n, add, totais);
          esperaSegmentoQ = n;
        } else if (segmento === 'Q') {
          validarSegmentoQ(l, n, add);
          esperaSegmentoQ = null;
        }
        break;
      }

      case TIPO_REGISTRO.TRAILER_LOTE: {
        if (!loteAtual) {
          add(n, 'TRAILER_SEM_LOTE', 'Trailer de lote sem header de lote correspondente');
          break;
        }
        loteAtual.registros++;
        const informado = Number(ler(l, TRAILER_LOTE.quantidadeRegistros));
        if (informado !== loteAtual.registros) {
          add(n, 'TOTAL_REGISTROS_LOTE', `Trailer do lote informa ${informado} registros, mas o lote tem ${loteAtual.registros}`, TRAILER_LOTE.quantidadeRegistros);
        }
        loteAtual = null;
        break;
      }

      default:
        add(n, 'TIPO_REGISTRO_INVALIDO', `Tipo de registro inesperado "${tipoReg}" no meio do arquivo`, CONTROLE.tipoRegistro);
    }
  }

  if (esperaSegmentoQ !== null) {
    add(esperaSegmentoQ, 'SEGMENTO_Q_AUSENTE', 'Segmento P sem o Segmento Q correspondente na linha seguinte');
  }
  if (loteAtual) add(ultima, 'LOTE_NAO_FECHADO', `Lote ${loteAtual.numero} não foi fechado com trailer de lote`);

  // 4) Totalizadores do trailer de arquivo.
  const trailer = linhas[ultima - 1]!;
  const lotesInformados = Number(ler(trailer, TRAILER_ARQUIVO.quantidadeLotes));
  const registrosInformados = Number(ler(trailer, TRAILER_ARQUIVO.quantidadeRegistros));
  if (lotesInformados !== totais.lotes) {
    add(ultima, 'TOTAL_LOTES', `Trailer informa ${lotesInformados} lotes, mas o arquivo tem ${totais.lotes}`, TRAILER_ARQUIVO.quantidadeLotes);
  }
  if (registrosInformados !== linhas.length) {
    add(ultima, 'TOTAL_REGISTROS_ARQUIVO', `Trailer informa ${registrosInformados} registros, mas o arquivo tem ${linhas.length}`, TRAILER_ARQUIVO.quantidadeRegistros);
  }

  totais.valorTotal = Math.round(totais.valorTotal * 100) / 100;
  const valido = !ocorrencias.some((o) => o.severidade === 'erro');
  return { valido, tipo, banco, totais, ocorrencias };
}

type Add = (linha: number, codigo: string, mensagem: string, campo?: Campo, severidade?: Severidade) => void;

function validarSegmentoP(l: string, n: number, add: Add, totais: ResultadoCnab['totais']) {
  totais.titulos++;

  const venc = ler(l, SEGMENTO_P.vencimento);
  if (!dataValida(venc)) add(n, 'DATA_INVALIDA', `Data de vencimento inválida: "${venc}"`, SEGMENTO_P.vencimento);

  const emissao = ler(l, SEGMENTO_P.dataEmissao);
  if (!dataValida(emissao)) add(n, 'DATA_INVALIDA', `Data de emissão inválida: "${emissao}"`, SEGMENTO_P.dataEmissao);

  const valor = ler(l, SEGMENTO_P.valor);
  if (!/^\d{15}$/.test(valor)) {
    add(n, 'VALOR_INVALIDO', `Valor do título deve ser numérico, encontrado "${valor}"`, SEGMENTO_P.valor);
  } else if (Number(valor) === 0) {
    add(n, 'VALOR_ZERADO', 'Valor do título não pode ser zero', SEGMENTO_P.valor);
  } else {
    totais.valorTotal += Number(valor) / 100;
  }

  if (!ler(l, SEGMENTO_P.numeroDocumento).trim()) {
    add(n, 'NUMERO_DOCUMENTO_VAZIO', 'Número do documento (seu número) não informado', SEGMENTO_P.numeroDocumento, 'aviso');
  }
}

function validarSegmentoQ(l: string, n: number, add: Add) {
  const tipoInsc = ler(l, SEGMENTO_Q.tipoInscricaoPagador);
  const insc = ler(l, SEGMENTO_Q.inscricaoPagador);

  if (tipoInsc === '1') {
    if (!isCpfValido(insc.slice(-11))) add(n, 'CPF_INVALIDO', `CPF do pagador inválido: ${insc.slice(-11)}`, SEGMENTO_Q.inscricaoPagador);
  } else if (tipoInsc === '2') {
    if (!isCnpjValido(insc.slice(-14))) add(n, 'CNPJ_INVALIDO', `CNPJ do pagador inválido: ${insc.slice(-14)}`, SEGMENTO_Q.inscricaoPagador);
  } else {
    add(n, 'TIPO_INSCRICAO', `Tipo de inscrição do pagador deve ser 1 (CPF) ou 2 (CNPJ), encontrado "${tipoInsc}"`, SEGMENTO_Q.tipoInscricaoPagador);
  }

  if (!ler(l, SEGMENTO_Q.nomePagador).trim()) {
    add(n, 'NOME_PAGADOR_VAZIO', 'Nome do pagador não informado', SEGMENTO_Q.nomePagador);
  }

  const uf = ler(l, SEGMENTO_Q.uf);
  if (!UFS.has(uf)) add(n, 'UF_INVALIDA', `UF do pagador inválida: "${uf}"`, SEGMENTO_Q.uf);

  const cep = ler(l, SEGMENTO_Q.cep) + ler(l, SEGMENTO_Q.sufixoCep);
  if (!/^\d{8}$/.test(cep)) add(n, 'CEP_INVALIDO', `CEP do pagador inválido: "${cep}"`, SEGMENTO_Q.cep);
}
