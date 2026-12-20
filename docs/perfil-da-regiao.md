# Perfil da região

Abra “Perfil da região” no cartão do mapa ou a aba “Perfil” em “Análises”. O relatório acompanha estado, cidade, bairro IBGE, distrito da capital ou bairro textual SSP, usando o período e filtros de crime selecionados. Não há troca de página nem alteração dos dados de origem.

## Crimes recorrentes

A categoria predominante vem da composição exclusiva já usada na HUD: cada BO pertence a uma categoria principal. Há empate explícito quando as maiores contagens são iguais. “Predomínio” indica participação de pelo menos 50%; abaixo disso, o texto informa apenas a maior participação.

O ranking lista até cinco naturezas específicas por número de BOs que as contêm. Variantes de acento, caixa e pontuação são consolidadas como no filtro de natureza. Cada natureza é contada uma vez por BO, mesmo quando aparece em variantes duplicadas. Um BO com diferentes naturezas pode aparecer em mais de uma linha: os percentuais deste ranking não são uma composição exclusiva e não precisam somar 100%.

## Comparação territorial

Bairro, distrito e bairro textual são comparados ao município inteiro; o município, ao estado inteiro. A referência inclui a região, conforme indicado na interface. Para o estado não há referência territorial superior nesta base.

Ambos os recortes usam o mesmo período, categorias e naturezas filtradas. A referência municipal remove somente os filtros de bairro/distrito; a estadual também remove o município. Não se compara um recorte filtrado a uma referência de todos os tipos.

Relação de participação = `(BOs da natureza ou categoria na região / BOs totais da região) / (BOs da mesma natureza ou categoria na referência / BOs totais da referência)`. Denominador vazio ou participação de referência zero não geram razão infinita: exibimos ausência de comparação.

O destaque automático de natureza exige pelo menos 30 BOs na região, cinco BOs locais com aquela natureza e 20 na referência, além de participação local maior. Esses limiares são critérios de apresentação exploratórios, não testes de significância. A razão mostrada não representa risco individual, taxa populacional ou efeito causal. Contagens pequenas permanecem visíveis, com aviso.

## Evolução

Para janelas de até 12 meses, o histórico usa exatamente os mesmos meses do ano anterior, no mesmo recorte e filtros. Exemplo: janeiro a outubro de 2026 versus janeiro a outubro de 2025. Janelas maiores não recebem esta comparação porque o deslocamento de um ano produziria sobreposição. Se algum mês anterior estiver fora da base, o relatório explica a indisponibilidade, sem completar meses ausentes com zero.

Variação = diferença percentual entre médias diárias dos dois períodos. Cada média usa os dias reais de sua janela, incluindo anos bissextos. O relatório também mostra as contagens e sua diferença absoluta; o gráfico pareado mostra contagens mensais, não taxas. Base anterior zero recebe indicação própria, sem percentual infinito.

O pico dentro da janela é o mês com a maior média diária, ajustando o número de dias do mês. Esse pico não é apresentado como evidência de sazonalidade.

## Carregamento e limites

Os arquivos anteriores são carregados somente ao abrir o perfil, usando o cache mensal existente. Cálculos acontecem no worker, sem novos arquivos de dados. O perfil não usa recorte de tela; mover o mapa não altera seus totais. Trocar região, período ou tipos invalida o resultado anterior; respostas atrasadas não substituem a seleção atual. Durante o processamento, o conteúdo anterior fica oculto e aparece a indicação de cálculo.

O universo continua sendo o de BOs com coordenadas válidas publicados no projeto. Naturezas e cobertura podem variar entre anos. Os limites usados são os mesmos nos dois períodos, sem reconstrução histórica de mudanças territoriais. Aumento de registros localizados não demonstra, sozinho, aumento do risco real. Dados municipais oficiais, população e índice geral continuam separados em “Detalhes”.

## Distribuições no calendário

O perfil também agrupa BOs por dia da semana, dia do mês e mês do ano. Cada BO entra uma vez em cada distribuição, com base no dia do fato já disponível no binário. Os totais conciliam com a região inteira, mantendo os filtros de natureza e categoria.

As barras mostram BOs por dia elegível: o denominador conta quantas segundas-feiras, dias 31 ou dias de fevereiro existem nos meses selecionados. Anos bissextos são considerados; dias ausentes do período não recebem taxa zero. É uma distribuição descritiva, sem inferência de sazonalidade ou significância. Horário ainda depende de uma nova ingestão.
