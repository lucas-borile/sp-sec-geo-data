# SP GeoData — estudo de caso de Data Analytics

## Pergunta

Como os registros criminais localizados se distribuem entre regiões, quais concentrações se repetem no tempo e como a frequência evolui em recortes comparáveis?

O produto é uma aplicação Leaflet única que permite investigar essas perguntas com dados públicos, rastrear os cálculos e exportar resultados. O estudo descreve BOs publicados e localizados; não estima a probabilidade individual de sofrer um crime.

## Base e preparação

- Fonte: SSP-SP, arquivos de 2022 a 2026. Cobertura de fatos publicada: janeiro de 2022 a outubro de 2026; último ano parcial.
- Universo do mapa: 4.086.487 BOs únicos com coordenadas plausíveis, após validação, deduplicação entre arquivos e exclusão de conflitos.
- Contexto territorial: municípios IBGE, 2.170 bairros em 58 municípios e 96 distritos GeoSampa na capital. Tipos territoriais permanecem distintos.
- Categorias principais: letais, patrimoniais, lesões e tentativas, drogas, armas e outras. Cada BO entra uma vez na composição; suas naturezas originais são preservadas.
- O pipeline reconhece mudanças de esquema das planilhas, registra exclusões e verifica hashes. A data utilizada é a do fato, não a de registro.

Tecnologias efetivamente usadas: PowerShell e C# para preparação e auditoria; JavaScript, Web Workers, Canvas, SVG e Leaflet para análise e visualização. Não há dependência de um banco SQL ou de Python nesta implementação.

Métodos e auditorias: [ocorrências](ocorrencias.md), [categorias e frequência](categorias-e-frequencia.md), [perfil](perfil-da-regiao.md) e [estudo espacial](estudo-espacial.md).

## Desenho analítico

1. Fixar região, período, tipos de crime e escala espacial.
2. Agregar todos os BOs do recorte em uma grade fixa, independente da área visível.
3. Medir quanto dos registros está no conjunto superior de células ocupadas, com arredondamento e empates explicitados.
4. Repetir o cálculo mensal e verificar recorrência com critérios operacionais e amostra mínima.
5. Comparar regiões sob filtros e escala comuns e ajustar a evolução pelo número real de dias.
6. Variar o tamanho da célula para verificar a sensibilidade do resultado e auditar concentrações de coordenadas antes de atribuir explicações.

## Exemplo validado: Gonzaga e Santos, 2025

Recorte: bairro Gonzaga, em Santos, janeiro a dezembro de 2025; todos os tipos disponíveis; células de aproximadamente 250 m. Referência temporal: mesmos meses de 2024. A comparação territorial inclui Santos inteiro, portanto há sobreposição entre bairro e município.

Os números abaixo foram calculados no worker e reconciliados com o total da HUD. A evidência exportada inclui versão dos pontos e hash do manifesto: [resultado reproduzível em JSON](results/estudo-gonzaga-2025.json).

| Indicador | Gonzaga | Santos |
|---|---:|---:|
| BOs localizados em 2025 | 816 | 8.394 |
| BOs localizados em 2024 | 827 | 8.715 |
| Variação da média diária | −1,06% | −3,42% |
| Células com registros em 2025 | 27 | 569 |
| Células no conjunto superior, incluindo empates | 3 | 61 |
| Fração efetiva das células ocupadas no conjunto superior | 11,1% | 10,7% |
| Participação dos BOs nesse conjunto | 47,2% | 39,3% |
| Meses elegíveis para persistência | 12 | 12 |
| Células recorrentes pelo critério operacional | 1 | 31 |

O corte inicial é `ceil(10% × células ocupadas)`, incluindo todos os empates na contagem de corte. Por isso, o conjunto final não tem necessariamente 10% exatos. Não são percentuais da área do bairro ou da cidade.

### Achado 1 — distribuição espacial desigual

Em Gonzaga, três células agrupam 385 dos 816 BOs localizados: 47,2% dos registros estão em 11,1% das células com registros. A leitura adequada é concentração descritiva dentro do recorte observado. Não é uma estimativa de risco nesses lugares nem uma afirmação sobre os demais locais sem pontos.

### Achado 2 — predomínio patrimonial com concentração interna

São 716 BOs classificados como patrimoniais, 87,7% do total. Três das 27 células ocupadas por essa categoria reúnem 345 BOs, ou 48,2% dos patrimoniais. Assim, o volume patrimonial não se distribui uniformemente entre as células observadas.

O contraste com categorias pequenas exige cuidado: armas tem apenas um BO e uma célula. Seu indicador de concentração de 100% não constitui evidência forte de um padrão. Quantidade, denominador e concentração precisam ser lidos juntos.

### Achado 3 — recorrência, além do total anual

Uma célula atende à regra de recorrência: está no conjunto superior em pelo menos três meses e em pelo menos metade dos 12 meses elegíveis. Essa célula reuniu 281 BOs no período, 34,4% do total localizado do bairro.

Isso justifica investigar a persistência do local, mas ainda requer auditoria de precisão e repetição de coordenadas. Um endereço genérico ou uma coordenada concentradora pode gerar um padrão semelhante.

### Achado 4 — frequência e concentração são dimensões diferentes

A média diária de BOs localizados caiu 1,06% em Gonzaga e 3,42% em Santos entre as janelas anuais comparadas. O cálculo considera 365 dias em 2025 e 366 em 2024. Ao mesmo tempo, a distribuição de 2025 permanece concentrada em poucas células no bairro.

Portanto, queda de frequência agregada e concentração espacial podem coexistir. Os percentuais não demonstram significância estatística nem uma causa para a diferença entre os recortes.

## Limitações e validações seguintes

- Geolocalização e subnotificação variam por natureza, lugar e ano. Os BOs localizados não substituem as estatísticas oficiais municipais.
- Não há população comparável por bairro integrada. Contagens e médias não permitem ranquear risco individual entre recortes de tamanhos distintos.
- Os resultados dependem da escala e da origem da grade; a interface permite repetir em 500 m e 1 km, mantendo os filtros.
- A persistência usa limiares descritivos, não um teste estatístico de aglomeração. Meses insuficientes são identificados, não tratados como prova de ausência.
- Limites territoriais são fixados para a comparação, sem reconstrução histórica de alterações.
- Explicações envolvendo comércio, mobilidade, turismo ou policiamento são hipóteses. Exigem camadas e medidas próprias, ainda não integradas.

Próxima validação analítica: conferir as coordenadas das células mais carregadas, repetir a análise em múltiplas escalas e avaliar se o padrão permanece entre naturezas específicas. Dia da semana e horário são etapas posteriores; o horário ainda precisa ser incorporado ao pacote de visualização.

## Como reproduzir

1. Execute `Abrir mapa.cmd`.
2. Busque Santos e selecione Gonzaga na malha IBGE.
3. Selecione 2025, todas as categorias e todos os tipos.
4. Abra “Estudo espacial” e escolha célula de 250 m.
5. Salve Gonzaga; selecione “Toda a cidade” e salve Santos.
6. Retorne a Gonzaga para consultar as três seções e exportar o CSV.

Os testes automatizados verificam conciliação de totais, filtros, empates, meses insuficientes, recorrência sintética conhecida, comparação temporal, escala comum, independência do enquadramento e procedência exportada, em desktop e celular.
