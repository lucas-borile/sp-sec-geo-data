# Evolução após a refatoração

## Entregue

- Extração de mapa, perfil, carregamento, comunicação com worker e testes.
- Remoção do ranking legado; CSV compartilhado; catálogo dos ingredientes e unidades do índice.
- Estado observável de mapa, ferramentas e ranking; compartilhamento e restauração de consultas.
- Cache de seleção e orçamento de memória para meses, sem corte de dados ativos.
- Comparação por porte e janela 2024–2025 com denominadores anuais compatíveis.
- Distribuições por semana, dia do mês e mês do ano ajustadas pelos dias do calendário.
- CSS organizado, configuração de edição, documentação e workflow de validação.

## Etapas que exigem preparação de dados

| Etapa | Preparação e critério de aceitação |
| --- | --- |
| Horário | Importar `HORA_OCORRENCIA_BO` em esquema versionado, distinguindo hora conhecida, período aproximado e ignorado. Reconciliar contagens; não inventar horários. |
| Cobertura por cidade/natureza/período | Contagens antes/depois de cada filtro na ingestão. Distinguir linhas e BOs únicos; não dividir pontos por estatísticas de outro universo. |
| Correspondência de bairros | Tabela versionada de aliases e associações revisadas com polígonos oficiais. Marcar ambiguidade; não fundir nomes semelhantes automaticamente. |
| População de bairros | Unidades censitárias compatíveis com os limites. Explicitar referência e incerteza em rateios; não reutilizar população municipal como denominador local. |
| Renda, educação e policiamento | Fontes com chave territorial e período compatíveis; publicar cobertura antes de correlações. |
| Binários HTTP | Bytes idênticos aos pacotes atuais, hash e campo `binary` no manifesto. O carregador aceita esse caminho; falta migrar a distribuição e decidir a compatibilidade por arquivo local sem duplicar o snapshot. |

## Próximos ganhos de engenharia

- Índice espacial para reduzir a projeção de pontos fora da janela em consultas estaduais. O cache evita refazer filtros e agregados; o desenho ainda percorre a seleção.
- Medições em aparelho móvel real para primeiro mapa, arraste, perfil e pico de memória. Emular viewport não substitui esse teste.
- Testes unitários independentes dos núcleos puros, além da suíte integrada.
- Sensibilidade do ranking a pesos e janelas, sem apresentar classificação como probabilidade individual de crime.
- Código licenciado sob MIT, conforme escolha do autor. A configuração da hospedagem e a primeira execução remota do workflow permanecem como etapas de publicação.
