# Revisão de privacidade antes da publicação

Revisão dos arquivos locais em 20/12/2026. Esta revisão técnica procura exposições no código e nos dados; não certifica anonimização nem determina sigilo ou autorização de republicação.

## Resultado

- Não foram encontrados padrões de credenciais, chaves privadas ou caminhos do usuário nos arquivos candidatos à publicação. O relatório reproduzível está em [results/publication-audit.json](results/publication-audit.json), sem valores de possíveis segredos.
- No catálogo de bairros não foram encontrados padrões de CPF com ou sem pontuação, e-mail ou telefone no formato verificado. Isso não detecta todos os dados pessoais possíveis em texto livre.
- As cinco planilhas originais da SSP contêm `NUM_BO`, `LOGRADOURO`, `NUMERO_LOGRADOURO`, datas, horário e coordenadas. Os cabeçalhos foram inspecionados; não há colunas dedicadas a nome de vítima, CPF, RG ou contato nesses arquivos. Ausência de coluna não garante ausência de informação pessoal em outros campos. Todas as planilhas permanecem locais, ignoradas pelo Git.
- Perfis temporários do navegador, caches, bancos locais, logs, exportações de sessão e arquivos de credenciais são excluídos pelo `.gitignore`. Três logs de teste continham caminhos locais do usuário; não entram na publicação.
- As 58 partes ativas dos pontos foram decodificadas e os 4.086.487 registros passaram na validação de formato, coordenadas, datas, índices de catálogo e hashes. Cada registro tem 24 bytes; não existe campo para nome de pessoa, endereço textual completo ou número do BO. Pacotes antigos sem versão também foram excluídos da publicação, preservados no disco.
- Não foi encontrada pasta ou arquivo `.git` nesta pasta nem nas pastas ancestrais. Portanto não existe histórico Git local para inspecionar nesta revisão. Um repositório remoto preexistente não foi acessado.

## Ressalva: dados individuais de ocorrências

O pacote do mapa **não deve ser descrito como anonimizado**. Conserva latitude/longitude com seis casas decimais, dia do fato, natureza e bairro de cada BO. A versão 2 também conserva o minuto local do fato quando utilizável (2.922.369 registros); não inclui identificador do BO, endereço textual completo, nome de pessoa ou contato. A combinação desses campos pode permitir associar um evento a informações de outras fontes, inclusive quando o ponto corresponde a uma residência.

A integração de horários preservou exatamente os primeiros 22 bytes dos 4.086.487 registros, alterando apenas o campo antes reservado. Resultado: [auditoria da migração](results/incidents-time-upgrade.json). A análise de ruas consulta o traçado público no Overpass enviando apenas a posição clicada. Nenhum BO é enviado a esses serviços.

`BAIRRO` é texto livre de origem. Foram encontradas 23 entradas com referência a residência ou à casa da vítima; parte pode ser nome de conjunto residencial, mas não há garantia de que todas sejam apenas topônimos. Não reproduzimos essas entradas neste relatório. Esse campo exige revisão de conteúdo; não deve ser tratado como um catálogo oficial de nomes inofensivos.

Os créditos das bandeiras contêm nomes públicos de autores. Eles foram preservados com as respectivas licenças; não são nomes de vítimas ou usuários do projeto.

**A auditoria não demonstrou sigilo, exposição concreta de uma pessoa ou impedimento específico de republicação dos dados oficiais.** As 23 entradas citadas não comprovam identificação pessoal. A recomendação inicial de excluir todos os pontos foi mais restritiva que os achados justificavam; os dados derivados públicos da SSP permanecem no projeto, com fontes e versões documentadas. O risco de associação por coordenada/data é uma limitação, não um bloqueio automático para publicação. Credenciais, logs, perfis e fontes brutas continuam ignorados.

## Repetir a verificação

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/audit-publication.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File tests/incidents-data.ps1
```

O primeiro comando requer `rg` e verifica os arquivos não ignorados. Quando houver Git, inclui arquivos já rastreados e identifica os ignorados que continuem no índice. Não inspeciona commits antigos. A detecção foi verificada com uma credencial sintética temporária, removida ao final; nenhum valor de credencial é gravado no relatório. O segundo comando valida os registros binários de produção.

`.gitignore` não retira arquivos de commits anteriores nem impede um `git add -f`. Se os dados já tiverem sido enviados a outro repositório, seu histórico precisará de uma revisão separada. A revisão atual não publicou nem enviou arquivos ao GitHub.
