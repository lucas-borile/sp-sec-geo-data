# Camada de ocorrências

## Fonte e unidade

[SSP-SP — consultas](https://www.ssp.sp.gov.br/estatistica/consultas), catálogo `assets/estatistica/transparencia/spDados160_516.json`, cinco planilhas `SPDadosCriminais_2022.xlsx` a `SPDadosCriminais_2026.xlsx`.

Foram processadas 5.703.835 linhas nas abas semestrais; a aba de dicionário não é dado. A planilha de 2023 renomeia `CIDADE` para `NOME_MUNICIPIO`; ambas são reconhecidas explicitamente. Em 2025 há colunas adicionais de tipo de local; a leitura usa cabeçalhos, não posições fixas. Município de circunscrição: `CD_IBGE`, renomeado para `COD IBGE` em 2026. O nome do município de registro participa somente da chave do BO, junto de unidade elaboradora, ano e número.

Cada ponto representa um BO, com suas naturezas combinadas. Diferentes naturezas de um mesmo BO não criam pontos duplicados; BOs diferentes que compartilham uma coordenada permanecem distintos. Não se usa apenas posição ou data como chave. Variantes de caixa, acentuação e pontuação das naturezas compartilham o filtro de apresentação, preservando os nomes e índices originais no pacote. A [apresentação oficial da SSP](https://www.ssp.sp.gov.br/transparenciassp/Apresentacao.aspx) distingue BOs exportados da estatística criminal: os pontos não substituem os indicadores municipais oficiais.

## Data e qualidade

O filtro usa exclusivamente `DATA_OCORRENCIA_BO`. Datas numéricas são lidas no calendário Excel/OLE e reduzidas ao dia. Datas ISO e brasileiras também são reconhecidas, incluindo 29/02/2024. Não há substituição pela data de registro. São publicados fatos entre 01/01/2022 e 31/10/2026, nos arquivos estatísticos de 2022 a 2026. A importação conjunta inclui fatos antigos registrados em arquivos mais recentes e remove duplicações entre arquivos; não inclui futuras revisões nem arquivos posteriores aos importados.

O fim da cobertura é derivado de `MES_ESTATISTICA` e `ANO_ESTATISTICA` de todas as linhas, antes dos filtros de coordenadas. O arquivo de 2026 contém meses estatísticos de janeiro a outubro: 2026 é parcial. O slider termina em outubro, sem criar novembro e dezembro com zero pontos. Meses estatísticos observados não certificam que a publicação esteja completa. BOs com data do fato posterior ao limite de cobertura são contabilizados em exclusão própria após a deduplicação; nesta carga foram zero. Os meses presentes e totais de linhas de cada arquivo constam no manifesto.

Latitude e longitude precisam estar presentes, diferentes de zero, numéricas e na caixa aproximada de SP: latitude -25,4 a -19,7; longitude -53,2 a -44,0. Essa é uma verificação de plausibilidade, não prova de precisão nem teste exato do limite estadual. Não se geocodificam endereços ou coordenadas omitidas, inclusive quando a fonte veda divulgação.

Dentro do subconjunto válido, linhas da mesma chave são combinadas. Se diferirem no dia, no município ou mais de 0,000010 grau em alguma coordenada arredondada a seis casas, todo o BO é excluído por conflito. Para diferenças menores, mantém-se a primeira coordenada válida. As naturezas são preservadas em um catálogo de combinações, sem limite artificial de 32 tipos.

| Resultado | Quantidade |
| --- | ---: |
| Linhas originais | 5.703.835 |
| Linhas sem chave suficiente | 147 |
| Linhas com data inválida/ausente | 27.770 |
| Linhas com fato fora de 2022–2026 | 35.053 |
| Linhas sem coordenadas utilizáveis | 1.513.043 |
| Linhas fora da caixa geográfica | 7.223 |
| Linhas com município não reconhecido | 0 |
| Linhas adicionais de BO já encontrado | 33.497 |
| BOs únicos candidatos após os filtros de linha | 4.087.102 |
| BOs excluídos por conflito | 615 |
| BOs após o limite de cobertura estatística | 0 |
| BOs publicados em pontos | 4.086.487 |

As exclusões por linha são sequenciais, não contagens de BOs únicos. Elas reconciliam com duplicações e candidatos únicos; candidatos menos conflitos e fatos após a cobertura reconciliam com pontos publicados. Ausência de ponto não significa ausência de crime, e a cobertura varia por natureza.

| Ano do fato | Meses disponíveis | BOs localizados |
| --- | --- | ---: |
| 2022 | Janeiro–dezembro | 832.440 |
| 2023 | Janeiro–dezembro | 892.586 |
| 2024 | Janeiro–dezembro | 850.283 |
| 2025 | Janeiro–dezembro | 821.921 |
| 2026 | Janeiro–outubro, parcial | 689.257 |

## Bairro e distrito

“Bairro informado no BO” usa o texto da coluna `BAIRRO`, agrupado por município após normalizar acentos, pontuação e caixa. Não equivale a um limite territorial oficial. O filtro preserva o texto original de uma das variantes; não faz correspondência aproximada.

“Bairro no mapa · IBGE 2022” usa a [malha de bairros do Censo 2022](https://geoftp.ibge.gov.br/organizacao_do_territorio/malhas_territoriais/malhas_de_setores_censitarios__divisoes_intramunicipais/censo_2022/bairros/shp/UF/SP_bairros_CD2022.zip), com 2.170 bairros cadastrados em 58 municípios de SP. É um filtro espacial independente do texto do BO. O worker usa a coordenada para testar exterior, buracos e partes separadas do polígono selecionado. A borda exterior é incluída; o interior e a borda de um buraco são excluídos. Não há rateio de pontos nem geração de limites a partir dos nomes dos BOs. Pontos exatamente em limites compartilhados podem pertencer a mais de uma seleção; não se somam seleções de bairros automaticamente.

A conversão preserva vértices sem simplificação, converte anéis exteriores e interiores do Shapefile em Polygon/MultiPolygon e verifica códigos únicos e correspondência SHP/DBF. Os dados são SIRGAS 2000 geográfico (EPSG:4674), representados por suas coordenadas angulares na visualização; não há uma transformação geodésica de precisão. A referência é 2022, sem reconstrução histórica dos limites para os anos dos BOs.

Santos, Osasco, Guarulhos, Ribeirão Preto, Jundiaí e Piracicaba estão entre os municípios cobertos. Campinas e a capital não constam na malha estadual de bairros deste produto. Isso não implica que não tenham bairros ou que não existam outras fontes municipais; nesses casos, a interface mostra a ausência desta cobertura e preserva o filtro textual do BO. A seleção de bairro espacial e a seleção por nome são mutuamente exclusivas, evitando combinar silenciosamente conceitos diferentes. O carregamento é separado por município, com procedência em `data/neighborhoods/manifest.json`.

Os 96 distritos da capital vêm do serviço WFS [GeoSampa](https://wfs.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wfs?service=WFS&version=1.0.0&request=GetFeature&typeName=geoportal:distrito_municipal&outputFormat=application/json&srsName=EPSG:4326), em EPSG:4326. O distrito de cada BO da capital é derivado da coordenada por ponto-em-polígono, preservando anéis e buracos. A versão é a atual da coleta, não uma reconstrução histórica dos limites de 2022 a 2026. Essa camada de distritos é exclusiva da capital; os bairros dos demais municípios cobertos usam a malha IBGE descrita acima. Delegacias não são tratadas como bairros.

## Renderização

Leaflet 1.9.4, distribuído localmente, fornece zoom, navegação por toque e limites. Um worker processa a seleção e rasteriza todos os pontos filtrados nas cores de suas categorias, sem amostragem e sem limite de quantidade. O período é inclusivo e tem precisão mensal. Carregamento incompleto é identificado na contagem; é distinto da cobertura parcial do último ano. A soma dos 58 meses equivale ao conjunto completo publicado. Pontos sobrepostos não recebem deslocamentos artificiais. As solicitações de redesenho são agrupadas para não enfileirar renders obsoletos durante o carregamento ou arraste dos controles.

O pacote é dividido por mês para evitar carregar os pontos na página municipal. Os dados públicos necessários ao mapa são compactados em registros de 24 bytes. Cada geração usa `points/<buildId>/`, e o índice só é alterado ao final, preservando os arquivos anteriores. O esquema não inclui colunas de identificação da vítima, logradouro/número ou identificador de BO. Porém, preserva coordenada exata e dia, e o bairro é texto livre: essas exclusões não tornam os registros anonimizados. Veja a [revisão de privacidade para publicação](privacidade-e-publicacao.md). Fontes, hashes, binário, regras de exclusão e contagens são descritos em `data/incidents/manifest.json`.

O mapa de ruas usa [OpenStreetMap](https://www.openstreetmap.org/copyright), com atribuição visível e a [política de tiles](https://operations.osmfoundation.org/policies/tiles/). Ele só é ativável por HTTP/HTTPS, para que o navegador envie Referer; usa cache normal, sem prefetch ou download em massa. Não há dependência de tiles para filtrar ou renderizar os pontos e limites locais.
