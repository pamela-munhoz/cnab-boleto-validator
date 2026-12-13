# 🏦 CNAB & Boleto Validator

![CI](https://github.com/pamela-munhoz/cnab-boleto-validator/actions/workflows/ci.yml/badge.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-94%20testes-6E9F18?logo=vitest&logoColor=white)
![Cobertura](https://img.shields.io/badge/cobertura-100%25%20linhas-brightgreen)

Validador de **arquivos CNAB 240 (padrão FEBRABAN)** e de **boletos bancários** (linha digitável e código de barras), escrito em TypeScript e coberto por **testes unitários, data-driven e property-based**.

Nasceu da minha experiência testando o módulo financeiro de um ERP (integração bancária, remessa e retorno CNAB, geração de boletos): erros nesses arquivos só aparecem quando o banco rejeita a remessa, e encontrar *qual* campo de *qual* das 240 posições está errado é trabalho manual e demorado. Aqui a ideia é transformar esse conhecimento em regras automatizadas.

> Todos os dados deste repositório são **fictícios**. Nenhum arquivo real de cliente ou de empresa foi utilizado.

---

## ✨ O que faz

### Boleto bancário
- Valida a **linha digitável** (47 dígitos): DV dos campos 1, 2 e 3 (**módulo 10**) e DV geral (**módulo 11**)
- Converte **linha digitável ↔ código de barras**
- Extrai **banco, valor e vencimento**
- Trata a **virada do fator de vencimento** (o fator chegou a 9999 em 21/02/2025 e voltou para 1000 em 22/02/2025), escolhendo o ciclo mais próximo da data de referência
- Monta códigos de barras válidos (útil para gerar massa de teste)

### CNAB 240 (cobrança)
| Regra | Código da ocorrência |
|---|---|
| Linhas com exatamente 240 posições | `TAMANHO_LINHA` |
| Header de arquivo (0) no início e trailer (9) no fim | `HEADER_ARQUIVO_AUSENTE`, `TRAILER_ARQUIVO_AUSENTE` |
| Lotes abertos e fechados corretamente (1 → 3 → 5) | `LOTE_NAO_FECHADO`, `DETALHE_FORA_DE_LOTE`, `TRAILER_SEM_LOTE` |
| Mesmo banco em todas as linhas | `BANCO_DIVERGENTE` |
| Numeração de lote e sequencial dos detalhes | `NUMERO_LOTE`, `SEQUENCIAL_REGISTRO` |
| Tipo de operação compatível com remessa/retorno | `TIPO_OPERACAO`, `CODIGO_REMESSA_RETORNO` |
| Segmento P: datas reais, valor numérico e maior que zero | `DATA_INVALIDA`, `VALOR_INVALIDO`, `VALOR_ZERADO` |
| Segmento Q: CPF/CNPJ com DV válido, nome, CEP e UF | `CPF_INVALIDO`, `CNPJ_INVALIDO`, `UF_INVALIDA`, `CEP_INVALIDO` |
| Todo Segmento P seguido do seu Segmento Q | `SEGMENTO_Q_AUSENTE` |
| Totalizadores dos trailers de lote e de arquivo | `TOTAL_REGISTROS_LOTE`, `TOTAL_LOTES`, `TOTAL_REGISTROS_ARQUIVO` |

Cada ocorrência informa **linha, campo e posição** (ex.: `Linha 4 [pos. 19-33] CPF_INVALIDO`), no mesmo formato dos manuais dos bancos, e tem severidade `erro` ou `aviso`.

---

## 🚀 Como usar

```bash
npm ci

# Validar um arquivo CNAB 240
npm run validate -- examples/remessa-valida.rem
npm run validate -- examples/remessa-com-erros.rem

# Validar uma linha digitável
npm run validate -- --boleto "00190.50095 40144.816069 06809.350314 3 37370000000100"
```

Exemplo de saída:

```
Arquivo: examples/remessa-com-erros.rem
Tipo: remessa | Banco: 001 | Linhas: 8 | Lotes: 1
Títulos: 2 | Valor total: R$ 2.549,90

❌ Linha 4 [pos. 19-33] CPF_INVALIDO: CPF do pagador inválido: 52998224724
❌ Linha 7 [pos. 18-23] TOTAL_REGISTROS_LOTE: Trailer do lote informa 5 registros, mas o lote tem 6
```

A CLI retorna **exit code 1** quando há erros, então pode ser usada como etapa de um pipeline antes de enviar a remessa ao banco.

Também pode ser usado como biblioteca:

```ts
import { validarCnab240, validarLinhaDigitavel } from './src';

const resultado = validarCnab240(conteudoDoArquivo);
if (!resultado.valido) console.table(resultado.ocorrencias);
```

---

## 🧪 Estratégia de testes

**94 testes · 100% de cobertura de linhas** (o CI falha abaixo de 90%).

```bash
npm test          # roda a suíte
npm run coverage  # com relatório de cobertura
```

- **Test Data Builder para CNAB.** `gerarRemessa()` cria um arquivo 240 válido com dados fictícios. Cada teste parte desse arquivo e quebra **uma única regra** com `alterarCampo()`, provando que o validador detecta exatamente aquele problema e nada além dele.
- **Data-driven.** As regras de campo são uma tabela de 20 cenários (`linha`, `campo`, `valor`, `código esperado`), então um novo cenário é uma linha a mais.
- **Property-based testing com [fast-check](https://fast-check.dev).** Em vez de poucos exemplos fixos, o teste gera centenas de boletos aleatórios e verifica propriedades que precisam valer para **todos**:
  - todo boleto montado é válido e preserva valor e vencimento;
  - código de barras → linha digitável → código de barras devolve sempre o original;
  - alterar qualquer dígito dos campos 1 a 4 sempre invalida a linha;
  - todo CPF/CNPJ gerado com os DVs calculados é aceito.
- **Exemplo real como âncora.** O exemplo público do Banco do Brasil (R$ 1,00, vencimento 31/12/2007) garante que as regras batem com o mundo real, e não só com o próprio código.
- **CLI testada de ponta a ponta**, incluindo os exit codes.

### 🔎 Um achado do property-based testing

O fast-check encontrou um caso em que **um boleto com o valor adulterado continuava sendo considerado válido**.

A investigação mostrou que não era um bug do código, e sim **uma limitação do próprio padrão FEBRABAN**. O campo 5 da linha digitável (vencimento + valor) não tem DV próprio: ele é protegido apenas pelo DV geral (módulo 11). E a regra converte os resultados 0, 10 e 11 em `1`, então sequências diferentes podem gerar o mesmo DV.

Na prática, **quando o DV geral é 1**, uma alteração no valor pode passar pela validação de dígitos. Esse comportamento ficou documentado em testes (`tests/boleto.test.ts`) com o contraexemplo concreto. A lição é que validar o DV não substitui conferir o valor com o sistema de origem.

---

## 🧱 Estrutura

```
src/
├── boleto/
│   ├── boleto.ts            # linha digitável, código de barras, montagem e validação
│   └── fatorVencimento.ts   # fator ↔ data, incluindo a virada de 2025
├── cnab240/
│   ├── layout.ts            # posições dos campos (base 1, como no manual FEBRABAN)
│   ├── validator.ts         # regras e ocorrências
│   └── builder.ts           # gerador de massa de teste
├── utils/
│   ├── modulo.ts            # módulo 10 e módulo 11
│   └── documento.ts         # CPF e CNPJ
└── cli.ts
tests/                        # Vitest + fast-check
examples/                     # arquivos .rem fictícios (válido e com erros)
```

## 🗺️ Próximos passos
- Segmentos de retorno (T e U) com conciliação de valores pagos
- CNAB 400
- Guias de arrecadação (código de barras iniciado por 8)

---

## 👩‍💻 Sobre mim

Sou **Pâmela Munhoz**, Analista de Testes em uma empresa de ERP de gestão (estoque, financeiro e fiscal). No financeiro, testo integração bancária, arquivos CNAB, extratos OFX e geração de boletos.

[LinkedIn](https://www.linkedin.com/in/p%C3%A2mela-munhoz-09b983170/) · [GitHub](https://github.com/pamela-munhoz) · [Outro projeto: playwright-e2e-framework](https://github.com/pamela-munhoz/playwright-e2e-framework)
