# Segurança municipal

Integração em 17/12/2026. Cobertura publicada: 645 municípios, anos completos de 2024 e 2025, oito indicadores e doze observações mensais por indicador/município/ano.

## Fonte

[Portal de dados mensais da SSP-SP](https://www.ssp.sp.gov.br/estatistica/dados-mensais). A API foi identificada nas consultas do próprio portal:

- `v1/Municipios/RecuperaMunicipios`: nomes e códigos internos, que não são códigos IBGE.
- `v1/OcorrenciasMensais/RecuperaDadosMensaisAgrupados`: `ano=0`, `grupoDelito=6`, `tipoGrupo=MUNICÍPIO`, `idGrupo=<código SSP>`.
- Mesmo endpoint com `tipoGrupo=ESTADO`, `idGrupo=0`: totais para reconciliação independente do agregado municipal.

O [portal oficial](https://www.portal.ssp.sp.gov.br/estatistica/dados-mensais) informa contabilização por local de ocorrência a partir de julho de 2001, possibilidade de revisão e definições dos agrupamentos. A base descreve registros policiais, não toda a criminalidade nem a residência da vítima. As condições de uso específicas não são declaradas nas respostas JSON; a atribuição ao órgão e os links originais são preservados. Esta base municipal contém contagens agregadas. O pacote separado de BOs geolocalizados exige a [revisão de privacidade para publicação](privacidade-e-publicacao.md).

## Indicadores

| Chave | ID SSP | Medida de origem | Definição |
| --- | --- | --- | --- |
| `homicideCases` | 38 | Ocorrências | Homicídio doloso; inclui os casos por acidente de trânsito conforme nota da SSP. |
| `homicideVictims` | 41 | Vítimas | Vítimas de homicídio doloso; inclui as de acidente de trânsito. |
| `robberyOther` | 30 | Ocorrências | Total de roubo — outros; inclui carga e banco, exclui veículos. |
| `robberyVehicle` | 37 | Ocorrências | Roubo de veículo. |
| `theftOther` | 21 | Ocorrências | Furto — outros; exclui veículos. |
| `theftVehicle` | 22 | Ocorrências | Furto de veículo. |
| `rapeCases` | 36 | Ocorrências | Total de estupro, incluindo estupro de vulnerável. |
| `robberyDeath` | 52 | Ocorrências | Latrocínio; não é o número de vítimas. |

Não há soma geral entre as naturezas. Homicídios por ocorrências e por vítimas descrevem universos diferentes. Totais de roubo e estupro já incluem suas partes; a ingestão confere essas identidades por mês sem duplicá-las.

## Períodos, ausências e taxas

O campo `publicado` limita os meses disponíveis. Valores posteriores são `null`, mesmo se a resposta trouxer zero. Ausência de natureza, ano ou mês não é convertida em zero. O total anual só é válido com doze meses publicados, todos disponíveis, e soma igual ao total da fonte.

A consulta corrente contém também 2023 e o ano parcial de 2026. Eles permanecem no arquivo original comprimido, mas não são publicados no aplicativo nesta etapa.

Denominador: [IBGE, tabela 6579](https://sidra.ibge.gov.br/tabela/6579), variável 9324, população residente estimada em 2024 e 2025. Fórmula: `total anual / população estimada do mesmo ano × 100000`. Cálculos mantêm precisão até a apresentação. Taxas mensais usam a mesma população anual e não são anualizadas.

Essas taxas são cálculos do projeto. As taxas oficiais SSP usam população Seade e possuem notas próprias, inclusive sobre estâncias turísticas; não são substituídas ou rotuladas como equivalentes. Residentes não representam toda a exposição de áreas com trabalhadores pendulares, visitantes ou turistas. Subnotificação, mudanças de registro e pequenas contagens limitam interpretações. O aviso de pequenas populações no painel usa limiar exploratório de 20 mil habitantes, sem classificação oficial.

## Território e validação

Os nomes são normalizados para acentos, espaços e pontuação e exigem correspondência única. Três variantes foram revisadas e declaradas no código de ingestão e no arquivo de correspondência: Florínia → Florínea (3516101), Santa Rosa do Viterbo → Santa Rosa de Viterbo (3547601), São Luís do Paraitinga → São Luiz do Paraitinga (3550001). Nenhum limite de delegacia é tratado como bairro.

O processamento valida população positiva, códigos únicos, meses, contagens inteiras não negativas, somas anuais, composição de naturezas e totais estaduais. As 16 reconciliações (oito indicadores em dois anos) foram exatas, com os 645 municípios disponíveis em todas. Por exemplo, em 2025 foram 2.438 ocorrências de homicídio doloso e 2.527 vítimas no estado. Não se confundem essas duas séries.

Os originais SSP são armazenados em `data/security/raw/<código SSP>.json.gz`, sem modificar os bytes JSON antes de comprimir. Os hashes do manifesto correspondem ao arquivo GZip preservado. O manifesto inclui também as estimativas de população, o catálogo de municípios e a resposta estadual. Uma atualização com `-Refresh` arquiva a versão anterior localmente. Consultas interrompidas podem ser retomadas sem baixar os arquivos já existentes; uma mudança de esquema ou reconciliação impede publicar um novo pacote.

O mapa usa faixas fixas exploratórias por natureza e medida, preservadas entre os dois anos. A paleta não representa uma classificação oficial de cidades seguras. O CSV inclui procedência, população e disponibilidade por observação.
