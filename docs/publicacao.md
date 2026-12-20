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
- A publicação do site no GitHub Pages é uma etapa separada. Este procedimento publica o repositório e não ativa o site.

## Estado desta preparação

A conta conectada foi identificada como `lucas-borile`. A conexão disponível nesta sessão não oferece uma operação para criar repositórios, e Git/GitHub CLI não estavam instalados. Portanto, os arquivos e comandos estão preparados localmente; a criação remota e o primeiro envio ainda precisam ser executados.
