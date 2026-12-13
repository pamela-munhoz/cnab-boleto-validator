#!/usr/bin/env tsx
import { readFileSync } from 'node:fs';
import { validarCnab240 } from './cnab240/validator';
import { formatarLinhaDigitavel, validarLinhaDigitavel } from './boleto/boleto';

/**
 * Uso:
 *   npm run validate -- caminho/arquivo.rem         → valida um arquivo CNAB 240
 *   npm run validate -- --boleto "<linha digitável>" → valida uma linha digitável
 *
 * Código de saída 1 quando há erros — permite usar o validador em pipelines.
 */

const args = process.argv.slice(2);
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

if (args[0] === '--boleto' && args[1]) {
  const r = validarLinhaDigitavel(args[1]);
  if (r.valido) {
    const { banco, valor, vencimento } = r.dados;
    console.log(`✅ Linha digitável válida: ${formatarLinhaDigitavel(args[1])}`);
    console.log(`   Banco ${banco} | Valor ${brl(valor)} | Vencimento ${vencimento?.toISOString().slice(0, 10) ?? 'sem vencimento'}`);
    console.log(`   Código de barras: ${r.codigoBarras}`);
  } else {
    console.log('❌ Linha digitável inválida:');
    r.erros.forEach((e) => console.log(`   - ${e}`));
    process.exitCode = 1;
  }
} else if (args[0]) {
  const resultado = validarCnab240(readFileSync(args[0], 'latin1'));
  const { totais } = resultado;

  console.log(`Arquivo: ${args[0]}`);
  console.log(`Tipo: ${resultado.tipo} | Banco: ${resultado.banco ?? '-'} | Linhas: ${totais.linhas} | Lotes: ${totais.lotes}`);
  console.log(`Títulos: ${totais.titulos} | Valor total: ${brl(totais.valorTotal)}\n`);

  if (resultado.ocorrencias.length === 0) {
    console.log('✅ Nenhuma inconsistência encontrada.');
  } else {
    for (const o of resultado.ocorrencias) {
      const icone = o.severidade === 'erro' ? '❌' : '⚠️ ';
      const pos = o.posicao ? ` [pos. ${o.posicao}]` : '';
      console.log(`${icone} Linha ${o.linha}${pos} ${o.codigo}: ${o.mensagem}`);
    }
  }
  if (!resultado.valido) process.exitCode = 1;
} else {
  console.log('Uso: npm run validate -- <arquivo.rem> | --boleto "<linha digitável>"');
  process.exitCode = 2;
}
