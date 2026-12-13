import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';

/**
 * Executa a CLI chamando o Node diretamente (sem shell), para que argumentos com
 * espaços — como a linha digitável formatada — cheguem intactos em qualquer sistema operacional.
 */
const run = (...args: string[]) => {
  const r = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout };
};

describe('CLI', () => {
  it('aprova o arquivo de exemplo válido (exit code 0)', () => {
    const { code, out } = run('examples/remessa-valida.rem');
    expect(code).toBe(0);
    expect(out).toContain('Nenhuma inconsistência encontrada');
    expect(out).toContain('Títulos: 2');
  });

  it('aponta os erros do arquivo inválido com linha e posição (exit code 1)', () => {
    const { code, out } = run('examples/remessa-com-erros.rem');
    expect(code).toBe(1);
    expect(out).toContain('Linha 4 [pos. 19-33] CPF_INVALIDO');
    expect(out).toContain('TOTAL_REGISTROS_LOTE');
  });

  it('valida linha digitável', () => {
    const { code, out } = run('--boleto', '00190.50095 40144.816069 06809.350314 3 37370000000100');
    expect(code).toBe(0);
    expect(out).toContain('Linha digitável válida');
  });
});
