# Busca por código e montadora

Correção de 02/12/2026, reproduzindo o caso do vídeo (1548/001548) e o print de 2362 com Mercedes-Benz ativo.

- Um SKU interno numérico existente é uma identificação exata no catálogo inteiro. Zeros iniciais são equivalentes. Filtros anteriores de montadora, categoria e linha não ocultam essa peça.
- O formulário remove esses filtros da URL ao enviar um SKU exato. O parser no servidor também os desconsidera em URLs antigas, evitando chips e títulos de filtros incompatíveis.
- Quando não existe SKU exato, a consulta continua textual ou por referência original, sem remover zeros da referência. Nesse caso os filtros continuam ativos.
- Montadora é identificada primeiro no campo técnico `ficha.montadora`, incluindo marcas com nomes de modelo e aplicações compartilhadas. Se não houver marca reconhecida, usa-se `ficha.grupo` e depois o campo principal. Não se inferem marcas a partir de fotografias ou descrição comercial.
- As contagens de navegação usam a mesma associação que o filtro. Campos genéricos como “Mangueiras” não viram uma marca de veículo. Os dados importados e os códigos originais não foram reescritos.

Testes de lógica: `npm test` (dados reais de todas as 3.565 peças; sem dependências novas).

Teste de navegação: `python tests/catalog-browser.py http://127.0.0.1:3009` ou informar o domínio publicado. Requer Playwright/Chrome no ambiente de teste. Bloqueia conexões externas ao domínio testado para não enviar rastreamento de teste.
