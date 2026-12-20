# Auditoria de publicação e GitHub Pages

Revisão local de 20/12/2026. Destino previsto: `lucas-borile/sp-sec-geo-data`.

## Resultado

Não foi encontrado bloqueio técnico nos arquivos examinados. A criação do repositório remoto e a publicação do site não foram executadas: o conector não oferece criação de repositórios, e a janela do GitHub Desktop não ficou acessível à automação disponível nesta sessão. A autorização do usuário para publicar já foi dada.

## Dados fixos no código

| Item | Resultado |
| --- | --- |
| Contagens, taxas, rankings, composição e concentração | Calculados a partir dos pacotes versionados. Não foram encontrados resultados demonstrativos ou aleatórios no código da aplicação. |
| Ano inicial, anos dos seletores e cobertura | Passaram a vir dos metadados em `dataset-config.js`. Um teste com base futura 2029–2031 verifica atualização dos controles e identificação de ano parcial. |
| Base da variação municipal | Corrigida para o ano anterior ao selecionado; antes era sempre 2024. A visualização de tendência usa o par anual disponível mais recente. |
| Pesos e faixas | São escolhas do método: 50% letal e 50% patrimonial por padrão, percentis, faixas 33/66, grupos populacionais e limites de visualização. Não são observações da SSP. |
| 2022, código IBGE da capital e coordenadas de projeção | Referências necessárias ao formato binário, ao Censo, à integração dos distritos e à projeção espacial. Não representam dados privados nem valores fictícios. |
| Valores esperados em testes | Exemplos sintéticos e contagens de referência permanecem em `tests/` e no verificador do navegador. O site normal não carrega a suíte. |
| Pacotes estáticos em `data/` | São um snapshot público, com fontes e hashes. O site não consulta a SSP em tempo real. 2026 termina em outubro; taxas municipais completas cobrem 2024 e 2025. |

## Privacidade e arquivos publicados

- A varredura não encontrou padrões de credenciais, chaves privadas ou caminhos locais de usuário nos arquivos candidatos. No catálogo de bairros, não encontrou os formatos verificados de CPF, e-mail e telefone. O resultado reproduzível está em [publication-audit.json](results/publication-audit.json).
- Foram validados todos os **4.086.487 registros binários**, suas referências e seus hashes. O formato não contém nome de pessoa, documento, contato, número do BO ou endereço textual completo.
- Permanecem coordenadas exatas, dia da ocorrência, natureza, município, bairro textual e distrito quando disponíveis. Isso não constitui anonimização e permite associações por local e data. O texto de bairro tem 23 denominações de caráter residencial; esse achado isolado não identifica uma pessoa nem demonstra sigilo. Os dados públicos foram mantidos conforme a decisão do projeto.
- Planilhas brutas, arquivos antigos, logs, perfis de navegador, credenciais, `.release/` e `.pages-site/` ficam fora do envio. O empacotamento do Pages inclui somente aplicação, dados públicos, componentes e créditos.
- A aplicação não solicita localização do usuário nem usa analytics, cookies de autenticação ou armazenamento de credenciais. As consultas compartilhadas ficam no fragmento da URL. As imagens cartográficas são requisitadas ao OpenStreetMap, que recebe os dados normais da conexão, incluindo IP e os tiles solicitados.
- O repositório local tinha um único commit inicial (`2dc029d`). Seus 846 arquivos haviam sido conferidos por SHA-256 antes do commit. A revisão do snapshot foi repetida com Git, incluindo arquivos rastreados e ignorados, sem achados. `git fsck` não apontou problemas. O novo commit de preparação contém apenas os ajustes e relatórios desta revisão; não foi necessário reescrever histórico.

Limites: a busca por padrões não detecta todo dado pessoal em texto livre e não substitui uma avaliação jurídica de sigilo ou licenças. O script de varredura geral não percorre automaticamente versões antigas; a conferência de histórico acima se refere ao repositório local preparado nesta sessão. Não foi possível revisar eventual histórico de outro repositório remoto.

## Compatibilidade com GitHub Pages

- Aplicação estática: HTML, CSS, JavaScript, imagens e dados locais. O PowerShell serve apenas para desenvolvimento, processamento e testes; não é necessário no servidor de produção.
- Caminhos relativos, inclusive cargas de meses, bairros e bandeiras. O empacotador verifica maiúsculas/minúsculas exatas, pois Pages usa caminhos sensíveis a caixa.
- Worker criado com `Blob` no navegador; não depende de Node, API privada, backend, chave ou cabeçalho especial do servidor local. URLs das consultas usam fragmentos; não exigem reescrita de rotas.
- `.nojekyll` incluído. O workflow usa artefato estático e `actions/deploy-pages`, com permissões de Pages no job de deploy.
- Pacote aproximadamente **184,09 MiB**, abaixo do limite de **1 GB** do site. O relatório exato está em [pages-build.json](results/pages-build.json). GitHub também aplica limite flexível de tráfego; as partes de ocorrências são carregadas conforme o período consultado.
- A aplicação foi servida em `/sp-sec-geo-data/` e conferida no Edge desktop e móvel, sem erros de JavaScript, erros HTTP de recursos locais ou scripts escapando do prefixo durante os cenários verificados. Tiles externos ficam bloqueados no verificador automatizado; disponibilidade e aparência do mapa-base externo não são comprovadas por esse teste. Isso é uma simulação local, não um deploy remoto comprovado.

## Verificações

| Verificação | Resultado |
| --- | --- |
| Transformação e reconciliação municipal | 9 verificações |
| Importação e binário de ocorrências | 13 verificações; 4.086.487 pontos |
| Malhas de bairros | 7 verificações; 2.170 polígonos |
| Integração desktop | 106 verificações |
| Integração móvel | 106 verificações |
| Aplicação normal no prefixo de Pages | 7 verificações em desktop e 7 em celular |
| Empacotamento estático | Hashes, referências locais, referências dinâmicas e tamanho conferidos |

Os relatórios de integração ficam em `tests/*-results.json`. Os comandos para repetir as verificações e publicar estão em [publicacao.md](publicacao.md).

Fontes de requisitos: [limites do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [workflows personalizados de Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), [política de tiles do OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/).
