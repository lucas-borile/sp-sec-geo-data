# Categorias, composição e frequência

As categorias são um agrupamento de apresentação do projeto, derivado das naturezas originais SSP nos BOs já importados. Os arquivos de origem e os pontos não são modificados.

| Categoria | Naturezas incluídas | Cor |
|---|---|---|
| Letais | Homicídios consumados, dolosos ou culposos, incluindo trânsito; latrocínio; lesão corporal seguida de morte | Vermelho |
| Patrimoniais | Furtos, roubos e extorsões | Laranja |
| Lesões e tentativas | Lesões corporais sem natureza de morte e tentativas de homicídio | Azul acinzentado |
| Drogas | Tráfico, porte e apreensão de entorpecentes | Violeta discreto |
| Armas | Naturezas relacionadas a armas, atualmente porte | Bege discreto |
| Outras | Naturezas não cobertas acima | Cinza |

Normalização trata maiúsculas, acentos e espaços; as descrições originais permanecem no popup. Um BO pode ter várias naturezas, mas recebe uma única categoria principal para que contagens e composição não dupliquem registros. Prioridade: letal, patrimonial, lesões e tentativas, drogas, armas, outras. Um BO de roubo e homicídio entra em letais; tentativa de homicídio isolada não é classificada como morte. A prioridade visual de pontos sobrepostos segue a mesma ordem, sem remover nenhum BO das contagens.

## Recorte da HUD

A HUD acompanha o estado, município, bairro IBGE, distrito da capital ou bairro textual SSP selecionado. Período, categoria e natureza também filtram o resumo; isso é identificado por “filtros ativos”. O bairro textual é nomeado como “Bairro no BO”, para não confundi-lo com um polígono oficial. O recorte espacial de bairros trata buracos e múltiplas partes.

Contagens são calculadas no worker antes de recortar pontos pela tela. Arrastar ou ampliar o mapa não muda a composição da região. Cada categoria mostra quantidade e percentual do total filtrado. Os percentuais exibidos têm uma casa decimal e podem não somar exatamente 100% por arredondamento. Contagens brutas somam exatamente o total de BOs. Em zero registros, os percentuais são zero, sem divisões inválidas.

Média diária = BOs localizados ÷ dias corridos da janela, do primeiro dia do mês inicial ao último dia do mês final. Média mensal = BOs localizados ÷ quantidade de meses da janela. Anos bissextos são considerados. Meses com zero registros entram nas médias e no gráfico. Meses ainda não carregados impedem apresentar frequência como completa; a HUD mostra atualização até concluir o período.

“Evolução mensal” mostra contagens empilhadas por categoria, no mesmo recorte da HUD. Passar o cursor informa mês e total; clicar seleciona aquele mês. Esta série é distinta dos indicadores municipais oficiais anuais, que continuam em “Detalhes”. Médias da janela não são tendências estimadas nem taxas por população.

O tooltip municipal também mostra total localizado, média diária e principais categorias no período e filtros de tipo, para o município inteiro, independentemente do bairro aberto. Nenhuma população municipal é atribuída aos bairros.

## Limites

O universo é o de BOs com coordenadas válidas publicados pelo projeto, não todas as ocorrências reais ou todos os registros SSP. Frequência não é probabilidade de vitimização. Categorias disponíveis dependem do catálogo importado; zero ou ausência no catálogo não demonstram ausência de crime. Dados anuais agregados e cobertura de localização precisam ser avaliados separadamente.
