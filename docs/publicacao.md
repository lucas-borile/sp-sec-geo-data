# Publicação no GitHub

Destino: `lucas-borile/sp-sec-geo-data`. Código original: MIT. Dados, bandeiras e dependências mantêm os créditos em [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

## Pacote para revisão

Na pasta do projeto:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/prepare-repository.ps1
```

O comando executa a auditoria e copia os arquivos permitidos pelo `.gitignore` para uma pasta nova em `.release/`. Inclui a aplicação, os dados derivados ativos, as licenças, a documentação, os testes e o workflow. Não inclui planilhas brutas, arquivos antigos, perfis do navegador, logs, credenciais ou a própria `.release/`.

Cada arquivo copiado tem seu SHA-256 comparado ao original. Um inventário com caminhos, tamanhos e hashes fica ao lado da pasta exportada. Os arquivos de dados são copiados sem transformação. A exportação não altera arquivos existentes nem apaga versões anteriores.

## Criar o repositório e fazer o primeiro envio

Requer **Git**, **GitHub CLI (`gh`)** e **ripgrep (`rg`)** instalados. Abra um novo terminal depois da instalação. Autentique a conta `lucas-borile`:

```powershell
gh auth login
```

Execute na pasta original do projeto:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/publish-github.ps1
```

O script cria um pacote auditado, inicializa `main` nessa cópia, configura o autor somente nesse repositório, cria o primeiro commit e cria **um repositório público** com envio dos arquivos. Para repositório privado, acrescente `-Visibility private`. O Git fica na cópia exportada; o projeto original continua intacto. O destino deve estar livre: o script não sobrescreve um repositório existente.

Se o envio falhar depois da criação, use a pasta exportada indicada no terminal para verificar `git status` e `git remote -v` e concluir o envio com `git push -u origin main`. Não repita a criação sem conferir o resultado anterior.

## Depois do envio

- Confira a execução de **Validate** na aba **Actions**. O workflow verifica os arquivos, os dados e a interface em desktop e celular.
- Continue o desenvolvimento na cópia que contém `.git`, ou clone o repositório em uma nova pasta.
- Em **Settings → Pages → Build and deployment**, selecione **GitHub Actions**. O workflow [Pages](../.github/workflows/pages.yml) publica depois de uma execução bem-sucedida de **Validate** causada por um push em `main`. Também pode ser acionado manualmente pela aba **Actions**, após os testes.
- O workflow empacota somente os arquivos estáticos necessários: não publica scripts PowerShell, testes, metadados Git ou downloads brutos como arquivos do site. O código-fonte continua no repositório.
- Endereço esperado para o repositório público: `https://lucas-borile.github.io/sp-sec-geo-data/`. O endereço só estará ativo depois da criação do repositório, da configuração de Pages e de um deploy bem-sucedido.

## Verificar o pacote do Pages

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-pages.ps1
```

O destino padrão é `.pages-site/site`. Use `-OutputPath .pages-site/outra-versao` se já existir. O script confere hashes, caminhos locais com maiúsculas/minúsculas exatas, todas as referências dinâmicas dos índices e o limite de tamanho do site. A pasta é ignorada pelo Git.

Os scripts e estilos referenciados no HTML publicado recebem `?v=` com o hash de seu conteúdo. Isso separa as versões no cache do navegador e evita combinar módulos de atualizações diferentes. Na primeira publicação com esse recurso, use `Ctrl+Shift+R` para renovar um HTML antigo que já esteja em cache.

Para reproduzir o caminho de um site de projeto, sirva o pacote:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/serve.ps1 -Port 8788 -RootPath "$PWD/.pages-site/site" -MountPath sp-sec-geo-data
```

Em outro terminal, rode a aplicação sem modo de teste:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/smoke.ps1 -BaseUri http://127.0.0.1:8788/sp-sec-geo-data/
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/smoke.ps1 -Mobile -BaseUri http://127.0.0.1:8788/sp-sec-geo-data/
```

## Estado desta preparação

A conta conectada foi identificada como `lucas-borile`. GitHub Desktop foi instalado, e seu Git integrado foi usado para preparar o repositório local em `.release/sp-sec-geo-data-20261220T154812734Z`. A conexão disponível nesta sessão não oferece criação de repositórios, e a janela do Desktop não ficou acessível à automação. A criação remota, o primeiro envio e a configuração de Pages ainda não foram executados. Esta limitação não é uma pendência de autorização do usuário.

Resultados e limites da revisão: [auditoria de publicação e Pages](auditoria-publicacao-pages.md).
