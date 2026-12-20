# SP Sec Geo Data

Mapa Leaflet para comparar municípios e bairros de São Paulo a partir de dados públicos de segurança. Uma tela, tema escuro e filtros ligados ao mapa.

[Abrir o mapa](https://lucas-borile.github.io/sp-sec-geo-data/) · [Repositório](https://github.com/lucas-borile/sp-sec-geo-data) · [GitHub Actions](https://github.com/lucas-borile/sp-sec-geo-data/actions)

## Executar

No Windows, abra **`Abrir mapa.cmd`**. O servidor local abre em `http://127.0.0.1:8787/`. Não é necessário instalar Node ou dependências para usar o projeto.

O mapa de ruas usa internet. Dados, análises e limites são locais. Abrir por arquivo também permite consultar os dados, porém sem o fundo de ruas.

## Funcionalidades

- Seleção de cidade, bairro IBGE, distrito ou bairro cadastral SSP na mesma tela.
- Pontos por categoria, heatmap e grade fixa com contagens exatas.
- Perfil, composição, frequência e comparação com o município/estado e período anterior equivalente.
- Distribuições por dia da semana, dia do mês e mês do ano, normalizadas pelos dias elegíveis.
- Trechos de rua: composição dos crimes, faixas horárias, dia da semana e comparação com o mesmo período do ano anterior.
- Ranking municipal com filtros por porte e janela anual ou 2024–2025. Índice relativo com pesos ajustáveis, inicialmente 50% letal e 50% patrimonial.
- Ranking de bairros por BOs localizados, composição e média diária. Sem população local, não representa taxa de segurança.
- Comparação de cidades, correlações, concentração e persistência espacial, CSV com procedência.
- Link compartilhável com território, período, filtros, ranking, camadas e enquadramento. Use o botão de copiar link no cabeçalho.

Navegação: **Resumo**, **Ranking**, **Comparar** e **Filtros**. A barra inferior escolhe ano/meses e alterna entre pontos, mapa de calor e contagem por áreas. Clique em um tipo na composição para filtrar; remova o filtro pelo botão visível. No celular, o cartão recolhe ao selecionar um lugar; **Ver bairros** abre a seleção local. Ferramentas detalhadas ficam em **Mais análises**.

O painel **Período dos registros** mantém anos e modos do mapa sempre acessíveis. **Escolher meses** abre o intervalo personalizado; **Legenda e ajustes** reúne as explicações e opções adicionais. O rodapé abre o código-fonte no GitHub.

Para analisar uma rua, aproxime o mapa, ative **Rua** e clique no trecho. O mapa destaca até 500 m de via e considera BOs até 40 m para cada lado. A consulta usa o período e o tipo de crime selecionados. Alterar esses filtros fecha o cartão; selecione novamente para recalcular. Identificar a rua requer internet. Critérios e limites: [perfil de rua](docs/perfil-de-rua.md).

Os horários aparecem em um gráfico de 24 horas, com seleção de todos os crimes ou de uma natureza específica. Contagem e cobertura acompanham a seleção. Amostras pequenas são identificadas sem ocultar os horários disponíveis.

## Dados

| Conjunto | Cobertura |
| --- | --- |
| Municípios e malha | 645 municípios; IBGE |
| Indicadores municipais de segurança | 2024 e 2025 completos; SSP-SP; população estimada do mesmo ano |
| BOs localizados | 4.086.487 registros únicos; jan/2022–out/2026; 2026 parcial |
| Horário do fato | 2.922.369 BOs com horário utilizável; ausentes e incertos permanecem sem horário |
| Bairros IBGE | 2.170 polígonos em 58 municípios; referência 2022 |
| Distritos | 96 na capital; GeoSampa |
| Bandeiras municipais | 616 imagens locais; autoria e licença por arquivo |

BOs localizados e estatísticas municipais são universos diferentes. Contagem de pontos não substitui o total oficial. O bairro informado no BO não equivale a um polígono IBGE. Períodos parciais, ausência de dados e base anterior zero são identificados.

Fontes, hashes, versões e critérios estão nos manifestos em `data/` e em [fontes](docs/fontes.md). Bandeiras: [flags-brasil / Wikimedia Commons](https://github.com/StrategicProjects/flags-brasil), com créditos em `data/flags/source.json` e na interface.

## Estrutura

| Diretório | Conteúdo |
| --- | --- |
| `data/` | Snapshots públicos, catálogos, malhas e manifestos versionados |
| `scripts/` | Downloads, transformações, servidor local, build e auditorias |
| `tests/` | Casos de teste e relatórios de execução |
| `docs/` | Fontes, metodologia, arquitetura e instruções de publicação |
| `docs/results/` | Evidências de auditoria e compatibilidade com Pages |
| `vendor/` | Leaflet e sua licença |

Os módulos de execução ficam na raiz, com caminhos relativos compatíveis com GitHub Pages e abertura local. `.server/`, `.browser-test/`, `.pages-site/` e `.release/` são saídas locais ignoradas pelo Git; arquivos brutos e backups de bases também são ignorados.

| Arquivo | Responsabilidade |
| --- | --- |
| `explorer.js` | Coordenação da seleção, filtros e ferramentas |
| `map-scene.js` | Mapa, panes, camadas e controles Leaflet |
| `app-state.js`, `query-state.js` | Estado observável e consultas compartilháveis |
| `friendly-ui.js`, `friendly-ui.css` | Navegação, controles progressivos e apresentação responsiva |
| `incident-loader.js`, `worker-client.js` | Carregamento, cache, retenção de meses, solicitações e falhas |
| `incident-worker.js` | Filtragem, agregação e rasterização fora da interface |
| `profile-panel.js`, `general-ranking-ui.js`, `spatial-study-ui.js` | Ferramentas de análise |
| `street-core.js`, `street-data.js`, `street-ui.js` | Geometria de trechos, consulta de vias e perfil histórico no mapa |
| `analysis-core.js`, `indicator-catalog.js`, `temporal-core.js` | Cálculos e definições |
| `csv.js` | Exportação uniforme e proteção de texto contra fórmulas |
| `tests/explorer-browser.js` | Suíte carregada apenas em modo de teste |
| `scripts/` | Aquisição, processamento, auditoria e execução local |

Detalhes: [arquitetura](docs/arquitetura.md), [modelo analítico](docs/modelo-analitico.md), [perfil regional](docs/perfil-da-regiao.md), [estudo espacial](docs/estudo-espacial.md) e [estudo de caso](docs/estudo-de-caso.md).

## Atualizar

Atualize apenas a fonte desejada. BOs exigem downloads grandes e nova deduplicação; nenhuma atualização é necessária para abrir o snapshot incluído.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-data.ps1 -Refresh
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/fetch-security.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-security.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-incidents.ps1 -Download
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-neighborhoods.ps1 -Download
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/sync-flags.ps1
```

Confira os parâmetros e manifestos de cada script antes de uma atualização. As fontes brutas ficam ignoradas pelo Git.

## Verificar

Desenvolvimento: PowerShell, Git, Microsoft Edge e `rg` para a auditoria. Inicie o servidor antes dos testes com `-Http`.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tests/publication-audit.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File tests/incidents-data.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File tests/neighborhoods-data.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1 -Http -Capture
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1 -Http -Mobile -Capture
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/smoke.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/audit-publication.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/audit-publication.ps1 -IncludeHistory -ReportPath docs/results/publication-history-audit.json
```

[GitHub Actions](.github/workflows/validate.yml) executa auditoria, validação dos dados e testes de navegador nos dois tamanhos de tela. Relatórios locais ficam em `tests/`; capturas e perfis temporários são ignorados. A auditoria com `-IncludeHistory` deve ser executada no checkout que contém `.git`; revisa também patches históricos, mensagens e identidades dos commits, sem registrar valores de possíveis segredos no relatório.

## Publicação e evolução

O código original usa a [licença MIT](LICENSE). Componentes, imagens e bases mantêm suas condições e [créditos próprios](THIRD_PARTY_NOTICES.md). Os dados derivados públicos da SSP permanecem no projeto. A [auditoria](docs/privacidade-e-publicacao.md) documenta verificações e limitações; não identificou um impedimento comprovado de publicação. Credenciais, perfis, logs e planilhas brutas permanecem locais.

Repositório: [lucas-borile/sp-sec-geo-data](https://github.com/lucas-borile/sp-sec-geo-data). Instruções de envio e publicação: [publicação](docs/publicacao.md).

O pacote estático para GitHub Pages é gerado por `scripts/build-pages.ps1`; o workflow `Pages` publica após a validação de um push em `main`. Anos disponíveis e textos de cobertura vêm dos metadados em `dataset-config.js`. [Auditoria de publicação e compatibilidade](docs/auditoria-publicacao-pages.md).

O carregamento HTTP aceita os mesmos pacotes JS/Base64 sem executar seu conteúdo e repete falhas transitórias até duas vezes. Arquivos ausentes ou inválidos permanecem erros explícitos. A consulta de ruas depende de provedores Overpass externos e informa indisponibilidade quando não consegue obter a geometria.

População por bairro, renda, educação, trabalho, policiamento e aluguel ainda não foram integrados. Próximas etapas: [evolução](docs/evolucao.md).
