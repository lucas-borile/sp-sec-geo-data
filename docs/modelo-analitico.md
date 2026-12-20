# Modelo analítico proposto

## Organização dos dados

Manter três camadas: arquivos originais com versão e procedência; tabelas normalizadas com validação; indicadores e geometrias publicados para consumo pelo mapa.

Entidades mínimas:

| Entidade | Conteúdo |
| --- | --- |
| Território | ID interno, código oficial quando existente, nome, tipo, fonte do limite, versão e geometria |
| Relação territorial | Territórios de origem/destino, vigência, tipo de correspondência e método/peso quando houver rateio |
| Fonte/arquivo | Produtor, URLs, referência, publicação, coleta, versão, licença e checksum |
| Indicador | Código, definição, unidade, universo, fórmula, direção interpretativa, níveis válidos e regras de agregação |
| Observação | Território e versão, indicador, período, valor, estado de disponibilidade, numerador/denominador quando aplicável, fonte e versão do processamento |
| Perfil | Modelo e versão, variáveis, tratamento, grupo de comparação, características do grupo e atribuições territoriais |

Uma observação precisa de chave que considere território/versão, indicador, período e dimensões relevantes, como natureza criminal, rede ou etapa de ensino. Publicações revisadas devem preservar rastreabilidade, sem gerar dupla contagem.

## Indicadores candidatos

- Demografia: população, densidade e composição etária.
- Renda: renda domiciliar per capita onde disponível e outros conceitos de rendimento apresentados separadamente.
- Segurança: contagens e taxas por natureza de ocorrência ou vítimas, com definições distintas.
- Educação: oferta escolar, infraestrutura e resultados por etapa/rede onde disponíveis.
- Trabalho: vínculos formais, remuneração e saldo de admissões/desligamentos.
- Habitação: preço anunciado de aluguel por m², distribuição de preços e quantidade de anúncios, quando a fonte permitir.

Taxa de criminalidade candidata: contagem compatível / população de referência × 100.000. Verificar correspondência espacial e temporal antes de calcular; destacar instabilidade em pequenas populações e avaliar janelas plurianuais. População residente não mede toda a exposição de áreas com grande circulação. Registros policiais dependem de notificação e práticas de registro.

Para aluguel, comparar imóveis de tipologia e período compatíveis, tratar duplicação e valores extremos quando houver microdados autorizados. Guardar cobertura e tamanho da amostra. Não dividir automaticamente aluguel domiciliar por renda individual per capita para rotular comprometimento da renda familiar.

## Correlações

Permitir selecionar dois indicadores e exibir mapa, dispersão, coeficiente, número de pares válidos, períodos e critérios de exclusão. Calcular Pearson e/ou Spearman conforme a pergunta e a distribuição, explicitando a escolha.

Comparar somente unidades e universos coerentes. Exibir valores ausentes e avaliar sensibilidade a extremos, população, recorte espacial e defasagem temporal. Dependência espacial afeta inferência; testes e intervalos precisam de método adequado se forem implementados.

Associações territoriais não demonstram causalidade nem descrevem automaticamente indivíduos. Evitar apresentar buscas exploratórias entre muitos indicadores como descobertas confirmadas.

## Índices e perfis

Começar por indicadores individuais e dimensões temáticas. Índice composto exige pesos, normalização, direção de cada variável, regra para faltantes, cobertura mínima e análise de sensibilidade documentados. Ausência de dados não recebe nota zero.

Perfis podem começar por regras transparentes e, depois, usar agrupamento estatístico de variáveis padronizadas. Avaliar estabilidade, redundância entre indicadores e influência de variáveis extremas. Separar modelos municipais e intramunicipais.

Usar rótulos descritivos, por exemplo “aluguel anunciado elevado e maior concentração de empregos formais”, quando sustentados pelos dados. Evitar notas universais de “melhor bairro” ou rótulos que atribuam características aos moradores.

## Critérios de aceitação da primeira fatia funcional

- Limites reais de municípios de SP com fonte e versão registradas.
- Um indicador oficial importado de forma reproduzível e conferido com a origem.
- Seleção no mapa com nome, valor, unidade, referência e fonte.
- Legenda coerente e apresentação explícita de ausência de dados.
- Verificação de códigos sem correspondência, duplicação, valores inválidos e cobertura.
- Comparação amostral dos valores processados com a publicação original.

## Decisões técnicas pendentes

A implementação atual usa HTML, CSS e JavaScript com Leaflet, worker e snapshots locais produzidos por PowerShell/C#. O mapa de ruas é raster OSM em Web Mercator. A grade analítica usa projeção equivalente local com origem fixa, descrita no método espacial; áreas e densidades municipais vêm das tabelas oficiais. O servidor local permite carregar ruas e distribuir arquivos versionados; não há backend de negócio. Veja a [arquitetura](arquitetura.md).

Hospedagem, armazenamento de séries e evolução do processamento espacial permanecem em definição. API, banco espacial e distribuição por tiles devem acompanhar a necessidade real de consultas, atualização e volume, especialmente na futura integração intramunicipal.
