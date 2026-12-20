# Arquitetura

Aplicação estática em uma página, com Leaflet e módulos JavaScript clássicos. Preserva o funcionamento local e evita instalação para o usuário. Não há backend de negócio; `serve.ps1` serve arquivos somente no loopback.

## Fluxo

1. Manifestos e catálogos descrevem os snapshots publicados.
2. `SPState` mantém namespaces observáveis de mapa, ferramentas, ranking, comparação, estudo e perfil. Controladores atualizam o estado; os cálculos dos painéis usam esse estado.
3. `SPIncidentLoader` carrega até três meses simultaneamente, valida o tamanho e aguarda confirmação do worker. Aceita binário direto quando o manifesto oferecer `binary`; o snapshot atual continua com JS/Base64.
4. `SPWorkerClient` associa respostas às solicitações, aplica tempo limite e rejeita pendências quando o worker falha. Buffers são transferidos, sem cópia de envio.
5. O worker guarda índices selecionados, totais regionais, composição, série mensal e totais municipais. A chave inclui filtros, geometria e revisões dos meses consultados.
6. Arrastar, alterar zoom ou mudar a escala da concentração reutiliza a seleção. O desenho considera a janela; as estatísticas consideram a região inteira. Trocar filtros, substituir ou remover dados invalida a seleção correspondente.
7. Painéis de perfil, ranking e estudo apresentam resultados. `SPCsv` aplica o mesmo contrato de exportação.

## Memória e cache

O cache de meses tem orçamento alvo de 96 MiB: registro binário de 24 bytes e duas coordenadas projetadas de 4 bytes. Meses inativos são descartados pelo uso menos recente. Meses ativos e retidos por um cálculo não são removidos.

Consultas que exigem mais dados podem exceder o orçamento temporariamente, mantendo todos os registros. Não há amostragem nem corte silencioso. Ao liberar a consulta ou reduzir o período, meses elegíveis são descartados. O orçamento não inclui o restante da memória do navegador, raster, polígonos e índices da seleção.

Arquivos em diretórios com `buildId` recebem cache longo no servidor local. Catálogos e código continuam revalidados. Uma hospedagem externa deve configurar seus próprios cabeçalhos.

## Consultas compartilháveis

`SPQuery` serializa IDs, meses, filtros, parâmetros municipais, ranking, cidades comparadas, regiões salvas, visualização e camadas no fragmento `#q=`, versão `v:1`. Não serializa geometrias nem BOs. Restauração valida período e controles disponíveis. O mesmo link em um snapshot futuro pode produzir valores revisados; a versão dos dados permanece no manifesto.

## Testes

`tests/explorer-browser.js` só é carregado por queries explícitas de teste. Recebe adaptadores de leitura para estado dinâmico e fica fora do código principal da interface.

Há casos para cache/invalidação, retenção de memória, falhas e tempo limite, calendário, pessoas-ano, CSV, consultas compartilhadas, limites espaciais, empates e reconciliação dos registros de produção. Fontes brutas não precisam ser baixadas para testar o snapshot.

A suíte integrada é extensa. Próximos componentes puros devem ganhar testes menores para facilitar diagnóstico, preservando os cenários completos de desktop e celular.
