# Heatmap de ocorrências

“Concentração” abre por padrão o modo **Heatmap**. Use o seletor do controle inferior para alternar entre Heatmap e Grade. Pontos e preenchimento municipal são temporariamente desligados ao ativar a concentração e restaurados ao sair. As categorias originais e seus filtros continuam disponíveis.

## Manchas contínuas

O heatmap é gerado no worker a partir de cada BO aceito pelos filtros de região, período, categoria e natureza. Não é um desfoque dos quadrados da grade e não usa amostragem dos BOs. Registros coincidentes mantêm contribuições distintas.

Os pontos são projetados nas coordenadas de tela do Leaflet e acumulados com distribuição bilinear em um raster de dois pixels de tela por amostra. Três convoluções de caixa separáveis aproximam uma suavização gaussiana. O raio exibido corresponde aproximadamente ao suporte de três desvios da suavização; o algoritmo discreto é uma aproximação visual, não uma estimação inferencial validada.

O cálculo inclui pontos no entorno da vista, até o alcance da suavização, para evitar cortar manchas na borda da tela. A imagem final é recortada para a área visível. O processamento permanece no worker; somente o raster reduzido é enviado ao mapa. Se os pontos estiverem desligados, não se rasterizam seus marcadores individuais.

“Automático” usa aproximadamente 40 pixels de alcance e mostra o raio aproximado em metros na escala atual. O modo manual fixa o raio em metros, convertido em pixels pela escala no centro da vista. Essa aproximação pode variar espacialmente em vistas muito extensas. Raios abaixo de oito ou acima de 512 pixels pedem ajuste de zoom ou raio, evitando renderização ilegível ou consumo desproporcional de memória.

## Intensidade

A cor segue uma transformação logarítmica fixa da soma suavizada das contribuições próximas. Ela não é normalizada pelo maior valor da tela: uma nova concentração que entra na vista não redefine toda a escala. Compare mantendo período, filtros, raio manual e escala semelhantes.

A legenda “Intensidade suavizada” indica menor ou maior concentração. Não é uma contagem exata por pixel, teste de significância, probabilidade de crime ou taxa populacional. No heatmap, vermelho indica intensidade alta; nos marcadores individuais, vermelho continua indicando categoria letal. São legendas distintas.

As manchas podem ultrapassar limites de bairros ou aparecer entre pontos por causa da suavização. Isso não cria novos BOs nem afirma que um fato aconteceu naquela posição. A HUD mantém contagens exatas e composição da região inteira, sem usar os pixels da imagem como dados.

## Contagem ao clicar

Clique em uma área do heatmap para inspecionar um círculo com o raio exibido. O worker conta os BOs efetivamente dentro da distância esférica ao clique, mantendo todos os filtros. O popup mostra total, média diária e composição por categoria. A contagem do círculo é exata em relação à seleção e ao modelo de distância; não é uma leitura da intensidade suavizada.

Trocar região, período, filtros, raio ou visualização invalida a inspeção anterior. Durante o carregamento do período, o mapa não apresenta uma imagem parcial como concluída. Os dados de origem, a deduplicação e os indicadores municipais não são alterados.

A grade continua disponível para análise de células fixas e contagens auditáveis: [concentração espacial](concentracao-espacial.md).
