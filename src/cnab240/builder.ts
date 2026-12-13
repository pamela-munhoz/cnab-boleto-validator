import {
  CONTROLE,
  DETALHE,
  HEADER_ARQUIVO,
  HEADER_LOTE,
  SEGMENTO_P,
  SEGMENTO_Q,
  TAMANHO_LINHA,
  TRAILER_ARQUIVO,
  TRAILER_LOTE,
  escrever,
  type Campo,
} from './layout';

/**
 * Test Data Builder para arquivos CNAB 240 de remessa de cobrança.
 *
 * Gera arquivos estruturalmente válidos com dados 100% fictícios. Nos testes,
 * partimos de um arquivo válido e alteramos UM campo por vez, garantindo que
 * cada regra do validador seja exercitada de forma isolada.
 */

export type Titulo = {
  numeroDocumento: string;
  nossoNumero: string;
  vencimento: string; // DDMMAAAA
  emissao: string; // DDMMAAAA
  valorCentavos: number;
  pagador: { tipo: '1' | '2'; documento: string; nome: string; cep: string; uf: string };
};

type Opcoes = {
  banco?: string;
  dataGeracao?: string;
  lotes?: Titulo[][];
};

const brancos = (n: number) => ' '.repeat(n);
const num = (v: number | string, tam: number) => String(v).padStart(tam, '0');
const alfa = (v: string, tam: number) => v.toUpperCase().slice(0, tam).padEnd(tam, ' ');

function linhaBase(banco: string, lote: string, tipo: string): string {
  let l = brancos(TAMANHO_LINHA);
  l = escrever(l, CONTROLE.banco, banco);
  l = escrever(l, CONTROLE.lote, lote);
  l = escrever(l, CONTROLE.tipoRegistro, tipo);
  return l;
}

const set = (l: string, campo: Campo, valor: string) => escrever(l, campo, valor);

export const tituloPadrao = (sobrescrever: Partial<Titulo> = {}): Titulo => ({
  numeroDocumento: 'NF000123',
  nossoNumero: '00000000000000000123',
  vencimento: '15012027',
  emissao: '10122026',
  valorCentavos: 15_090,
  pagador: { tipo: '1', documento: '52998224725', nome: 'Maria da Silva Teste', cep: '15200000', uf: 'SP' },
  ...sobrescrever,
});

export function gerarRemessa(opcoes: Opcoes = {}): string {
  const banco = opcoes.banco ?? '001';
  const dataGeracao = opcoes.dataGeracao ?? '13122026';
  const lotes = opcoes.lotes ?? [[tituloPadrao()]];

  const linhas: string[] = [];

  // Header de arquivo
  let h = linhaBase(banco, '0000', '0');
  h = set(h, HEADER_ARQUIVO.tipoInscricaoEmpresa, '2');
  h = set(h, HEADER_ARQUIVO.inscricaoEmpresa, '11222333000181');
  h = set(h, HEADER_ARQUIVO.nomeEmpresa, alfa('EMPRESA FICTICIA LTDA', 30));
  h = set(h, HEADER_ARQUIVO.nomeBanco, alfa('BANCO TESTE', 30));
  h = set(h, HEADER_ARQUIVO.codigoRemessaRetorno, '1');
  h = set(h, HEADER_ARQUIVO.dataGeracao, dataGeracao);
  h = set(h, HEADER_ARQUIVO.sequencialArquivo, num(1, 6));
  h = set(h, HEADER_ARQUIVO.versaoLayout, '107');
  linhas.push(h);

  lotes.forEach((titulos, idx) => {
    const lote = num(idx + 1, 4);

    let hl = linhaBase(banco, lote, '1');
    hl = set(hl, HEADER_LOTE.tipoOperacao, 'R');
    hl = set(hl, HEADER_LOTE.tipoServico, '01');
    hl = set(hl, HEADER_LOTE.versaoLayout, '060');
    linhas.push(hl);

    let seq = 0;
    for (const t of titulos) {
      let p = linhaBase(banco, lote, '3');
      p = set(p, DETALHE.sequencialRegistro, num(++seq, 5));
      p = set(p, DETALHE.segmento, 'P');
      p = set(p, DETALHE.codigoMovimento, '01');
      p = set(p, SEGMENTO_P.nossoNumero, alfa(t.nossoNumero, 20));
      p = set(p, SEGMENTO_P.numeroDocumento, alfa(t.numeroDocumento, 15));
      p = set(p, SEGMENTO_P.vencimento, t.vencimento);
      p = set(p, SEGMENTO_P.valor, num(t.valorCentavos, 15));
      p = set(p, SEGMENTO_P.dataEmissao, t.emissao);
      linhas.push(p);

      let q = linhaBase(banco, lote, '3');
      q = set(q, DETALHE.sequencialRegistro, num(++seq, 5));
      q = set(q, DETALHE.segmento, 'Q');
      q = set(q, DETALHE.codigoMovimento, '01');
      q = set(q, SEGMENTO_Q.tipoInscricaoPagador, t.pagador.tipo);
      q = set(q, SEGMENTO_Q.inscricaoPagador, num(t.pagador.documento, 15));
      q = set(q, SEGMENTO_Q.nomePagador, alfa(t.pagador.nome, 40));
      q = set(q, SEGMENTO_Q.cep, t.pagador.cep.slice(0, 5));
      q = set(q, SEGMENTO_Q.sufixoCep, t.pagador.cep.slice(5, 8));
      q = set(q, SEGMENTO_Q.uf, t.pagador.uf);
      linhas.push(q);
    }

    let tl = linhaBase(banco, lote, '5');
    tl = set(tl, TRAILER_LOTE.quantidadeRegistros, num(titulos.length * 2 + 2, 6));
    linhas.push(tl);
  });

  let t = linhaBase(banco, '9999', '9');
  t = set(t, TRAILER_ARQUIVO.quantidadeLotes, num(lotes.length, 6));
  t = set(t, TRAILER_ARQUIVO.quantidadeRegistros, num(linhas.length + 1, 6));
  linhas.push(t);

  return linhas.join('\r\n') + '\r\n';
}

/** Substitui um campo em uma linha específica (base 1) — para criar cenários inválidos. */
export function alterarCampo(arquivo: string, numeroLinha: number, campo: Campo, valor: string): string {
  const linhas = arquivo.split('\r\n');
  linhas[numeroLinha - 1] = escrever(linhas[numeroLinha - 1]!, campo, valor);
  return linhas.join('\r\n');
}
