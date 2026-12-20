# Concentração no mapa

Ative “Concentração” no cartão da região, no botão do Leaflet ou no seletor nativo de camadas. O padrão agora é Heatmap; escolha “Grade” no seletor de visualização para usar as células descritas aqui. Veja também [heatmap](heatmap.md). A camada usa os mesmos BOs, período, região, categoria e natureza selecionados. Não há importação nem alteração de dados.

## Células e resolução

Uma grade fixa agrega BOs em células quadradas no plano de uma projeção Lambert azimutal equivalente esférica, centrada em latitude −22,5° e longitude −48,5°, com raio de 6.371.007,1809 m e origem fixa. Referência da família de projeção e parâmetros: [PROJ — Lambert Azimuthal Equal Area](https://proj.org/en/stable/operations/projections/laea.html).

Os lados são apresentados como aproximações em metros: 250, 500, 1.000, 2.000, 4.000, 8.000 ou 16.000. O modelo esférico e a representação de quatro cantos no Leaflet destinam-se à visualização; não substituem levantamento geodésico. Células de mesmo tamanho têm a mesma área no plano equivalente. Os tamanhos são múltiplos aninhados e compartilham a origem: a grade não se desloca ao arrastar o mapa.

“Automático” escolhe uma resolução legível conforme a escala, buscando aproximadamente 18 pixels por lado. O tamanho efetivo aparece junto à legenda. Um tamanho manual é mantido no zoom e arraste. Quando uma célula teria menos de seis pixels por lado, o sistema solicita aproximar o mapa ou usar células maiores; não apresenta uma grade ilegível nem trunca células ou BOs silenciosamente.

Compare regiões ou períodos usando o mesmo tamanho de célula e os mesmos filtros. Células maiores reúnem naturalmente mais registros; mudar o tamanho pode revelar ou esconder padrões.

## Contagens e cores

Cada BO aceito pelos filtros pertence a uma única célula, determinada pela parte inteira de suas coordenadas projetadas divididas pelo tamanho. A agregação acontece no worker.

A legenda usa faixas absolutas e fixas de BOs por célula: 1–4, 5–19, 20–99, 100–499, 500–2.499 e 2.500 ou mais. Tons âmbar mais claros representam mais registros. A escala não é recalibrada para tornar cada tela igualmente intensa. As cores das categorias de crime permanecem no detalhamento da célula; intensidade da grade não representa categoria letal ou risco.

Só células ocupadas que intersectam a área visível são desenhadas. Cada uma inclui todos os BOs filtrados pertencentes à célula, mesmo os pontos fora da tela. Uma margem conservadora ao redor da vista permite agregar integralmente essas células na extensão de São Paulo. O total “nessas células” pode incluir pontos um pouco além da tela e não precisa ser igual ao total da região na HUD.

A HUD continua descrevendo a região selecionada inteira. Para células que atravessam uma borda de bairro, distrito ou município selecionado, contam apenas os BOs daquele recorte; não se interpreta essa contagem como densidade de uma área integral. Não há soma de áreas oficiais nem cálculo populacional por célula.

Passe o cursor para ver a contagem. Clique para abrir quantidade, média diária e composição por categoria, com período e indicação do recorte. Células sem BOs filtrados não recebem preenchimento; isso não demonstra ausência de crime real.

## Uso e limites

Ao ativar a concentração, os pontos e o preenchimento municipal são temporariamente desligados para manter a grade legível. Ao sair, os estados anteriores são restaurados. É possível sobrepor pontos pelo controle nativo de camadas. A legenda da grade é identificada como BOs por célula.

Trocar período, região, tipo ou tamanho descarta as células anteriores enquanto o novo resultado é processado. Durante carregamento incompleto, não se apresenta uma grade parcial como completa.

Esta é uma agregação descritiva de BOs com coordenadas publicadas e plausíveis. Não é teste de significância espacial, previsão, taxa por morador ou probabilidade de vitimização. Subnotificação, diferenças de localização, coordenadas repetidas e precisão dos pontos afetam os padrões. Pontos coincidentes são preservados e contam como BOs distintos quando são registros distintos na base deduplicada.
