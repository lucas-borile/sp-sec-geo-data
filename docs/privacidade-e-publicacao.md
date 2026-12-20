# Revisão de privacidade antes da publicação

Revisão dos arquivos publicáveis e do histórico Git em 20/12/2026. Esta revisão técnica procura exposições no código e nos dados; não certifica anonimização nem determina sigilo ou autorização de republicação.

## Resultado

- Não foram encontrados padrões de credenciais, chaves privadas ou caminhos do usuário nos arquivos candidatos à publicação. O relatório reproduzível está em [results/publication-audit.json](results/publication-audit.json), sem valores de possíveis segredos.
- No catálogo de bairros não foram encontrados padrões de CPF com ou sem pontuação, e-mail ou telefone no formato verificado. Isso não detecta todos os dados pessoais possíveis em texto livre.
- As cinco planilhas originais da SSP contêm `NUM_BO`, `LOGRADOURO`, `NUMERO_LOGRADOURO`, datas, horário e coordenadas. Os cabeçalhos foram inspecionados; não há colunas dedicadas a nome de vítima, CPF, RG ou contato nesses arquivos. Ausência de coluna não garante ausência de informação pessoal em outros campos. Todas as planilhas permanecem locais, ignoradas pelo Git.
- Perfis temporários do navegador, caches, bancos locais, logs, exportações de sessão e arquivos de credenciais são excluídos pelo `.gitignore`. Três logs de teste continham caminhos locais do usuário; não entram na publicação.
- As 58 partes ativas dos pontos foram decodificadas e os 4.086.487 registros passaram na validação de formato, coordenadas, datas, índices de catálogo e hashes. Cada registro tem 24 bytes; não existe campo para nome de pessoa, endereço textual completo ou número do BO. Pacotes antigos sem versão também foram excluídos da publicação, preservados no disco.
- O checkout Git publicável foi revisado com `-IncludeHistory`: patches, textos removidos, mensagens e identidades de todos os commits alcançáveis pelas referências locais. Resultado: [auditoria do histórico](results/publication-history-audit.json). A revisão não encontrou padrões de credenciais, caminhos de perfil local ou nome da conta local nesses conteúdos. Autores e committers usam a identificação pública do repositório e e-mail `noreply` do GitHub.

## Ressalva: dados individuais de ocorrências

O pacote do mapa **não deve ser descrito como anonimizado**. Conserva latitude/longitude com seis casas decimais, dia do fato, natureza e bairro de cada BO. A versão 2 também conserva o minuto local do fato quando utilizável (2.922.369 registros); não inclui identificador do BO, endereço textual completo, nome de pessoa ou contato. A combinação desses campos pode permitir associar um evento a informações de outras fontes, inclusive quando o ponto corresponde a uma residência.

A integração de horários preservou exatamente os primeiros 22 bytes dos 4.086.487 registros, alterando apenas o campo antes reservado. Resultado: [auditoria da migração](results/incidents-time-upgrade.json). A análise de ruas consulta o traçado público no Overpass enviando apenas a posição clicada. Nenhum BO é enviado a esses serviços.

`BAIRRO` é texto livre de origem. Foram encontradas 23 entradas com referência a residência ou à casa da vítima; parte pode ser nome de conjunto residencial, mas não há garantia de que todas sejam apenas topônimos. Não reproduzimos essas entradas neste relatório. Esse campo exige revisão de conteúdo; não deve ser tratado como um catálogo oficial de nomes inofensivos.

Os créditos das bandeiras contêm nomes públicos de autores. Eles foram preservados com as respectivas licenças; não são nomes de vítimas ou usuários do projeto.

**A auditoria não demonstrou sigilo, exposição concreta de uma pessoa ou impedimento específico de republicação dos dados oficiais.** As 23 entradas citadas não comprovam identificação pessoal. A recomendação inicial de excluir todos os pontos foi mais restritiva que os achados justificavam; os dados derivados públicos da SSP permanecem no projeto, com fontes e versões documentadas. O risco de associação por coordenada/data é uma limitação, não um bloqueio automático para publicação. Credenciais, logs, perfis e fontes brutas continuam ignorados.

## Repetir a verificação

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/audit-publication.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/audit-publication.ps1 -IncludeHistory -ReportPath docs/results/publication-history-audit.json
powershell -NoProfile -ExecutionPolicy Bypass -File tests/incidents-data.ps1
```

As auditorias requerem `rg` e verificam os arquivos não ignorados. Quando houver Git, incluem arquivos já rastreados e identificam os ignorados que continuem no índice. `-IncludeHistory` deve ser executado no checkout com `.git`; revisa os patches históricos e identidades dos commits. Pacotes numéricos de pontos e imagens binárias não são tratados como texto livre. A detecção foi verificada com uma credencial sintética temporária, removida ao final; nenhum valor de credencial é gravado no relatório. O teste de dados valida os registros binários de produção.

`.gitignore` não retira arquivos de commits anteriores nem impede um `git add -f`. O histórico verificado é o alcançável pelas referências locais do checkout; objetos locais sem referência, anexos, issues, outros repositórios e perfis pessoais do GitHub ficam fora dessa revisão. A revisão não altera o histórico nem remove dados públicos da SSP.
