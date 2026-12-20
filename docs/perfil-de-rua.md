# Perfil de rua

Ative **Rua**, aproxime o mapa (zoom 15 ou maior) e clique próximo ao eixo da via. O cartão mostra composição, crime mais frequente, horários, dia da semana e comparação anual. Desative **Rua** para retomar a seleção normal de cidades e bairros.

## Recorte

A consulta identifica a via nomeada mais próxima, até 65 m do clique. Une segmentos conectados de mesmo nome, seguindo a continuação mais reta, e recorta até 250 m para cada lado. Vias curtas podem resultar em menos de 500 m. Uma faixa de 40 m para cada lado define quais BOs entram na análise; as extremidades também têm raio de 40 m.

O período e o tipo de crime seguem os filtros do mapa. Cidade, bairro e enquadramento não limitam esse corredor: ele tem recorte espacial próprio. Alterar o período, o tipo ou a região fecha o cartão para evitar manter resultados antigos. A seleção de rua não é salva no link compartilhável.

Proximidade do eixo não comprova o endereço da ocorrência. O corredor pode incluir imóveis e cruzamentos. Usa o traçado OSM atual para consultar fatos históricos, sem reconstruir mudanças passadas da via. Contagens refletem somente BOs geolocalizados disponíveis, não todos os crimes nem exposição de pessoas ao crime.

## Horários

O horário vem de `HORA_OCORRENCIA_BO`, e a incerteza do campo de período (`DESCR_PERIODO` ou `DESC_PERIODO`). É o relógio local informado na fonte, sem conversão de fuso. Não é o horário de registro do boletim.

São aceitos horários de planilha ou textos válidos de hora/minuto/segundo. Informação ausente, inválida ou com período incerto/indeterminado/não informado permanece desconhecida. Meia-noite só é aceita quando existe um período declarado; zero sem esse contexto não vira um horário real. Duplicatas com horários válidos conflitantes ficam sem horário (7 BOs).

Dos 4.086.487 BOs, 2.922.369 têm horário utilizável e 1.164.118 não têm. Esses últimos continuam nas contagens gerais, mas não nas distribuições horárias. Um horário válido de meia-noite é distinto de horário ausente no formato binário.

O cartão mostra a distribuição em 24 horas sempre que existe pelo menos um BO com horário. O seletor começa em **Todos os crimes** e permite consultar cada natureza separadamente. A cobertura e o denominador acompanham a seleção, sem misturar a cobertura geral com a de um crime específico.

São comparadas 24 janelas de duas horas, em intervalos de uma hora, inclusive as que atravessam a meia-noite. O percentual usa como denominador os BOs com horário da seleção atual. Empates são identificados; se todas as janelas tiverem a mesma contagem, nenhuma é apresentada como predominante.

Menos de 20 BOs com horário gera aviso de amostra pequena; cobertura abaixo de 60% gera aviso sobre os registros sem horário. São referências de apresentação, não testes de significância. Os avisos não ocultam a distribuição nem sua faixa mais frequente. Não há exigência de três meses ou de cinco BOs na faixa: uma janela mensal também pode ser descrita.

A descrição não estima risco individual nem demonstra um padrão estável. Com nenhum horário válido, o cartão informa essa ausência explicitamente, sem inventar horários para os demais BOs.

## Calendário e comparação

Com pelo menos 20 BOs no trecho, o dia da semana destacado é o de maior média por dia elegível do calendário selecionado. Por exemplo, a contagem das segundas é dividida pelo número real de segundas daquele período.

A comparação usa os mesmos meses do ano anterior, somente quando todos estão disponíveis e a janela tem até 12 meses. A variação considera BOs por dia para acomodar diferenças no calendário. Base anterior zero não produz crescimento percentual. Falha no carregamento não é apresentada como ausência de ocorrências.

## Cartografia e serviços

Os eixos vêm do [OpenStreetMap](https://www.openstreetmap.org/copyright), consultados pelo protocolo [Overpass QL](https://wiki.openstreetmap.org/wiki/Overpass_QL). A configuração em `data/streets/config.js` usa VK Maps Overpass e Private.coffee, serviços que admitem aplicações de terceiros; consulte a [lista de instâncias](https://wiki.openstreetmap.org/wiki/Overpass_API) e as [condições do Private.coffee](https://overpass.private.coffee/).

Cada clique faz uma consulta limitada a 350 m, com limites de tempo, tamanho e número de vias. O cliente tenta GET nos provedores configurados e, se necessário, POST no principal. A tentativa individual tem limite de 22 segundos, e a sequência inteira, 45 segundos. Respostas XML de erro, inclusive com HTTP 200, não são aceitas como geometrias vazias. Há aviso ao tentar novamente e um botão de repetição após falha.

O cliente espaça solicitações em pelo menos 1,1 segundo, mantém até 24 respostas em memória e cancela consultas substituídas. Não consulta áreas antecipadamente. Só envia a coordenada clicada: os BOs não saem do navegador. Indisponibilidade dos provedores gera uma mensagem, sem inventar ruas ou resultados. Enquanto **Rua** está ativo, os tooltips de cidades e bairros não interrompem o cartão de análise.

## Verificação

`tests/streets-browser.js` cobre geometria, distância ao corredor, horários desconhecidos e meia-noite, amostras pequenas, empates, seleção de crime e denominadores, cache, filtros e fechamento do cartão. Roda na suíte de desktop e celular sem depender do Overpass externo.

Uma consulta real da Avenida Brigadeiro Faria Lima confirmou geometria, acesso pelo navegador e reconciliação das contagens: [resultado](results/street-live-check.json). É um teste de um trecho e período específicos, não um perfil de toda a avenida.

A migração dos horários foi conferida registro a registro: [auditoria](results/incidents-time-upgrade.json). Coordenadas, datas, naturezas, município, distrito, bairro e procedência mantiveram os mesmos bytes da versão anterior.
