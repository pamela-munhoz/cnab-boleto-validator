import { writeFileSync } from 'node:fs';
import { gerarRemessa, tituloPadrao } from '../src/cnab240/builder';
import { alterarCampo } from '../src/cnab240/builder';
import { SEGMENTO_Q, TRAILER_LOTE } from '../src/cnab240/layout';

/**
 * Gera os arquivos de exemplo da pasta examples/ (todos com dados fictícios).
 */
const valido = gerarRemessa({
  lotes: [
    [
      tituloPadrao({ numeroDocumento: 'NF000101', valorCentavos: 15_090 }),
      tituloPadrao({
        numeroDocumento: 'NF000102',
        valorCentavos: 239_900,
        pagador: { tipo: '2', documento: '11222333000181', nome: 'Comercio Ficticio ME', cep: '01310100', uf: 'SP' },
      }),
    ],
  ],
});

let comErros = alterarCampo(valido, 4, SEGMENTO_Q.inscricaoPagador, '000052998224724');
comErros = alterarCampo(comErros, 7, TRAILER_LOTE.quantidadeRegistros, '000005');

writeFileSync('examples/remessa-valida.rem', valido, 'latin1');
writeFileSync('examples/remessa-com-erros.rem', comErros, 'latin1');
console.log('Exemplos gerados em examples/');
