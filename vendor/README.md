# Leaflet

Leaflet 1.9.4, fornecido localmente sob a licença em `LICENSE`.

Origem: https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js e `leaflet.css`. Versão estável 1.x documentada em https://leafletjs.com/download e https://leafletjs.com/reference-1.9.4.html.

SHA-256:

- `leaflet.js`: `DB49D009C841F5CA34A888C96511AE936FD9F5533E90D8B2C4D57596F4E5641A`
- `leaflet.css`: `A7837102824184820DFA198D1EBCD109FF6D0FF9A2672A074B9A1B4D147D04C6`

Os cinco ícones originais em `images/` vêm de `https://unpkg.com/leaflet@1.9.4/dist/images/`, sob a mesma licença. Incluem os ícones do controle nativo de camadas, nas duas resoluções.

Nenhuma biblioteca é carregada por CDN em tempo de execução. O mapa de ruas fica ativo por padrão via HTTP/HTTPS, com tiles OpenStreetMap, atribuição e Referer do navegador. O modo escuro aplica filtro CSS apenas aos tiles, mantendo as cores semânticas dos pontos. Não há prefetch ou download offline de tiles. Os testes de navegação não buscam tiles; a captura visual carrega apenas a vista final.
