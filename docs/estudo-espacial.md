# Estudo espacial: métodos e uso

Abra “Estudo espacial” no cartão ou “Análises → Estudo”. As três seções usam a região inteira e a mesma grade fixa, independentemente do zoom, heatmap ou enquadramento. O tamanho da célula do estudo é escolhido explicitamente: 250 m, 500 m ou 1 km aproximados. A projeção e origem são as descritas em [concentração espacial](concentracao-espacial.md).

## 1. Distribuição por crime

BOs são agregados por célula e categoria principal, sem duplicar registros. A tabela mostra quantidade de BOs, células ocupadas e participação dos BOs no conjunto mais carregado. O filtro global de natureza permite estudar um crime específico; seus resultados continuam usando a categoria principal do BO, conforme o método já documentado.

O corte inicial é o décimo superior das células **com registros**: `ceil(N × 0,1)`. Todas as células empatadas com a contagem de corte são incluídas. Por isso, o conjunto final pode exceder 10%. O resumo informa o número real de células e sua fração; a tabela mostra k/N. Se todas estiverem empatadas, isso é informado, sem vender a seleção como uma concentração diferenciada. Menos de dez células exige cautela com o arredondamento.

Cada categoria usa suas próprias células com registros. Os denominadores podem diferir. O indicador não é percentual da área territorial, índice de risco nem concentração populacional. Células vazias não estão no denominador. Células de borda podem conter apenas parte do recorte. A escala altera o resultado; comparar exige fixar tamanho, período, recorte e tipos.

As primeiras cinco células por contagem podem ser abertas no mapa. Isso é uma lista de consulta; as métricas são calculadas com todas as células, sem amostragem.

## 2. Persistência

Cada mês é elegível quando tem pelo menos 30 BOs, dez células ocupadas e contagens não todas empatadas. Para ele, calcula-se o mesmo conjunto superior, incluindo empates no corte. Meses com zero ou amostra insuficiente permanecem na tabela, com motivo de exclusão; não são apagados do período.

Uma célula é “recorrente” quando está no conjunto superior em pelo menos três meses e em pelo menos 50% dos meses elegíveis. São necessários três meses elegíveis para apresentar recorrência. O denominador é o mesmo para todas as células, inclusive as que não tiveram registros em algum mês. Não se divide apenas pelos meses ativos da célula.

O resumo informa meses elegíveis/selecionados, número de células recorrentes e BOs que elas reuniram no período. Se mais da metade dos meses for excluída, há aviso. A lista mostra até 20 células, ordenadas por quantidade de meses no topo e depois BOs; os totais incluem todas. Clicar abre a célula no mapa, com contagem e composição.

Esses são critérios operacionais descritivos, não testes de significância espacial nem provas de que o crime real seja persistentemente maior ali. Coordenadas repetidas, endereços genéricos e diferenças de geolocalização precisam ser auditados antes de atribuir uma explicação ao padrão.

## 3. Comparação entre regiões

Inicialmente, o estudo compara a região com seu território superior: bairro/distrito com cidade, cidade com estado. A referência inclui a região. É possível salvar até quatro recortes — municípios, bairros, distritos ou bairro textual SSP — para substituir essa comparação inicial.

Os recortes salvos guardam somente a localização. Todos recebem os filtros de crime, período e tamanho de célula atuais. Não se misturam resultados de anos ou escalas diferentes. A tabela apresenta total, média diária, variação da média diária frente aos mesmos meses do ano anterior e concentração espacial. O gráfico mostra BOs/dia em cada mês do período atual.

A comparação histórica segue as regras do [perfil](perfil-da-regiao.md): até 12 meses, mesmos meses do ano anterior, sem substituir histórico ausente por zero nem comparar períodos sobrepostos. Calendário real e anos bissextos são considerados. Base anterior zero é sinalizada.

Recortes podem ter tamanhos e populações diferentes e podem se sobrepor. Não somar totais sobrepostos; médias não são taxas por habitante. Crescimento de BOs localizados não demonstra aumento causal do risco.

## Reprodutibilidade

O CSV usa formato longo e inclui região, unidade territorial, mês, categoria, métrica, valor, unidade, período, célula, fonte e versão dos pontos. Contagens, concentração, elegibilidade mensal, recorrência e evolução são exportadas. As métricas incluem todas as células; as linhas detalhadas de células recorrentes seguem o limite de 20 mostrado na interface.

Os arquivos anteriores são carregados sob demanda. O worker agrega os dados; a interface recebe resumos e listas limitadas para apresentação. Trocar região, escala, filtros ou recortes salvos invalida o relatório antigo. Arrastar o mapa não recalcula o estudo. Os dados de origem, a deduplicação e os hashes permanecem preservados.
