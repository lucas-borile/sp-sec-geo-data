# Contribuir

O projeto usa JavaScript e Leaflet sem etapa de instalação para executar o mapa. Abra `Abrir mapa.cmd`; os procedimentos de desenvolvimento estão no [README](README.md).

Mudanças na interface devem manter a tela única, nomes legíveis no mapa, períodos explícitos e distinção entre BOs localizados e indicadores municipais. Preserve as ferramentas existentes e teste desktop e celular.

Mudanças nos dados devem registrar fonte, período, referência territorial, transformação e hash no manifesto. Gere uma nova versão do snapshot; não edite manualmente pacotes imutáveis nem altere o significado dos campos existentes.

Antes de propor uma mudança:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/audit-publication.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1 -Http
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1 -Http -Mobile
```

Para alterações de processamento, execute também os testes de `incidents-data.ps1`, `security-data.ps1` e `neighborhoods-data.ps1`. Inicie o servidor local antes dos testes HTTP.

No pull request, descreva o comportamento alterado, o motivo, os testes executados e limitações. Evite incluir arquivos brutos, perfis de navegador, credenciais e saídas temporárias. Os dados publicados e as imagens de terceiros mantêm seus próprios créditos; a licença MIT cobre o código original.
