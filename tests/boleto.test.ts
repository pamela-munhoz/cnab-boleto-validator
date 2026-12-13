import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  codigoBarrasParaLinha,
  formatarLinhaDigitavel,
  linhaParaCodigoBarras,
  montarCodigoBarras,
  validarCodigoBarras,
  validarLinhaDigitavel,
} from '../src/boleto/boleto';

// Exemplo público e amplamente usado do Banco do Brasil (R$ 1,00 com vencimento em 31/12/2007)
const LINHA_BB = '00190500954014481606906809350314337370000000100';
const CODIGO_BB = '00193373700000001000500940144816060680935031';
const REF_2008 = new Date('2008-01-01T00:00:00Z');

describe('linha digitável', () => {
  it('valida e extrai banco, valor e vencimento do exemplo do Banco do Brasil', () => {
    const r = validarLinhaDigitavel(LINHA_BB, REF_2008);

    expect(r.valido).toBe(true);
    if (!r.valido) return;
    expect(r.codigoBarras).toBe(CODIGO_BB);
    expect(r.dados).toMatchObject({ banco: '001', moeda: '9', valor: 1, fatorVencimento: 3737 });
    expect(r.dados.vencimento?.toISOString().slice(0, 10)).toBe('2007-12-31');
  });

  it('aceita a linha formatada com pontos e espaços', () => {
    expect(validarLinhaDigitavel(formatarLinhaDigitavel(LINHA_BB), REF_2008).valido).toBe(true);
  });

  it('formata no padrão impresso do boleto', () => {
    expect(formatarLinhaDigitavel(LINHA_BB)).toBe('00190.50095 40144.816069 06809.350314 3 37370000000100');
  });

  it.each([
    ['DV do campo 1', 9, 'DV do campo 1 inválido'],
    ['DV do campo 2', 20, 'DV do campo 2 inválido'],
    ['DV do campo 3', 31, 'DV do campo 3 inválido'],
    ['DV geral', 32, 'DV geral inválido'],
  ])('detecta erro no %s', (_caso, posicao, mensagem) => {
    const digito = LINHA_BB[posicao] === '9' ? '0' : String(Number(LINHA_BB[posicao]) + 1);
    const adulterada = LINHA_BB.slice(0, posicao) + digito + LINHA_BB.slice(posicao + 1);

    const r = validarLinhaDigitavel(adulterada);
    expect(r.valido).toBe(false);
    if (!r.valido) expect(r.erros.join(' ')).toContain(mensagem);
  });

  it('detecta valor adulterado pelo DV geral (campo 5 não tem DV próprio)', () => {
    const adulterada = LINHA_BB.slice(0, 46) + '1';
    const r = validarLinhaDigitavel(adulterada);
    expect(r.valido).toBe(false);
  });

  it.each([
    ['curta', '0019050095'],
    ['com letras', 'A'.repeat(47)],
  ])('rejeita linha %s', (_caso, linha) => {
    const r = validarLinhaDigitavel(linha);
    expect(r.valido).toBe(false);
    if (!r.valido) expect(r.erros[0]).toContain('47 dígitos');
  });
});

describe('código de barras', () => {
  it('converte código de barras ↔ linha digitável', () => {
    expect(codigoBarrasParaLinha(CODIGO_BB)).toBe(LINHA_BB);
    expect(linhaParaCodigoBarras(LINHA_BB)).toBe(CODIGO_BB);
  });

  it('rejeita guia de arrecadação (código iniciado por 8)', () => {
    const r = validarCodigoBarras('8' + '0'.repeat(43));
    expect(r.valido).toBe(false);
    if (!r.valido) expect(r.erros[0]).toContain('arrecadação');
  });

  it('rejeita código de moeda diferente de 9', () => {
    const semDv = '0010' + '3737' + '0000000100' + '0500940144816060680935031';
    const comDv = montarDvManual(semDv);
    const r = validarCodigoBarras(comDv);
    expect(r.valido).toBe(false);
    if (!r.valido) expect(r.erros.join(' ')).toContain('moeda');
  });

  it('monta código de barras válido com vencimento e valor', () => {
    const codigo = montarCodigoBarras({
      banco: '341',
      vencimento: new Date('2027-01-15T00:00:00Z'),
      valor: 1234.56,
      campoLivre: '1'.repeat(25),
    });
    const r = validarCodigoBarras(codigo, new Date('2026-12-13T00:00:00Z'));

    expect(r.valido).toBe(true);
    if (!r.valido) return;
    expect(r.dados.valor).toBe(1234.56);
    expect(r.dados.vencimento?.toISOString().slice(0, 10)).toBe('2027-01-15');
  });

  it('monta boleto sem vencimento (fator 0000)', () => {
    const codigo = montarCodigoBarras({ banco: '001', vencimento: null, valor: 10, campoLivre: '0'.repeat(25) });
    const r = validarCodigoBarras(codigo);
    expect(r.valido && r.dados.vencimento).toBeNull();
  });

  it.each([
    [{ banco: '1' }, 'Banco'],
    [{ campoLivre: '123' }, 'Campo livre'],
    [{ valor: -1 }, 'Valor'],
  ])('rejeita parâmetros inválidos %o', (sobrescrever, mensagem) => {
    expect(() =>
      montarCodigoBarras({ banco: '001', vencimento: null, valor: 10, campoLivre: '0'.repeat(25), ...sobrescrever }),
    ).toThrow(mensagem);
  });
});

describe('propriedades (property-based testing)', () => {
  const boletoArb = fc.record({
    banco: fc.stringMatching(/^[0-7]\d{2}$/),
    dias: fc.integer({ min: 0, max: 3000 }),
    centavos: fc.integer({ min: 1, max: 9_999_999_999 }),
    campoLivre: fc.stringMatching(/^\d{25}$/),
  });

  type BoletoGerado = { banco: string; dias: number; centavos: number; campoLivre: string };

  const montar = ({ banco, dias, centavos, campoLivre }: BoletoGerado) => {
    const vencimento = new Date(Date.UTC(2025, 2, 1) + dias * 86_400_000);
    return {
      vencimento,
      codigo: montarCodigoBarras({ banco, vencimento, valor: centavos / 100, campoLivre }),
    };
  };

  it('todo boleto montado é válido e preserva valor e vencimento', () => {
    fc.assert(
      fc.property(boletoArb, (b) => {
        const { codigo, vencimento } = montar(b);
        const r = validarLinhaDigitavel(codigoBarrasParaLinha(codigo), vencimento);
        expect(r.valido).toBe(true);
        if (!r.valido) return;
        expect(Math.round(r.dados.valor * 100)).toBe(b.centavos);
        expect(r.dados.vencimento?.getTime()).toBe(vencimento.getTime());
      }),
    );
  });

  it('código de barras → linha → código de barras é sempre idempotente', () => {
    fc.assert(
      fc.property(boletoArb, (b) => {
        const { codigo } = montar(b);
        expect(linhaParaCodigoBarras(codigoBarrasParaLinha(codigo))).toBe(codigo);
      }),
    );
  });

  const adulterar = (linha: string, pos: number, delta: number) =>
    linha.slice(0, pos) + String((Number(linha[pos]) + delta) % 10) + linha.slice(pos + 1);

  it('alterar qualquer dígito dos campos 1 a 4 invalida a linha digitável', () => {
    fc.assert(
      fc.property(boletoArb, fc.integer({ min: 0, max: 32 }), fc.integer({ min: 1, max: 9 }), (b, pos, delta) => {
        const linha = codigoBarrasParaLinha(montar(b).codigo);
        expect(validarLinhaDigitavel(adulterar(linha, pos, delta)).valido).toBe(false);
      }),
    );
  });

  /**
   * Achado do property-based testing: o campo 5 (vencimento + valor) só é protegido pelo DV geral
   * (módulo 11). Como a regra FEBRABAN converte os resultados 0, 10 e 11 em "1", duas sequências
   * diferentes podem gerar o mesmo DV = 1. Logo, uma adulteração no valor pode passar despercebida —
   * mas SOMENTE quando o DV geral é 1. Este teste documenta essa limitação do próprio padrão.
   */
  it('adulteração no campo 5 só passa despercebida quando o DV geral é 1 (limitação do padrão)', () => {
    fc.assert(
      fc.property(boletoArb, fc.integer({ min: 33, max: 46 }), fc.integer({ min: 1, max: 9 }), (b, pos, delta) => {
        const linha = codigoBarrasParaLinha(montar(b).codigo);
        const r = validarLinhaDigitavel(adulterar(linha, pos, delta));
        if (r.valido) expect(linha[32]).toBe('1');
      }),
    );
  });

  it('exemplo concreto da limitação encontrado pelo fast-check', () => {
    const codigo = montarCodigoBarras({
      banco: '312',
      vencimento: new Date(Date.UTC(2025, 2, 1) + 2488 * 86_400_000),
      valor: 0.13,
      campoLivre: '0751975900361860838034182',
    });
    const linha = codigoBarrasParaLinha(codigo);
    const adulterada = adulterar(linha, 39, 5);

    expect(linha[32]).toBe('1');
    expect(adulterada).not.toBe(linha);
    expect(validarLinhaDigitavel(adulterada).valido).toBe(true);
  });
});

/** Recalcula o DV geral para testar outras regras isoladamente. */
function montarDvManual(semDv43: string): string {
  let soma = 0;
  let peso = 2;
  for (let i = semDv43.length - 1; i >= 0; i--) {
    soma += Number(semDv43[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  let dv = 11 - (soma % 11);
  if (dv === 0 || dv === 10 || dv === 11) dv = 1;
  return semDv43.slice(0, 4) + dv + semDv43.slice(4);
}
