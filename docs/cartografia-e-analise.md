# Cartografia e análise regional

Estudo de 18/12/2026. A [aplicação única](../index.html) reúne comparação municipal, indicadores, bairros e ocorrências no mesmo mapa. Clicar em uma cidade abre seus limites locais disponíveis, sem navegação entre páginas. As etapas intramunicipais abaixo ainda exigem integração e validação.

## Fontes de limites

| Fonte | Situação | Uso |
|---|---|---|
| IBGE, municípios | 645 municípios integrados | Visualização e ligação por código IBGE; geometria simplificada não serve para medir área |
| IBGE, bairros do Censo 2022 | 2.170 polígonos, 58 municípios integrados | Filtro espacial de BOs; cobertura publicada explicitamente |
| GeoSampa, distritos | 96 distritos da capital integrados | Recorte administrativo; distrito e bairro permanecem distintos |
| Portais municipais | Próxima prioridade | Procurar limites oficiais nas cidades sem bairros IBGE, começando por Campinas |
| OpenStreetMap | Em avaliação; nenhum novo limite incorporado nesta etapa | Ruas, contexto e possíveis limites colaborativos, com identificação de origem |
| Organic Maps | Referência de aplicativo | Usa dados OSM; avaliar os dados de origem diretamente |

[Organic Maps](https://organicmaps.app/) é um aplicativo baseado no OpenStreetMap. Seus pacotes não serão tratados como uma nova fonte oficial de bairros. O [Geofabrik](https://download.geofabrik.de/south-america/brazil/sudeste/index.html) oferece extração regional do Sudeste; uma extração menor deve preceder qualquer ingestão ampla. O [Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API) permite consultas seletivas. Duas tentativas de consulta para Campinas falharam com HTTP 406 e 502: não comprovam presença nem ausência de limites.

Objetos OSM podem ser relações, polígonos ou apenas pontos com nomes de localidades. Um ponto de bairro não define um limite. Tags como `admin_level` precisam de validação local; não serão convertidas automaticamente em “bairro oficial”. Conservar o identificador e a versão OSM, data da extração, tags e geometria original. Atribuição e condições de reutilização: [OpenStreetMap](https://www.openstreetmap.org/copyright).

Para cada nova malha: registrar produtor, URL, licença, data, referência, CRS, código territorial, tipo de unidade e hash; validar geometrias, buracos, sobreposições, duplicatas e pertinência ao município. Limites oficiais e colaborativos precisam de seletores e procedências distintos. Alterações de limites não podem produzir tendências artificiais: cada comparação temporal usa a mesma versão de recorte.

## Análise disponível

- Mapa de taxas anuais de oito indicadores SSP, 2024 e 2025, e variação percentual entre esses anos completos.
- População estimada do mesmo ano no denominador; densidade do Censo 2022 identificada separadamente.
- Ranking por índice ou taxa, busca, população mínima, ordem reversa e CSV com pesos e fonte.
- Resumo ao passar o cursor, seleção no mapa, tabela e dispersão.
- Correlações exploratórias Pearson e Spearman entre indicadores integrados, com número de pares válidos. Não demonstram causalidade.

O índice inicial equilibra violência letal e crimes patrimoniais, conforme preferência definida. Para cada indicador, calcular a taxa por 100 mil habitantes e seu percentil de posição no conjunto de municípios com os seis ingredientes completos naquele ano. Empates usam posição média; um conjunto unitário recebe 50. Média dos dois percentis letais: vítimas de homicídio doloso e ocorrências de latrocínio. Média dos quatro patrimoniais: roubos e furtos, separados entre veículos e demais. Nota = `100 − (peso_letal × média_letal + peso_patrimonial × média_patrimonial)`. Pesos iniciais 0,5/0,5; ajustáveis. Vítimas e ocorrências são normalizadas separadamente, nunca somadas.

Classificação exploratória: nota abaixo de 33, maior incidência relativa; de 33 até menos de 66, intermediária; a partir de 66, menor incidência relativa. São faixas de apresentação, sem validação como medida de risco individual. Estupros e homicídios por ocorrência podem ser examinados separadamente, mas não entram neste índice inicial. Dados incompletos não recebem nota. O filtro populacional não muda a coorte usada no cálculo; a posição na tabela usa o grupo filtrado. O cartão informa a posição no conjunto completo.

Cada ano tem sua referência de percentis. Por isso, a variação temporal do mapa usa taxas individuais, nunca a diferença percentual do índice composto. Base anterior zero e valor atual positivo recebem categoria própria, sem percentual infinito. Cidades abaixo do mínimo populacional são escurecidas. As taxas oficiais agregadas não são substituídas pelas contagens de pontos localizados.

## Próximas integrações

1. **Piloto de bairros:** Campinas para lacuna cartográfica; Santos para validar bairros já presentes. Conferir população territorial, polígonos e percentual de BOs sem localização por período e natureza. Quantidade de pontos localizados não será chamada de total de crimes.
2. **População e renda:** agregar variáveis compatíveis dos setores censitários em unidades conferidas. Setores cortados pelo limite exigem método e incerteza explícitos; rateio por área não equivale a população observada. Não propagar a população municipal para todos os bairros.
3. **Tendências intramunicipais:** calcular contagens, taxas quando houver denominador adequado e cobertura de localização. Comparar janelas equivalentes; 2026 parcial deve ser comparado aos mesmos meses anteriores. Exibir pequenas contagens e diferença absoluta junto do percentual. Validar antes de adicionar suavização, mapas de calor ou detecção de aglomerados.
4. **Educação:** avaliar Censo Escolar/indicadores Inep e escolaridade dos moradores no Censo como conceitos diferentes. Escola localizada no bairro não mede a escolaridade de sua população. Edição, etapa e rede devem acompanhar cada indicador.
5. **Policiamento:** inventariar dados públicos verificáveis de unidades, efetivo, operações e respectivas datas/áreas. Distância de delegacia ou posto OSM é contexto de infraestrutura; não mede patrulhamento ou efetivo disponível. Nenhuma dessas variáveis está integrada.
6. **Ranking de bairros:** liberar apenas para territórios com limites, períodos, cobertura e denominadores comparáveis. Permitir comparar territórios da mesma cidade e sinalizar amostras pequenas; não construir ranking estadual a partir de cobertura geográfica desigual.

Para correlações, incluir defasagem temporal, recorte comum, distribuições e sensibilidade a municípios extremos antes de inferências mais amplas. Dados territoriais não permitem concluir características individuais dos moradores. Aumento de registros pode refletir mudança de registro, cobertura ou notificação; não é automaticamente aumento do risco real.

Fontes já inventariadas e endereços oficiais de educação, demografia e trabalho: [fontes.md](fontes.md). Métodos de ingestão dos BOs: [ocorrencias.md](ocorrencias.md).
