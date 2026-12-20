# Interface

O mapa permanece na única tela da aplicação. A interface oferece quatro entradas principais: Resumo, Ranking, Comparar e Filtros. Ao abrir uma ferramenta, a barra de período é recolhida visualmente; análises baseadas em BOs oferecem acesso direto para alterar o período e voltar ao mapa.

## Explorar

- Buscar uma cidade ou selecioná-la no mapa; o nome e o nível territorial ficam no cartão.
- Um único card flutuante fica aberto por vez: abrir outro hover ou popup fecha o anterior. Trocar de cidade, bairro, período ou filtros fecha os detalhes antigos. Arrastar remove os cards de hover; o popup de uma célula continua disponível durante o redesenho do mapa.
- Usar o seletor de bairros oficiais quando disponível. A busca por nomes da SSP é uma opção separada, aberta inicialmente onde falta malha.
- Selecionar o tipo de ocorrência no cartão ou em Filtros. A composição também funciona como filtro, com remoção explícita e indicação do recorte ativo.
- Escolher ano pelos atalhos ou meses pelos campos nativos e slider. Os atalhos continuam visíveis com datas personalizadas fechadas.
- Alternar entre pontos, mapa de calor e contagem por áreas. A legenda explica o significado das cores do modo atual; tamanho da área/raio e opções detalhadas ficam recolhidos.

## Analisar

Resumo apresenta os crimes mais frequentes e a evolução. Ranking começa por cidades/ano, busca e ordenação; filtros adicionais e método ficam em Refinar comparação. Comparar permite adicionar cidades pelo nome, com limite de quatro e validação de repetidas. A tabela prioriza taxas por 100 mil habitantes; contagens, área e densidade podem ser reveladas, e a exportação continua completa. Duas cidades cabem sem rolagem horizontal; para três ou quatro, há orientação de rolagem e rótulos fixos. Concentração no tempo e relações entre indicadores ficam em Mais análises.

Fonte, cobertura, denominadores e limitações permanecem acessíveis. O índice municipal e a quantidade de BOs por bairro continuam conceitos distintos. Esta alteração não muda os cálculos nem os dados de origem.

Passar o cursor sobre uma bandeira do ranking abre uma prévia ampliada com o nome do município e os créditos. A prévia também aparece ao focar a cidade pelo teclado, cabe na janela e fecha ao sair, trocar de ferramenta ou atualizar a tabela. Nas linhas de bairros, a bandeira continua identificando o município. Ela compartilha a regra de um único helper com os cards do mapa.

## Celular e acessibilidade

O cartão de local recolhe ao escolher cidade ou bairro, deixando a região visível. Ver bairros/Ver resumo expande o conteúdo; Recolher retorna ao mapa. O enquadramento considera os controles que ocupam a janela. Com uma análise aberta, a navegação da própria ferramenta substitui a navegação repetida do cabeçalho.

Seletores têm rótulos, modos e filtros comunicam estado, meses têm limites explícitos e as opções adicionais funcionam com teclado. Escape fecha primeiro o menu adicional; as setas navegam nas abas visíveis. Testes verificam esses fluxos em desktop e viewport móvel; capturas reais complementam a validação funcional.
