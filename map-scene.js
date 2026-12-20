window.SPMapScene = function (options) {
  'use strict';
  const {reduced, testing, http, message, toggleConcentration} = options;
  // The basemap stays visible beneath lightly painted analytical layers.
  const map = L.map('map', {zoomControl: false, minZoom: 5, maxZoom: 19, zoomAnimation: !reduced, fadeAnimation: !reduced});
  function closeHelpers(keep=null,tooltipsOnly=false) {
    const previous=[];
    map.eachLayer(layer=>{
      const tooltip=layer instanceof L.Tooltip&&!layer.options.permanent;
      if(layer!==keep&&(tooltip||(!tooltipsOnly&&layer instanceof L.Popup)))previous.push(layer);
    });
    previous.forEach(layer=>layer.remove());
  }
  // Leaflet coordinates popups, but hover tooltips can otherwise remain on several layers.
  map.on('tooltipopen popupopen',event=>{
    if(event.tooltip&&window.SPStreetUI?.active()){event.tooltip.remove();return;}
    closeHelpers(event.tooltip||event.popup);
    window.dispatchEvent(new Event('sp:map-helper-open'));
  });
  map.on('tooltipclose popupclose',event=>{
    const helper=event.tooltip||event.popup;
    // Closed Leaflet overlays normally leave fading nodes behind for 200 ms.
    if(helper instanceof L.Popup||!helper.options.permanent)helper.getElement()?.remove();
  });
  map.on('movestart',()=>closeHelpers(null,true));
  map.on('zoomstart',()=>closeHelpers());
  map.createPane('municipalities').style.zIndex = 410;
  map.createPane('points').style.zIndex = 420;
  map.createPane('concentration').style.zIndex = 425;
  map.createPane('areas').style.zIndex = 430;
  map.createPane('areaNames').style.zIndex = 620;
  map.getPane('areaNames').style.pointerEvents = 'none';
  L.control.zoom({position: 'topright'}).addTo(map);
  L.control.scale({imperial: false, position: 'bottomright'}).addTo(map);
  const streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors', updateWhenIdle: true});
  let tileErrors = 0;
  streets.on('tileerror', () => { if (++tileErrors === 3) message('Não foi possível carregar algumas ruas. Verifique a conexão.'); });
  // Automated data checks do not fetch tiles while navigating test fixtures.
  if (http && !testing) streets.addTo(map);
  if (!http) message('Para ver ruas e nomes, abra o projeto por “Abrir mapa.cmd”.', true);
  map.attributionControl.addAttribution('Dados: SSP-SP · IBGE · GeoSampa');
  const boundaries = L.layerGroup().addTo(map), areas = L.layerGroup().addTo(map), labels = L.layerGroup().addTo(areas);
  const pointsLayer = L.layerGroup().addTo(map), thematic = L.layerGroup(),concentration=L.layerGroup();
  const heatCanvas=L.DomUtil.create('canvas','heat-canvas',map.getPane('concentration')),heatContext=heatCanvas.getContext('2d');heatCanvas.hidden=true;heatCanvas.setAttribute('aria-hidden','true');
  const gridRenderer=L.canvas({pane:'concentration',padding:.5});
  const nativeLayers = L.control.layers({'Ruas · escuro': streets}, {'Ocorrências': pointsLayer, 'Concentração':concentration, 'Limites municipais': boundaries, 'Bairros e distritos': areas, 'Indicadores municipais': thematic}, {position: 'topright'}).addTo(map);
  let gridMapButton;
  const GridButton=L.Control.extend({options:{position:'topright'},onAdd(){const box=L.DomUtil.create('div','leaflet-bar grid-map-button');gridMapButton=L.DomUtil.create('a','',box);gridMapButton.href='#';gridMapButton.textContent='▦';gridMapButton.title='Concentração de ocorrências';gridMapButton.setAttribute('role','button');gridMapButton.setAttribute('aria-label','Concentração de ocorrências');gridMapButton.setAttribute('aria-pressed','false');L.DomEvent.on(gridMapButton,'click',e=>{L.DomEvent.stop(e);toggleConcentration();});L.DomEvent.on(gridMapButton,'keydown',e=>{if(e.key===' '){L.DomEvent.stop(e);toggleConcentration();}});L.DomEvent.disableClickPropagation(box);return box;}});
  new GridButton().addTo(map);
  const municipalityLayers = new Map();
  const layerNames = {streets, boundaries, areas, points: pointsLayer, thematic, concentration};
  const layerState = () => Object.fromEntries(Object.entries(layerNames).map(([name,layer]) => [name,map.hasLayer(layer)]));
  function setLayers(config) {
    // Concentration restores previous overlays when disabled. Apply explicit flags afterwards.
    for (const name of ['streets','boundaries','areas','concentration','points','thematic']) {
      const layer=layerNames[name];
      if (typeof config?.[name] !== 'boolean') continue;
      if (config[name]) layer.addTo(map); else map.removeLayer(layer);
    }
  }
  return {map, streets, boundaries, areas, labels, pointsLayer, thematic, concentration, heatCanvas, heatContext, gridRenderer, nativeLayers, gridMapButton, municipalityLayers, layerState, setLayers, closeHelpers};
};
