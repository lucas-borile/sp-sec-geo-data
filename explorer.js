(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const testing = /(?:explorertest|unifiedtest|incidenttest|analysistest)=1/.test(location.search);
  const A = window.SPAnalysis, D = window.SP_DATA, S = window.SP_SECURITY, B = window.SP_INCIDENTS;
  const fmt = (n, digits = 0) => A.valid(n) ? n.toLocaleString('pt-BR', {maximumFractionDigits: digits}) : '—';
  const normalize = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const node = (tag, text) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; return n; };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const http = /^https?:$/.test(location.protocol);
  const palette = ['#443d49', '#783447', '#ab3653', '#d83c5b', '#f45a71'];
  const months = B.metadata.chunks.map(c => c.month);
  const monthText = m => new Date(m + '-02T12:00:00Z').toLocaleDateString('pt-BR', {month: 'short', year: 'numeric', timeZone: 'UTC'});
  const definitions = new Map(S.indicators.map(d => [d.key, d]));
  const demographic = new Map([['population', 'População estimada'], ['density2022', 'Densidade · 2022'], ['area2022', 'Área · 2022']]);
  const cities = new Map(D.municipalities.map(c => [c.id, c]));
  const cityIndex = new Map(B.cities.map((c, i) => [c.id, i]));
  const neighborhoodIndex = new Map(SP_NEIGHBORHOODS.cities.map(c => [c.id, c]));
  const yearRange = year => { const indexes = months.map((m, i) => m.startsWith(year + '-') ? i : -1).filter(i => i >= 0); return [indexes[0], indexes.at(-1)]; };
  const config = SPDatasetConfig;
  const initial = yearRange(config.defaultPeriodYear);
  const state = SPState.create('map', {city: null, area: null, areaType: null, cityIndex: -1, nature: -1, category:-1, bairro: -1, start: initial[0], end: initial[1], year: config.latestYear, metric: 'score', view: 'level', minimum: 20000, weight: SPIndicatorCatalog.index.defaultLethalWeight}).value;
  let rows = [], byId = new Map(), previous = new Map(), areaCollection = [], areaPolygons = null, areaVersion = 0;
  const uiState = SPState.create('ui', {drawer:null,tab:'ranking'}).value;
  let matches = [], searchPosition = -1;
  let profileUI;
  const spatial=SPSpatialGrid();let lastGrid=null,lastHeat=null,heatInspection=null,restoreGridPoints=false,restoreGridThematic=false;
  let gridPopup=null,gridPopupSignature=null;
  const compared = new Set(), neighborhoodPromises = new Map();
  const comparisonState=SPState.create('comparison',{cities:[]}).value;
  let messageTimer;
  function message(text, persistent = false) {
    clearTimeout(messageTimer); $('message').textContent = text; $('message').hidden = false;
    if (!persistent) messageTimer = setTimeout(() => { $('message').hidden = true; }, 5000);
  }
  function fail(error) {
    console.error(error); message(error.message, true);
    if (testing && !$('test-results')) { const p = node('pre', JSON.stringify({status: 'failed', error: error.message, stack: error.stack})); p.id = 'test-results'; p.hidden = true; document.body.append(p); }
  }
  window.addEventListener('error', e => fail(new Error(e.message)));
  window.addEventListener('unhandledrejection', e => fail(e.reason instanceof Error ? e.reason : new Error(String(e.reason))));

  const {map, streets, boundaries, areas, labels, pointsLayer, thematic, concentration, heatCanvas, heatContext, gridRenderer, nativeLayers, gridMapButton, municipalityLayers, layerState, setLayers, closeHelpers} = SPMapScene({reduced, testing, http, message, toggleConcentration});
  function metricValue(r, key = state.metric) { return key === 'score' || demographic.has(key) ? r[key] : r.rates[key]; }
  function change(r) { return definitions.has(state.metric) ? A.change(previous.get(r.id)?.rates[state.metric], r.rates[state.metric]) : null; }
  function changeText(d) { return !d ? '—' : d.status === 'new' ? 'Base zero' : !A.valid(d.percent) ? 'Sem dados' : `${d.percent > 0 ? '+' : ''}${fmt(d.percent, 1)}%`; }
  function metricName() { return demographic.get(state.metric) || (state.metric === 'score' ? 'Índice geral · exploratório' : definitions.get(state.metric).name + ' / 100 mil'); }
  function color(r) {
    if (!r || r.population < state.minimum) return '#a2a0a5';
    if (state.view === 'trend') { const d = change(r); return d.status === 'new' ? '#9f6caf' : !A.valid(d.percent) ? '#888' : d.percent < -20 ? '#5a617e' : d.percent < -5 ? '#8996af' : d.percent <= 5 ? '#a4a2a5' : d.percent <= 20 ? '#c65b73' : '#ee234d'; }
    const v = metricValue(r); if (!A.valid(v)) return '#888';
    const risk = state.metric === 'score' ? 100 - v : A.percentile(v, rows.filter(r => r.population >= state.minimum).map(r => metricValue(r)));
    return palette[Math.min(4, Math.floor(risk / 20))];
  }
  function boundaryStyle(feature) {
    const id = String(feature.properties.codarea), selected = id === state.city, heat = map.hasLayer(thematic);
    return {color: selected ? '#f07589' : '#716c7a', weight: selected ? 2.3 : .7, opacity: selected ? .9 : .45, fillColor: heat ? color(byId.get(id)) : '#fff', fillOpacity: heat ? .28 : .015};
  }
  function cityTip(id) {
    const r = byId.get(id), box = node('div'), asset = window.SP_FLAGS?.municipalities[id];
    if(asset?.file){const image=node('img');image.className='city-hover-flag';image.src='data/flags/'+asset.file;image.alt='Bandeira de '+r.name;image.width=120;image.height=80;image.onerror=()=>image.remove();box.append(image);}
    box.append(node('strong', r.name));
    [`População ${state.year}: ${fmt(r.population)}`, `Homicídios: ${fmt(r.counts.homicideVictims)} vítimas`, `Índice: ${fmt(r.score, 1)} / 100 · ${r.classification}`].forEach(s => box.append(node('div', s)));
    const counts=lastResult?.cityCategories?.[cityIndex.get(id)];
    if(counts&&activeMonths().every(m=>loaded.has(m))&&lastResult.signature===regionSignature()){
      const total=counts.reduce((a,b)=>a+b,0),days=crime.periodDays(months[state.start],months[state.end]);
      box.append(node('hr'),node('div',`BOs da cidade · ${monthText(months[state.start])} a ${monthText(months[state.end])}`),node('div',`${fmt(total)} localizados · ${fmt(total/days,2)} / dia`));
      crime.order.filter(c=>counts[c]>0).sort((a,b)=>counts[b]-counts[a]).slice(0,3).forEach(c=>box.append(node('div',`${crime.labels[c]}: ${fmt(counts[c])} · ${fmt(counts[c]/total*100,1)}%`)));
    }
    return box;
  }
  const municipalGeometry = L.geoJSON(D.geo, {pane: 'municipalities', bubblingMouseEvents: false, style: boundaryStyle, onEachFeature(feature, layer) {
    const id = String(feature.properties.codarea); municipalityLayers.set(id, layer);
    layer.bindTooltip(()=>cityTip(id), {sticky: true, className: 'city-tip'});
    layer.on('click', e => { if (window.SPStreetUI?.active()) { SPStreetUI.inspect(e.latlng); return; } if (state.city === id) pickAt(e); else selectCity(id).catch(fail); });
  }}).addTo(boundaries);
  function fitBounds(bounds, maxZoom = 13) {
    const mobile = innerWidth <= 680;
    const search=document.querySelector('.search-dock').getBoundingClientRect();
    const occupied=['place-card'].map(id=>$(id)).concat([...document.querySelectorAll('.timeline')]).filter(element=>element&&!element.hidden&&element.getBoundingClientRect().height>0).map(element=>element.getBoundingClientRect().top);
    const bottom=occupied.length?innerHeight-Math.min(...occupied)+14:30;
    map.fitBounds(bounds, {maxZoom, animate: false, paddingTopLeft: mobile ? [18,search.bottom+12] : [375,40], paddingBottomRight: mobile ? [25,Math.min(bottom,innerHeight-search.bottom-120)] : [75,200]});
  }
  fitBounds(municipalGeometry.getBounds(), 8);

  function drawLegend() {
    $('map-legend').hidden = !map.hasLayer(thematic)||map.hasLayer(concentration); const box = $('map-legend'); box.replaceChildren(node('strong', metricName() + ' · ' + (state.view === 'trend' ? `${config.latestYear} / ${config.trendBaseYear}` : state.year)));
    const entries = state.view === 'trend' ? [['#5a617e', 'Queda > 20%'], ['#8996af', 'Queda > 5%'], ['#a4a2a5', '±5%'], ['#c65b73', 'Alta > 5%'], ['#ee234d', 'Alta > 20%'], ['#9f6caf', 'Base zero']] : palette.map((c, i) => [c, state.metric === 'score' ? `Nota ${80 - i * 20}–${100 - i * 20}` : `Percentis ${i * 20}–${(i + 1) * 20}`]);
    entries.forEach(([c, text]) => { const s = node('span', text), swatch = node('i'); swatch.style.background = c; s.prepend(swatch); box.append(s); });
  }
  function recalculate() {
    closeHelpers();
    rows = A.rows(D, S, state.year, state.weight); byId = new Map(rows.map(r => [r.id, r]));
    previous = new Map(A.rows(D, S, state.year - 1, state.weight).map(r => [r.id, r]));
    municipalGeometry.setStyle(boundaryStyle); drawLegend(); renderPlace(); renderRanking(); renderComparison(); renderCorrelation();
    $('weight-label').textContent = `Letal ${Math.round(state.weight * 100)}% · Patrimonial ${Math.round((1 - state.weight) * 100)}%`;
    updateAnalysisReference();
  }

  function gridSizeLabel(size){return size>=1000?'≈ '+fmt(size/1000)+' km':'≈ '+fmt(size)+' m';}
  function heatMode(){return map.hasLayer(concentration)&&$('concentration-view').value==='heat';}
  function metersPerPixel(){const p=map.getSize();return map.distance(map.containerPointToLatLng([p.x/2-50,p.y/2]),map.containerPointToLatLng([p.x/2+50,p.y/2]))/100;}
  function heatOptions(){
    if(!heatMode())return null;
    const mpp=metersPerPixel(),automatic=$('grid-size').value==='auto',radiusMeters=automatic?mpp*40:Number($('grid-size').value),radiusPx=radiusMeters/mpp;
    return {radiusMeters,radiusPx,blocked:radiusPx<8||radiusPx>512,reason:radiusPx<8?'Aproxime o mapa ou aumente o raio.':radiusPx>512?'Afaste o mapa ou reduza o raio.':null};
  }
  function gridOptions(){
    if(!map.hasLayer(concentration)||heatMode())return null;
    const mpp=metersPerPixel();
    const selected=$('grid-size').value,size=selected==='auto'?([250,500,1000,2000,4000,8000,16000].find(s=>s>=mpp*18)||16000):Number(selected),b=map.getBounds();
    return {size,bbox:[b.getWest(),b.getSouth(),b.getEast(),b.getNorth()],blocked:size/mpp<6};
  }
  function toggleConcentration(){map.hasLayer(concentration)?map.removeLayer(concentration):concentration.addTo(map);}
  function clearHeatInspection(){const layer=heatInspection;heatInspection=null;if(layer)map.removeLayer(layer);}
  function updateConcentrationControls(){
    const heat=$('concentration-view').value==='heat';$('grid-size').previousElementSibling.textContent=heat?'Raio':'Célula';
    gridMapButton.textContent=heat?'◉':'▦';gridMapButton.title=heat?'Mapa de calor de ocorrências':'Contagem por áreas';gridMapButton.setAttribute('aria-label',gridMapButton.title);
    $('toggle-concentration').querySelector('span').textContent=heat?'◉':'▦';
    $('grid-key').classList.toggle('heat-key',heat);
    if(heat){const low=node('span','Menor'),ramp=node('i'),high=node('span','Maior intensidade');ramp.className='heat-ramp';$('grid-key').replaceChildren(low,ramp,high);$('grid-key').title='Intensidade suavizada dos BOs próximos; não é uma contagem por pixel nem risco individual.';}
    else $('grid-key').replaceChildren(...spatial.palette.map((c,i)=>{const span=node('span',spatial.labels[i]),dot=node('i');dot.style.background=c;span.prepend(dot);return span;}));
  }
  function updateGridMode(){
    const active=map.hasLayer(concentration);document.body.classList.toggle('concentration-mode',active);$('concentration-controls').hidden=!active;$('toggle-concentration').setAttribute('aria-pressed',String(active));gridMapButton.setAttribute('aria-pressed',String(active));
    if(!active)closeGridPopup();
    document.querySelector('.crime-legend').hidden=active&&!map.hasLayer(pointsLayer);
    updateConcentrationControls();
    if(active){restoreGridPoints=map.hasLayer(pointsLayer);restoreGridThematic=map.hasLayer(thematic);if(restoreGridPoints)map.removeLayer(pointsLayer);if(restoreGridThematic)map.removeLayer(thematic);setDrawer(null);}
    else{concentration.clearLayers();lastGrid=null;lastHeat=null;heatCanvas.hidden=true;clearHeatInspection();if(restoreGridPoints&&!map.hasLayer(pointsLayer))pointsLayer.addTo(map);if(restoreGridThematic&&!map.hasLayer(thematic))thematic.addTo(map);restoreGridPoints=false;restoreGridThematic=false;}
    document.querySelector('.crime-legend').hidden=active&&!map.hasLayer(pointsLayer);
  }
  function closeGridPopup(){if(gridPopup){map.closePopup(gridPopup);gridPopup=null;gridPopupSignature=null;}}
  function cellContent(cell,size,title,note){
    const box=node('div');box.className='cell-content';box.append(node('h3',title||'Célula '+gridSizeLabel(size)),node('strong',fmt(cell.count)+' BOs localizados'));
    box.append(node('p',`${monthText(months[state.start])} — ${monthText(months[state.end])} · ${fmt(cell.count/crime.periodDays(months[state.start],months[state.end]),2)} BOs/dia`));
    crime.order.filter(c=>cell.categories[c]>0).forEach(c=>{const row=node('div'),label=node('span',crime.labels[c]),value=node('strong',`${fmt(cell.categories[c])} · ${fmt(cell.categories[c]/cell.count*100,1)}%`),dot=node('i');dot.style.background=`rgb(${crime.colors[c].join(',')})`;label.prepend(dot);row.append(label,value);box.append(row);});
    box.append(node('small',note||`Somente BOs do recorte e filtros selecionados. Intensidade indica contagem, não risco. ${state.area||state.city?'Células na borda não representam uma área integral do recorte.':''}`));return box;
  }
  function drawConcentration(result){
    if(!map.hasLayer(concentration))return;
    if(gridPopup&&gridPopupSignature!==result.signature)closeGridPopup();
    concentration.clearLayers();lastGrid=null;heatCanvas.hidden=true;
    if(!activeMonths().every(m=>loaded.has(m))){$('grid-status').textContent='Carregando o período…';return;}
    if(heatMode()){
      const heat=result.heat;lastHeat=null;
      if(!heat){$('grid-status').textContent='Atualizando heatmap…';return;}
      if(heat.blocked){$('grid-status').textContent=heat.reason||'Ajuste o raio ou o zoom.';return;}
      const p=projection();heatCanvas.width=heat.width;heatCanvas.height=heat.height;heatCanvas.style.width=p.width+'px';heatCanvas.style.height=p.height+'px';L.DomUtil.setPosition(heatCanvas,map.containerPointToLayerPoint([0,0]));heatContext.putImageData(new ImageData(new Uint8ClampedArray(heat.pixels),heat.width,heat.height),0,0);heatCanvas.hidden=false;
      lastHeat={signature:result.signature,radiusMeters:heat.radiusMeters,radiusPx:heat.radiusPx,contributors:heat.contributors};$('grid-status').textContent=`Raio ${gridSizeLabel(heat.radiusMeters)} · clique para contar no raio`;return;
    }
    lastHeat=null;
    const grid=result.grid;if(!grid){$('grid-status').textContent='Atualizando a grade…';return;}
    lastGrid={...grid,signature:result.signature};
    if(grid.blocked){$('grid-status').textContent='Aproxime o mapa ou escolha uma célula maior.';return;}
    const bins=grid.cells.map(cell=>{const polygon=L.polygon(spatial.polygon(cell.x,cell.y,grid.size),{pane:'concentration',renderer:gridRenderer,bubblingMouseEvents:false,color:'#d6ac74',weight:.5,opacity:.35,fillColor:spatial.palette[spatial.bin(cell.count)],fillOpacity:.45});polygon.gridCell=cell;
      const tip=node('div');tip.append(node('strong',`${fmt(cell.count)} BOs · célula ${gridSizeLabel(grid.size)}`),node('div','Clique para ver a composição.'));polygon.bindTooltip(tip,{sticky:true,className:'city-tip'});
      // The popup belongs to the map, so repainting cells during auto-pan keeps it open.
      polygon.on('click',event=>{if(window.SPStreetUI?.active()){SPStreetUI.inspect(event.latlng);return;}closeGridPopup();gridPopupSignature=result.signature;gridPopup=L.popup({maxWidth:300,autoPanPadding:[25,30]}).setLatLng(event.latlng).setContent(cellContent(cell,grid.size)).openOn(map);});return polygon;});
    bins.forEach(p=>p.addTo(concentration));
    $('grid-status').textContent=`${gridSizeLabel(grid.size)} · ${fmt(grid.cells.length)} células visíveis · ${fmt(grid.total)} BOs nessas células`;
    $('grid-key').setAttribute('title','BOs por célula. Compare mantendo o mesmo tamanho de célula.');
  }

  async function loadAreas(cityId) {
    const entry = neighborhoodIndex.get(cityId);
    if (!entry) return cityId === '3550308' ? SP_DISTRICTS.features.map(f => ({...f, properties: {...f.properties, areaType: 'district'}})) : [];
    if (!neighborhoodPromises.has(cityId)) neighborhoodPromises.set(cityId, new Promise((resolve, reject) => {
      const script = document.createElement('script'); script.src = 'data/neighborhoods/' + entry.file;
      script.onload = () => { script.remove(); const collection = window.SP_NEIGHBORHOOD_CITIES?.[cityId]; if (collection?.features.length !== entry.count) { neighborhoodPromises.delete(cityId); reject(new Error('Malha de bairros incompleta.')); } else resolve(collection.features); };
      script.onerror = () => { script.remove(); neighborhoodPromises.delete(cityId); reject(new Error('Não foi possível carregar os bairros.')); }; document.head.append(script);
    }));
    return neighborhoodPromises.get(cityId);
  }
  function areaCode(f) { return String(f.properties.code); }
  function areaName(f) { return f.properties.name; }
  function areaStyle(f) { const selected = state.area && areaCode(f) === areaCode(state.area); return {pane: 'areas', color: selected ? '#f2a1b1' : '#8c7283', weight: selected ? 2.2 : 1, opacity: selected ? 1 : .65, fillColor: '#e33c60', fillOpacity: selected ? .07 : .008}; }
  function updateLabels() {
    labels.clearLayers(); if (map.getZoom() < 12 || !state.city) return;
    const occupied = [], view = map.getBounds();
    const ordered = [...areaCollection].sort((a, b) => Number(state.area && areaCode(b) === areaCode(state.area)) - Number(state.area && areaCode(a) === areaCode(state.area)));
    for (const f of ordered) {
      const center = L.geoJSON(f).getBounds().getCenter(); if (!view.contains(center)) continue;
      const p = map.latLngToContainerPoint(center), width = areaName(f).length * 6 + 12, rect = [p.x - width / 2, p.y - 9, p.x + width / 2, p.y + 9];
      if (occupied.some(r => r[0] < rect[2] && r[2] > rect[0] && r[1] < rect[3] && r[3] > rect[1])) continue;
      occupied.push(rect); const text = node('span', areaName(f));
      const icon = L.divIcon({html: text, className: 'area-label' + (state.area && areaCode(f) === areaCode(state.area) ? ' selected' : ''), iconSize: [width, 18], iconAnchor: [width / 2, 9]});
      L.marker(center, {icon, pane: 'areaNames', interactive: false, keyboard: false}).addTo(labels);
    }
  }
  async function selectCity(id, fit = true) {
    if (!cities.has(id)) return;
    closeHelpers();
    window.dispatchEvent(new Event('sp:selection-start'));
    const version = ++areaVersion; state.city = id; state.cityIndex = cityIndex.get(id); state.area = null; state.areaType = null; state.bairro = -1;
    ++pickVersion; lastResult = null; boIds = []; $('bo-options').replaceChildren(); areaCollection = []; areas.clearLayers(); areas.addLayer(labels); labels.clearLayers();
    $('bo-neighborhood').disabled = false; $('bo-neighborhood').value = ''; $('bo-neighborhood').placeholder = 'Buscar bairro informado';
    $('place-search').value = ''; closeSearch(); municipalGeometry.setStyle(boundaryStyle); renderPlace(); requestRender();
    if (fit) fitBounds(municipalityLayers.get(id).getBounds(), 13);
    try {
      const features = await loadAreas(id); if (version !== areaVersion) return;
      areaCollection = features;
      areaPolygons = L.geoJSON({type: 'FeatureCollection', features}, {pane: 'areas', bubblingMouseEvents: false, style: areaStyle, onEachFeature(f, layer) {
        layer.bindTooltip(node('span', areaName(f)), {sticky: true});
        layer.on('click', e => { if(window.SPStreetUI?.active()){SPStreetUI.inspect(e.latlng);return;}if (!state.area || areaCode(state.area) !== areaCode(f)) selectArea(areaCode(f), false); pickAt(e); });
      }}).addTo(areas);
      renderPlace(); updateLabels();
    } catch (error) { if (version === areaVersion) { $('area-coverage').textContent = 'Malha indisponível. O filtro de bairro do BO continua disponível.'; message(error.message); } }
  }
  function selectArea(code, fit = true) {
    closeHelpers();
    window.dispatchEvent(new Event('sp:selection-start'));
    state.area = areaCollection.find(f => areaCode(f) === String(code)) || null;
    state.areaType = state.area ? (state.area.properties.areaType || 'neighborhood') : null;
    state.bairro = -1; $('bo-neighborhood').value = ''; ++pickVersion; lastResult = null;
    if (state.area && fit) fitBounds(L.geoJSON(state.area).getBounds(), 16);
    areaPolygons?.setStyle(areaStyle); renderPlace(); updateLabels(); requestRender();
  }
  function backToState() {
    closeHelpers();
    ++areaVersion; ++pickVersion; state.city = null; state.cityIndex = -1; state.area = null; state.areaType = null; state.bairro = -1;
    areaCollection = []; areaPolygons = null; areas.clearLayers(); areas.addLayer(labels); labels.clearLayers();
    $('bo-neighborhood').disabled = true; $('bo-neighborhood').value = ''; $('bo-neighborhood').placeholder = 'Selecione uma cidade';
    municipalGeometry.setStyle(boundaryStyle); renderPlace(); requestRender(); fitBounds(municipalGeometry.getBounds(), 8);
  }
  function renderPlace() {
    $('place-card').hidden = false;
    $('place-card').classList.toggle('state-summary',!state.city);
    $('place-stats').hidden=true;
    document.querySelector('.place-actions').hidden=!state.city;
    $('area-coverage').hidden=!state.city;
    if (!state.city) {
      $('city-back').textContent='São Paulo /';$('area-breadcrumb').textContent='Estado';$('place-name').textContent='Estado de São Paulo';$('place-type').textContent='645 municípios';$('area-select').hidden=true;$('place-more').hidden=true;
      $('place-details').setAttribute('aria-expanded','false');$('place-details').textContent='Detalhes ↓';renderRegionHUD();return;
    }
    const r = byId.get(state.city), local = !!state.area||state.bairro>=0;
    $('city-back').textContent = local ? r.name + ' /' : 'Estado de São Paulo /';
    $('area-breadcrumb').textContent = local ? (state.areaType === 'district' ? 'Distrito' : state.bairro>=0?'Bairro no BO':'Bairro') : 'Município';
    $('place-name').textContent = local ? (state.area?areaName(state.area):B.bairros[state.bairro]) : r.name;
    $('place-type').textContent = local ? `${r.name} · ${state.areaType === 'district' ? 'GeoSampa' : state.bairro>=0?'Texto SSP':'IBGE 2022'}` : r.classification;
    const select = $('area-select'); select.replaceChildren(); const all = node('option', 'Toda a cidade'); all.value = ''; select.append(all);
    $('place-card').classList.toggle('has-areas',areaCollection.length > 0);
    [...areaCollection].sort((a, b) => areaName(a).localeCompare(areaName(b), 'pt-BR')).forEach(f => { const o = node('option', areaName(f)); o.value = areaCode(f); select.append(o); });
    select.value = state.area ? areaCode(state.area) : ''; select.hidden = !areaCollection.length;
    $('area-coverage').textContent = areaCollection.length ? `${areaCollection.length} ${state.city === '3550308' ? 'distritos · não são bairros' : 'bairros · IBGE 2022'}` : neighborhoodIndex.has(state.city) ? 'Carregando bairros…' : 'Sem limites de bairros integrados; use o bairro informado no BO.';
    const stats = $('place-stats'); stats.replaceChildren(); stats.classList.toggle('local-stats',local);
    const compactPopulation = r.population.toLocaleString('pt-BR',{notation:'compact',maximumFractionDigits:1});
    const items = local ? [[fmt(lastResult?.matched), 'BOs localizados · período selecionado']] : [[compactPopulation, `População · ${state.year}`], [fmt(r.counts.homicideVictims), `Homicídios · vítimas ${state.year}`], [fmt(r.score, 1), 'Índice relativo / 100']];
    items.forEach(([value, label]) => { const div = node('div'); div.append(node('strong', value), node('span', label)); stats.append(div); });
    $('compare-add').textContent = compared.has(state.city) ? '− Comparar' : '+ Comparar'; $('compare-add').disabled = !compared.has(state.city) && compared.size >= 4;
    const dl = $('place-metrics'); dl.replaceChildren();
    const metrics = [...(local ? [['População e índice do bairro','Indisponíveis']] : []), [`Indicadores de ${r.name}`, String(state.year)], ['Índice municipal relativo',fmt(r.score,1)+' / 100'], ['População · '+state.year,fmt(r.population)], ['Densidade · 2022', fmt(r.density2022, 1) + ' hab/km²'], ['Área · 2022', fmt(r.area2022, 1) + ' km²'], ...S.indicators.map(d => [d.name, `${fmt(r.counts[d.key])} · ${fmt(r.rates[d.key], 1)} / 100 mil`])];
    metrics.forEach(([label, value]) => { const div = node('div'); div.append(node('dt', label), node('dd', value)); dl.append(div); });
    const key = definitions.has(state.metric) ? state.metric : 'homicideVictims', data = S.municipalities[r.id]?.[state.year]?.indicators[key]?.months || [], bars = $('monthly-bars');
    $('monthly-title').textContent = definitions.get(key).name + ' · ' + state.year;
    $('monthly-note').textContent = `Contagens municipais SSP. ${r.lowPopulation ? 'População pequena: taxas instáveis. ' : ''}Clique no mês para filtrar os pontos.`;
    bars.replaceChildren(); const max = Math.max(1, ...data.filter(A.valid));
    data.forEach((v, i) => { const b = node('button'); b.style.setProperty('--height', `${Math.max(2, (v || 0) / max * 100)}%`); const name = monthText(`${state.year}-${String(i + 1).padStart(2, '0')}`); b.title = name + ': ' + fmt(v); b.setAttribute('aria-label', b.title); b.append(node('span', name.slice(0, 1))); b.onclick = () => { const index = months.indexOf(`${state.year}-${String(i + 1).padStart(2, '0')}`); if (index >= 0) setPeriod(index, index); }; bars.append(b); });
    renderRegionHUD();
  }

  function regionSignature(){return JSON.stringify([state.city,state.area?areaCode(state.area):null,state.bairro,state.category,state.nature,state.start,state.end]);}
  let hudKey='';
  function renderRegionHUD(){
    window.dispatchEvent(new Event('sp:region-change'));
    refreshProfile();
    const complete=activeMonths().every(m=>loaded.has(m)),valid=!!lastResult&&lastResult.signature===regionSignature()&&complete;
    const key=regionSignature()+':'+(lastResult?.request??'none')+':'+complete;
    if(key===hudKey)return;hudKey=key;
    $('region-hud').setAttribute('aria-busy',String(!valid));$('region-load-state').textContent=valid?'':'Atualizando…';
    const filters=state.category>=0||state.nature>=0;
    $('region-period').textContent=`${monthText(months[state.start])} — ${monthText(months[state.end])} · BOs localizados${filters?' · filtros ativos':''}`;
    const total=valid?lastResult.matched:null,days=crime.periodDays(months[state.start],months[state.end]),n=state.end-state.start+1;
    $('region-frequency').replaceChildren(...[[total,'No período'],[valid?total/days:null,'Por dia'],[valid?total/n:null,'Por mês']].map(([v,label],i)=>{const div=node('div');div.append(node('strong',fmt(v,i?2:0)),node('span',label));return div;}));
    const bar=$('region-composition-bar'),list=$('region-composition');bar.replaceChildren();list.replaceChildren();
    bar.setAttribute('aria-label',valid?(total?'Composição dos BOs localizados':'Sem BOs localizados no filtro'):'Composição em atualização');
    for(const c of crime.order){
      const count=valid?lastResult.categoryCounts[c]:null,percent=valid&&total?count/total*100:0,color=`rgb(${crime.colors[c].join(',')})`;
      if(count>0){const segment=node('span');segment.style.background=color;segment.style.width=percent+'%';segment.title=`${crime.labels[c]}: ${fmt(count)} (${fmt(percent,1)}%)`;bar.append(segment);}
      const row=node('button'),label=node('span',crime.shortLabels[c]),dot=node('i'),value=node('strong',valid?`${fmt(count)} · ${fmt(percent,1)}%`:'—');row.type='button';row.dataset.category=c;row.dataset.empty=String(valid&&count===0);row.setAttribute('aria-pressed',String(state.category===c));dot.style.background=color;label.prepend(dot);row.title='Filtrar '+crime.labels[c].toLowerCase();row.onclick=()=>{$('category-select').value=state.category===c?'-1':String(c);$('category-select').dispatchEvent(new Event('change'));};row.append(label,value);list.append(row);
    }
    const monthly=$('region-monthly');monthly.replaceChildren();
    if(valid){const max=Math.max(1,...lastResult.monthly.map(m=>m.count));lastResult.monthly.forEach(m=>{const button=node('button');button.type='button';button.style.height=(m.count?Math.max(3,m.count/max*100):2)+'%';button.title=`${monthText(m.month)}: ${fmt(m.count)} BOs`;button.setAttribute('aria-label',button.title);button.classList.toggle('empty',m.count===0);crime.order.forEach(c=>{if(m.categories[c]){const part=node('span');part.style.height=m.categories[c]/m.count*100+'%';part.style.background=`rgb(${crime.colors[c].join(',')})`;button.append(part);}});button.onmouseenter=()=>{$('region-monthly-note').textContent=button.title;};button.onfocus=button.onmouseenter;button.onclick=()=>{const index=months.indexOf(m.month);setPeriod(index,index);};monthly.append(button);});}
    $('region-monthly-note').textContent=valid?`${n} meses · médias por dias corridos e meses da janela. Clique em um mês para selecionar.`:'Aguardando os meses do período.';
  }

  function regionName(){return state.area?areaName(state.area):state.bairro>=0?B.bairros[state.bairro]:state.city?cities.get(state.city).name:'Estado de São Paulo';}
  function updateAnalysisReference(){ $('analysis-reference').textContent=['profile','study'].includes(uiState.tab)?regionName()+' · período do mapa':metricName()+' · '+state.year; }
  function currentStudyScope(){const f=pointFilter();return {key:JSON.stringify([state.city,state.area?areaCode(state.area):null,state.bairro]),name:regionName(),unit:state.areaType==='district'?'Distrito':state.area?'Bairro IBGE':state.bairro>=0?'Bairro no BO':state.city?'Município':'Estado',cityId:state.city,areaCode:state.area?areaCode(state.area):null,geo:{city:f.city,bairro:f.bairro,district:f.district,neighborhood:f.neighborhood}};}
  function studyReferenceScope(){if(!state.city)return null;const local=state.area||state.bairro>=0,id=local?state.city:null;return {key:JSON.stringify([id,null,-1]),name:local?cities.get(state.city).name:'Estado de São Paulo',unit:local?'Município':'Estado',cityId:id,areaCode:null,geo:{city:local?state.cityIndex:-1,bairro:-1,district:-1,neighborhood:null}};}
  async function resolveStudyScope(spec) {
    const id=spec.city||null;
    if(id&&!cities.has(id))throw new Error('Município salvo indisponível.');
    const features=spec.area&&id?await loadAreas(id):[];
    const feature=spec.area?features.find(item=>areaCode(item)===String(spec.area)):null;
    if(spec.area&&!feature)throw new Error('Limite territorial salvo indisponível.');
    const bairro=!feature&&id&&Number.isInteger(spec.bairro)&&spec.bairro>=0&&spec.bairro<B.bairros.length?spec.bairro:-1;
    const district=feature?.properties.areaType==='district';
    const code=feature?areaCode(feature):null;
    return {key:JSON.stringify([id,code,bairro]),name:feature?areaName(feature):bairro>=0?B.bairros[bairro]:id?cities.get(id).name:'Estado de São Paulo',unit:feature?(district?'Distrito':'Bairro IBGE'):bairro>=0?'Bairro no BO':id?'Município':'Estado',cityId:id,areaCode:code,geo:{city:id?cityIndex.get(id):-1,bairro,district:district?B.districts.findIndex(item=>String(item.code)===code)+1:-1,neighborhood:feature&&!district?feature:null}};
  }
  async function applyStudyScope(scope){if(scope.cityId)await selectCity(scope.cityId);else backToState();if(state.city!==scope.cityId)return false;if(scope.areaCode)selectArea(scope.areaCode);else if(scope.geo.bairro>=0){state.bairro=scope.geo.bairro;$('bo-neighborhood').value=B.bairros[state.bairro];renderPlace();filterBadge();requestRender();}return true;}
  function askStudy(payload) { return workerClient.request('study', payload); }
  function refreshProfile(force = false) { profileUI?.refresh(force); }

  // Point files are cached by month and loaded only for the requested period.
  const workerUrl = URL.createObjectURL(new Blob([`self.SPSpatialGrid=${SPSpatialGrid.toString()};self.SPHeatmap=${SPHeatmap.toString()};self.SPSpatialStudy=${SPSpatialStudy.toString()};(${SPPointWorker.toString()})();`], {type: 'text/javascript'}));
  const crime = window.SPCrimeCategories;
  const categorySets = B.natureSets.map(set => crime.setCategory(set,B.natures));
  const worker = new Worker(workerUrl); URL.revokeObjectURL(workerUrl);
  const workerClient = SPWorkerClient(worker);
  const incidentLoader = SPIncidentLoader({catalog:B.metadata.chunks, client:workerClient, changed:()=>{status();requestRender();}});
  const {loaded, failures, loadMonth} = incidentLoader;
  const canvas = L.DomUtil.create('canvas', 'point-canvas', map.getPane('points')), context = canvas.getContext('2d'); canvas.setAttribute('aria-hidden', 'true');
  let lastResult = null, renderVersion = 0, pickVersion = 0, renderBusy = false, dirty = false, moving = false, renderTimer, periodPromise = Promise.resolve();
  const natureGroups = new Map();
  B.natures.forEach((name, index) => { const key = normalize(name).replace(/[^a-z0-9]/g, ''); if (!natureGroups.has(key)) natureGroups.set(key, {name, index, indices: []}); natureGroups.get(key).indices.push(index); });
  const natureList = [...natureGroups.values()];
  natureList.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const natureCanonical=Array(B.natures.length),profileLabels=Array(B.natures.length).fill(null);
  natureList.forEach(g=>{profileLabels[g.index]=g.name;g.indices.forEach(index=>natureCanonical[index]=g.index);});
  profileUI = SPProfilePanel({$, node, fmt, state, uiState, cities, months, regionSignature, pointFilter, regionName, monthText, updateAnalysisReference, incidentLoader, loadMonth, workerClient, crime, profileLabels});
  worker.postMessage({type:'init',natureSets:B.natureSets,categories:categorySets,colors:crime.colors,priorities:crime.priorities,cityCount:B.cities.length,natureGroups:B.natureSets.map(set=>[...new Set(set.map(index=>natureCanonical[index]))]),natureCount:B.natures.length});
  function renderNatureChoices(){const select=$('nature-select');select.replaceChildren();const all=node('option','Todos os tipos');all.value='-1';select.append(all);natureList.filter(g=>state.category<0||crime.category(g.name)===state.category).forEach(g=>{const o=node('option',g.name);o.value=g.index;select.append(o);});select.value=String(state.nature);}
  renderNatureChoices();
  crime.order.forEach(c=>{const option=node('option',crime.labels[c]);option.value=c;$('category-select').append(option);});
  document.querySelector('.crime-legend').replaceChildren(...crime.order.map(c=>{const span=node('span',crime.shortLabels[c]),dot=node('i');dot.style.background=`rgb(${crime.colors[c].join(',')})`;span.prepend(dot);span.title=crime.labels[c];return span;}));
  function activeMonths() { return months.slice(state.start, state.end + 1); }
  function pointFilter() { return {city: state.cityIndex, nature: state.nature,category:state.category, natures: state.nature < 0 ? null : natureList.find(g => g.index === state.nature).indices, bairro: state.bairro, district: state.areaType === 'district' ? B.districts.findIndex(d => String(d.code) === areaCode(state.area)) + 1 : -1, neighborhood: state.areaType === 'neighborhood' ? state.area : null, months: activeMonths()}; }
  function projection() { const size = map.getSize(), bounds = map.getPixelBounds(); return {width: size.x, height: size.y, left: bounds.min.x, top: bounds.min.y, scale: 256 * 2 ** map.getZoom(), zoom: map.getZoom(), ratio: Math.min(devicePixelRatio || 1, 2)}; }
  function status() {
    const active = activeMonths(), count = active.filter(m => loaded.has(m)).length;
    $('loading-state').textContent = failures.size && active.some(m => failures.has(m)) ? 'É necessário recarregar os dados' : count !== active.length ? `Carregando ${count}/${active.length} meses` : '';
    const complete = count === active.length;
    $('point-count').textContent = lastResult ? `${fmt(lastResult.matched)} registros com localização${complete ? '' : ' · parcial'}` : 'Carregando ocorrências…';
  }
  function performRender() {
    if (renderBusy || moving || !dirty) return;
    dirty = false; renderBusy = true;
    worker.postMessage({type: 'render', request: renderVersion,signature:regionSignature(), filter: pointFilter(), projection: projection(),grid:gridOptions(),heat:heatOptions(),drawPoints:map.hasLayer(pointsLayer)});
  }
  function requestRender() { ++renderVersion; dirty = true; clearTimeout(renderTimer); renderTimer = setTimeout(performRender, 70);renderRegionHUD();if(map.hasLayer(concentration)){if(heatMode()){const config=heatOptions();if(lastHeat&&lastHeat.signature!==regionSignature()){heatCanvas.hidden=true;lastHeat=null;clearHeatInspection();}$('grid-status').textContent=config.blocked?config.reason:'Atualizando heatmap…';}else{const config=gridOptions();if(lastGrid&&(lastGrid.signature!==regionSignature()||lastGrid.size!==config.size)){concentration.clearLayers();lastGrid=null;}$('grid-status').textContent=config.blocked?'Aproxime o mapa ou escolha uma célula maior.':'Atualizando células · '+gridSizeLabel(config.size);}}}
  worker.onmessage = event => {
    const m = event.data;
    if(workerClient.receive(m))return;
    if(m.type==='error'){renderBusy=false;dirty=false;fail(new Error(m.error));return;}
    if(m.type==='heat-pick'){if(m.request===pickVersion&&m.signature===regionSignature()&&heatMode()&&!m.missing.length){clearHeatInspection();const circle=L.circle([m.lat,m.lon],{radius:m.radius,pane:'areas',interactive:false,color:'#ffcf8e',weight:1.5,fillOpacity:.03});heatInspection=circle;circle.bindPopup(cellContent(m,m.radius,'Raio '+gridSizeLabel(m.radius),'Contagem exata de BOs no círculo, dentro da região e filtros selecionados. A mancha é uma suavização visual; não indica onde cada BO aconteceu.'),{maxWidth:300});circle.addTo(map).openPopup();}return;}
    if (m.type === 'pick') { if (m.request === pickVersion && m.point) showPoint(m.point, m.nearby); return; }
    if (m.type !== 'render') return;
    renderBusy = false;
    if (m.request === renderVersion && !moving) {
      const p = projection(); if(m.pixels){canvas.width = m.width; canvas.height = m.height; canvas.style.width = p.width + 'px'; canvas.style.height = p.height + 'px';
      L.DomUtil.setPosition(canvas, map.containerPointToLayerPoint([0, 0])); context.putImageData(new ImageData(new Uint8ClampedArray(m.pixels), m.width, m.height), 0, 0);}
      canvas.hidden = !map.hasLayer(pointsLayer); lastResult = m; status(); updateBoOptions(m.bairros);renderRegionHUD();drawConcentration(m);
    }
    if (dirty) performRender();
  };
  worker.onerror = e => {const error=new Error(e.message || 'Falha na camada de ocorrências.');workerClient.fail(error);renderBusy=false;dirty=false;fail(error);};
  async function ensurePeriod() { await incidentLoader.loadMonths(activeMonths()); requestRender(); }
  function setPeriod(start, end) {
    state.start = start; state.end = end; ++pickVersion; closeHelpers(); lastResult = null;
    incidentLoader.setActive(activeMonths());
    $('period-start').value = start; $('period-end').value = end;
    $('period-start-label').textContent = monthText(months[start]); $('period-end-label').textContent = monthText(months[end]);
    $('period-start').setAttribute('aria-valuetext', monthText(months[start])); $('period-end').setAttribute('aria-valuetext', monthText(months[end]));
    document.querySelector('.dual-range').style.setProperty('--start', `${start / (months.length - 1) * 100}%`); document.querySelector('.dual-range').style.setProperty('--end', `${end / (months.length - 1) * 100}%`);
    document.querySelectorAll('[data-period]').forEach(b => { const range = b.dataset.period === 'all' ? [0, months.length - 1] : yearRange(b.dataset.period); b.classList.toggle('selected', range[0] === start && range[1] === end); });
    status(); requestRender(); periodPromise = ensurePeriod(); periodPromise.catch(fail);
  }
  function pickAt(event) {
    if(window.SPStreetUI?.active()){SPStreetUI.inspect(event.latlng||map.containerPointToLatLng(event.containerPoint));return;}
    if(heatMode()){const options=heatOptions();if(options.blocked||!activeMonths().every(m=>loaded.has(m)))return;const point=event.latlng||(event.containerPoint&&map.containerPointToLatLng(event.containerPoint));if(!point)return;worker.postMessage({type:'heat-pick',request:++pickVersion,signature:regionSignature(),filter:pointFilter(),lat:point.lat,lon:point.lng,radius:options.radiusMeters});return;}
    if (!map.hasLayer(pointsLayer)) return; const p = event.containerPoint || (event.latlng && map.latLngToContainerPoint(event.latlng)); if (!p) return;
    worker.postMessage({type: 'pick', request: ++pickVersion, x: p.x, y: p.y, filter: pointFilter(), projection: projection()});
  }
  function showPoint(point, nearby) {
    const box = node('div'); box.append(node('h3', B.cities[point.city].name));
    const badge = node('span',crime.labels[point.category||0]); badge.className='crime-badge category-'+(point.category||0);box.append(badge);
    const names = [...new Set(B.natureSets[point.natureSet].map(i => B.natures[i]))];
    const date = new Date(Date.UTC(2022, 0, 1 + point.day)).toLocaleDateString('pt-BR', {timeZone: 'UTC'});
    [`Data do fato: ${date}`, names.join(' · '), `Bairro informado: ${B.bairros[point.bairro] || 'Não informado'}`].forEach(text => box.append(node('p', text)));
    if (point.district > 0) box.append(node('p', 'Distrito: ' + B.districts[point.district - 1].name));
    box.append(node('small', nearby > 1 ? `${fmt(nearby)} BOs próximos; exibindo o mais próximo.` : 'Coordenada publicada pela SSP-SP.'));
    L.popup({maxWidth: 285, autoPanPadding: [30, 40]}).setLatLng([point.lat, point.lon]).setContent(box).openOn(map);
  }
  let boIds = [];
  function updateBoOptions(ids) {
    if (!state.city) return;
    if (boIds.length === ids.length && ids.every((id, i) => id === boIds[i])) return;
    boIds = ids; $('bo-options').replaceChildren(); ids.filter(id => id > 0).sort((a, b) => B.bairros[a].localeCompare(B.bairros[b], 'pt-BR')).forEach(id => { const o = node('option'); o.value = B.bairros[id]; $('bo-options').append(o); });
  }
  map.on('movestart', () => { moving = true; ++renderVersion; dirty = true; canvas.hidden = true;heatCanvas.hidden=true; });
  map.on('zoomstart',()=>{++pickVersion;clearHeatInspection();closeGridPopup();});
  map.on('popupclose',event=>{if(event.popup===gridPopup){gridPopup=null;gridPopupSignature=null;}if(heatInspection&&event.popup===heatInspection.getPopup())clearHeatInspection();});
  map.on('moveend resize', () => { moving = false; requestRender(); updateLabels(); });
  map.on('click', pickAt);
  map.on('overlayadd overlayremove', event => {if(event.layer===concentration)updateGridMode();document.querySelector('.crime-legend').hidden=map.hasLayer(concentration)&&!map.hasLayer(pointsLayer);canvas.hidden = !map.hasLayer(pointsLayer); municipalGeometry.setStyle(boundaryStyle); drawLegend(); requestRender(); });
  $('toggle-concentration').onclick=toggleConcentration;
  $('grid-size').onchange=()=>{++pickVersion;closeHelpers();clearHeatInspection();concentration.clearLayers();lastGrid=null;lastHeat=null;heatCanvas.hidden=true;requestRender();};
  $('concentration-view').onchange=()=>{++pickVersion;closeHelpers();clearHeatInspection();concentration.clearLayers();lastGrid=null;lastHeat=null;heatCanvas.hidden=true;updateConcentrationControls();requestRender();};

  // Search covers all municipalities and the loaded local boundary names.
  function closeSearch() { $('search-results').hidden = true; $('place-search').setAttribute('aria-expanded', 'false'); $('place-search').removeAttribute('aria-activedescendant'); searchPosition = -1; }
  function search() {
    const q = normalize($('place-search').value), results = $('search-results'); results.replaceChildren(); searchPosition = -1;
    if (!q) { closeSearch(); return; }
    matches = [...areaCollection.filter(f => normalize(areaName(f)).includes(q)).map(f => ({id: areaCode(f), name: areaName(f), type: state.city === '3550308' ? 'Distrito' : 'Bairro', local: true})), ...D.municipalities.filter(c => normalize(c.name).includes(q)).sort((a, b) => Number(normalize(b.name).startsWith(q)) - Number(normalize(a.name).startsWith(q)) || a.name.localeCompare(b.name, 'pt-BR')).map(c => ({...c, type: 'Município'}))].slice(0, 9);
    if (!matches.length) { const li = node('li', 'Nenhum local encontrado'); li.style.padding = '10px'; results.append(li); }
    matches.forEach((match, i) => { const li = node('li'), b = node('button', match.name); b.type = 'button'; b.id = 'search-option-' + i; b.setAttribute('role', 'option'); b.append(node('small', match.type)); b.onclick = () => chooseSearch(i); li.append(b); results.append(li); });
    results.hidden = false; $('place-search').setAttribute('aria-expanded', 'true');
  }
  function chooseSearch(i) { const match = matches[i]; if (!match) return; closeSearch(); $('place-search').value = ''; if (match.local) selectArea(match.id); else selectCity(match.id).catch(fail); }
  $('place-search').oninput = search;
  $('place-search').onkeydown = e => {
    if (e.key === 'Escape') { closeSearch(); return; }
    if (e.key === 'Enter') { e.preventDefault(); chooseSearch(searchPosition < 0 ? 0 : searchPosition); return; }
    if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !matches.length || $('search-results').hidden) return;
    e.preventDefault(); searchPosition = (searchPosition + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
    document.querySelectorAll('#search-results button').forEach((b, i) => { b.classList.toggle('active', i === searchPosition); b.setAttribute('aria-selected', String(i === searchPosition)); }); $('place-search').setAttribute('aria-activedescendant', 'search-option-' + searchPosition);
  };
  $('search-form').onsubmit = e => { e.preventDefault(); chooseSearch(searchPosition < 0 ? 0 : searchPosition); };
  $('search-clear').onclick = () => { $('place-search').value = ''; closeSearch(); $('place-search').focus(); };
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.search-dock')) closeSearch(); });

  // Secondary analysis remains in a single, dismissible drawer.
  function setDrawer(id) {
    uiState.drawer = id;
    ['filter-panel', 'analysis-panel'].forEach(panel => { $(panel).hidden = panel !== id; });
    $('open-filters').setAttribute('aria-expanded', String(id === 'filter-panel')); $('open-analysis').setAttribute('aria-expanded', String(id === 'analysis-panel'));
    if (id) $(id).querySelector('.close').focus();
    if(id==='analysis-panel')refreshProfile(profileUI.failed());
    window.dispatchEvent(new Event('sp:drawer-change'));
  }
  $('open-filters').onclick = () => setDrawer(uiState.drawer === 'filter-panel' ? null : 'filter-panel');
  $('open-analysis').onclick = () => setDrawer(uiState.drawer === 'analysis-panel' ? null : 'analysis-panel');
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { const id = b.dataset.close; setDrawer(null); $(id === 'filter-panel' ? 'open-filters' : 'open-analysis').focus(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const old = uiState.drawer; setDrawer(null); closeSearch(); if (old) $(old === 'filter-panel' ? 'open-filters' : 'open-analysis').focus(); } });
  function setTab(tab) { uiState.tab=tab;document.querySelectorAll('[data-tab]').forEach(b => { const selected = b.dataset.tab === tab; b.setAttribute('aria-selected', String(selected)); b.tabIndex = selected ? 0 : -1; $(b.dataset.tab + '-view').hidden = !selected; });updateAnalysisReference();refreshProfile(profileUI.failed());window.dispatchEvent(new Event('sp:tab-change')); }
  $('open-region-profile').onclick=()=>{setDrawer('analysis-panel');setTab('profile');};
  document.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => setTab(b.dataset.tab); b.onkeydown = e => { if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return; e.preventDefault(); const buttons = [...b.closest('[role=tablist]').querySelectorAll('[data-tab]')].filter(button=>button.getClientRects().length), next = buttons[(buttons.indexOf(b) + (e.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length]; setTab(next.dataset.tab); next.focus(); }; });
  const exportCsv = SPCsv.download;
  function renderRanking() { window.SPRankingUI?.refresh(); }
  function comparisonData() { const selected = [...compared].map(id => byId.get(id)); const fields = [['Índice relativo / 100', r => r.score,'summary'], ['População · ' + state.year, r => r.population,'summary'], ['Densidade · 2022 · hab/km²', r => r.density2022,'detail'], ['Área · 2022 · km²', r => r.area2022,'detail']]; S.indicators.forEach(d => fields.push([d.name.toLowerCase().includes(d.unit.toLowerCase())?d.name:d.name+' · '+d.unit, r => r.counts[d.key],'count'], [d.name+' / 100 mil', r => r.rates[d.key],'rate'])); return {selected, fields}; }
  function renderComparison() {
    const selectedIds=[...compared];if(JSON.stringify(comparisonState.cities)!==JSON.stringify(selectedIds))comparisonState.cities=selectedIds;
    const {selected, fields} = comparisonData(), content = $('comparison-content'); content.replaceChildren(); $('comparison-count').textContent = selected.length; $('comparison-export').disabled = !selected.length;
    if (!selected.length) { content.append(node('p', 'Selecione uma cidade no mapa e clique em “Comparar”.')); return; }
    const table = node('table'), head = node('tr'); head.append(node('th', 'Indicador'));
    selected.forEach(r => { const th = node('th', r.name), b = node('button', '×'); b.setAttribute('aria-label', 'Remover ' + r.name); b.onclick = () => { compared.delete(r.id); renderComparison(); renderPlace(); }; th.append(b); head.append(th); }); table.append(head);
    fields.forEach(([label, get, kind]) => { const tr = node('tr');tr.dataset.comparisonKind=kind;const heading=node('th',label);heading.scope='row';tr.append(heading); selected.forEach(r => tr.append(node('td', fmt(get(r), 1)))); table.append(tr); }); content.append(table);
  }
  function setCompared(ids) {
    compared.clear();
    for(const id of [...new Set(Array.isArray(ids)?ids:[])].slice(0,4))if(cities.has(id))compared.add(id);
    renderComparison();renderPlace();
  }
  function renderCorrelation() {
    const x = $('correlation-x').value, y = $('correlation-y').value, method = $('correlation-method').value;
    const data = rows.filter(r => r.population >= state.minimum && A.valid(metricValue(r, x)) && A.valid(metricValue(r, y))), pairs = data.map(r => [metricValue(r, x), metricValue(r, y)]);
    $('correlation-value').textContent = `${method === 'pearson' ? 'r' : 'ρ'} = ${fmt(A[method](pairs), 2)} · ${pairs.length} municípios`;
    const svg = $('correlation-chart'); svg.replaceChildren(); const maxX = Math.max(1, ...pairs.map(p => p[0])), maxY = Math.max(1, ...pairs.map(p => p[1]));
    const draw = (tag, attrs, text) => { const n = document.createElementNS(svg.namespaceURI, tag); Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); if (text !== undefined) n.textContent = text; svg.append(n); return n; };
    for (let i = 0; i < 5; i++) { draw('line', {x1: 52, y1: 235 - i * 50, x2: 480, y2: 235 - i * 50, stroke: '#3b3d45'}); draw('text', {x: 45, y: 239 - i * 50, 'text-anchor': 'end'}, fmt(maxY * i / 4, 1)); draw('text', {x: 52 + i * 107, y: 256, 'text-anchor': 'middle'}, fmt(maxX * i / 4, 1)); }
    data.forEach(r => { const c = draw('circle', {cx: 52 + metricValue(r, x) / maxX * 428, cy: 235 - metricValue(r, y) / maxY * 200, r: 3.5, tabindex: 0, role: 'button', 'aria-label': r.name}); const title = document.createElementNS(svg.namespaceURI, 'title'); title.textContent = `${r.name}: ${fmt(metricValue(r, x), 2)} / ${fmt(metricValue(r, y), 2)}`; c.append(title); c.onclick = () => { selectCity(r.id).catch(fail); setDrawer(null); }; c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); c.onclick(); } }; });
  }

  $('area-select').onchange = () => selectArea($('area-select').value);
  $('city-back').onclick = () => state.area||state.bairro>=0 ? selectArea('') : backToState();
  $('state-view').onclick = backToState; $('close-place').onclick = () => { $('place-card').hidden=true; };
  $('place-details').onclick = () => { $('place-more').hidden = !$('place-more').hidden; $('place-details').setAttribute('aria-expanded', String(!$('place-more').hidden)); $('place-details').textContent = $('place-more').hidden ? 'Detalhes ↓' : 'Detalhes ↑'; };
  $('compare-add').onclick = () => { if (compared.has(state.city)) compared.delete(state.city); else if (compared.size < 4) compared.add(state.city); renderPlace(); renderComparison(); setDrawer('analysis-panel'); setTab('comparison'); };
  $('nature-select').onchange = () => { state.nature = Number($('nature-select').value); ++pickVersion; closeHelpers(); filterBadge(); requestRender(); };
  $('category-select').onchange=()=>{state.category=Number($('category-select').value);state.nature=-1;renderNatureChoices();++pickVersion;closeHelpers();filterBadge();requestRender();};
  $('bo-neighborhood').onchange = () => { const q = normalize($('bo-neighborhood').value), id = boIds.find(id => id > 0 && normalize(B.bairros[id]) === q); if (q && id === undefined) { message('Escolha um bairro da lista de BOs carregados.'); return; } closeHelpers(); state.bairro = q ? id : -1; state.area = null; state.areaType = null; ++pickVersion; areaPolygons?.setStyle(areaStyle); updateLabels(); renderPlace(); filterBadge(); requestRender(); };
  function filterBadge() { const count = Number(state.nature >= 0) + Number(state.bairro >= 0)+Number(state.category>=0); $('filter-count').hidden = !count; $('filter-count').textContent = count; }
  S.indicators.forEach(d => { const o = node('option', d.name + ' / 100 mil'); o.value = d.key; $('metric-select').append(o); });
  ['metric-select', 'year-select', 'view-select', 'minimum-population', 'lethal-weight'].forEach(id => $(id).oninput = () => {
    state.metric = $('metric-select').value; state.year = Number($('year-select').value); state.view = $('view-select').value; state.minimum = Number($('minimum-population').value); state.weight = Number($('lethal-weight').value) / 100;
    if (state.view === 'trend') { if (!definitions.has(state.metric)) state.metric = 'homicideVictims'; state.year = config.latestYear; }
    $('metric-select').value = state.metric; $('year-select').value = String(state.year); $('year-select').disabled = state.view === 'trend'; if (id === 'metric-select' || id === 'view-select') thematic.addTo(map); recalculate();
  });
  $('reset-filters').onclick = () => { state.nature = -1; state.category=-1;$('category-select').value='-1';renderNatureChoices();state.bairro = -1; $('bo-neighborhood').value = ''; selectArea(''); state.metric = 'score'; state.year = config.latestYear; state.view = 'level'; state.minimum = 20000; state.weight = SPIndicatorCatalog.index.defaultLethalWeight; $('metric-select').value = 'score'; $('year-select').value = String(config.latestYear); $('year-select').disabled = false; $('view-select').value = 'level'; $('minimum-population').value = '20000'; $('lethal-weight').value = String(state.weight*100); map.removeLayer(thematic); filterBadge(); recalculate(); setPeriod(...initial); };
  ['period-start', 'period-end'].forEach(id => { $(id).max = months.length - 1; $(id).oninput = () => { let start = Number($('period-start').value), end = Number($('period-end').value); if (start > end) { if (id === 'period-start') end = start; else start = end; } setPeriod(start, end); }; $(id).onpointerdown = () => { $(id).style.zIndex = 2; $(id === 'period-start' ? 'period-end' : 'period-start').style.zIndex = 1; }; });
  [...new Set(months.map(m => m.slice(0, 4))), 'all'].forEach(year => { const b = node('button', year === 'all' ? 'Todos' : year + (year === config.latestIncidentYear && config.latestPartial ? '*' : '')); b.dataset.period = year; b.onclick = () => setPeriod(...(year === 'all' ? [0, months.length - 1] : yearRange(year))); $('period-presets').append(b); });
  $('timeline-toggle').onclick = () => { const open = !$('timeline-controls').hidden; $('timeline-controls').hidden = open; $('timeline-toggle').setAttribute('aria-expanded', String(!open)); $('timeline-toggle').setAttribute('aria-label', open ? 'Expandir período' : 'Recolher período'); $('timeline-toggle').textContent = open ? '⌃' : '⌄'; document.querySelector('.timeline').classList.toggle('is-collapsed', open); document.body.classList.toggle('timeline-collapsed', open); status(); };
  ['correlation-x', 'correlation-y', 'correlation-method'].forEach(id => $(id).onchange = renderCorrelation);
  $('comparison-export').onclick = () => { const {selected, fields} = comparisonData(); exportCsv(`sp-comparacao-${state.year}.csv`, [['Indicador', ...selected.map(r => r.name)], ...fields.map(([label, get]) => [label, ...selected.map(get)]), ['Ano SSP / população estimada', ...selected.map(() => state.year)], ['Peso letal', ...selected.map(() => state.weight)], ['Peso patrimonial', ...selected.map(() => 1 - state.weight)], ['Fonte', ...selected.map(() => 'SSP-SP; IBGE; densidade e área Censo 2022')]]); };
  if(innerWidth <= 680) { $('timeline-toggle').click(); fitBounds(municipalGeometry.getBounds(),8); }
  recalculate(); setPeriod(...initial);
  const health=SPDataHealth.source(B.metadata),healthNote=node('p');
  healthNote.textContent=`Qualidade da importação total (${config.incidentYears[0]}–${config.latestIncidentYear}): ${fmt(health.rawRows)} linhas; ${fmt(health.missingLocationRows)} (${fmt(health.missingLocationShare*100,1)}%) excluídas por coordenada ausente, inválida ou zero; ${fmt(health.outsideBoundsRows)} fora da caixa geográfica. ${fmt(health.conflictingBOs)} BOs excluídos por conflito. Esses números cobrem todos os arquivos, não o recorte selecionado; linhas e BOs únicos são unidades distintas. Cobertura por cidade e natureza ainda não calculada.`;
  document.querySelector('.source-notes').append(healthNote);

  const waitFor = (condition, label = 'atualização') => new Promise((resolve, reject) => { let n = 0; const poll = () => { if (condition()) resolve(); else if (++n > 1200) reject(new Error('Tempo excedido: ' + label)); else setTimeout(poll, 25); }; poll(); });
  const settle = async () => { await periodPromise; await waitFor(() => lastResult?.request === renderVersion && !moving, 'pontos'); };
  window.SPExplorer = {map,layerState,setLayers,closeHelpers,testing,notify:message, state: () => ({...state}),ui:()=>({...uiState}), selectCity, selectArea, backToState, setPeriod, settle, result: () => lastResult,profile:()=>profileUI.data(),profileReady:()=>profileUI.ready(),grid:()=>lastGrid,heat:()=>lastHeat,concentration, loaded, municipalityLayers, areas: () => areaPolygons, streets, nativeLayers, pointsLayer, thematic, setDrawer, setTab, compared,fitBounds,cellContent,rankingVisible:()=>uiState.drawer==='analysis-panel'&&uiState.tab==='ranking',askRanking:payload=>workerClient.request('ranking',payload),askProfile:payload=>workerClient.request('profile',payload),studyVisible:()=>uiState.drawer==='analysis-panel'&&uiState.tab==='study',currentStudyScope,studyReferenceScope,resolveStudyScope,setCompared,applyStudyScope,askStudy,studyFilter:pointFilter,regionSignature,loadMonth,retainMonths:incidentLoader.retain,cacheStats:incidentLoader.stats,availableMonths:months, enableStreets: () => { if (http) streets.addTo(map); }};

  if (testing) {
    const script = node('script');
    script.src = 'tests/explorer-browser.js';
    script.onerror = () => fail(new Error('Suíte de testes indisponível.'));
    script.onload = () => {
      const app = {$, map, state, crime, A, B, months, yearRange, spatial, node, normalize, fmt, loaded, labels, canvas, heatCanvas, pointsLayer, concentration, thematic, municipalGeometry, cityIndex, compared, natureList, areaCode, areaName, chooseSearch, selectCity, selectArea, backToState, setPeriod, setDrawer, setTab, refreshProfile, regionSignature, pointFilter, pickAt, waitFor, settle};
      Object.defineProperties(app, {lastResult: {get: () => lastResult},lastGrid: {get: () => lastGrid},lastHeat: {get: () => lastHeat},heatInspection: {get: () => heatInspection},profileData: {get: () => profileUI.data()},profilePromise: {get: () => profileUI.ready()},areaCollection: {get: () => areaCollection},areaPolygons: {get: () => areaPolygons},matches: {get: () => matches}});
      window.SPBrowserTests(app).catch(fail);
    };
    document.head.append(script);
  }
})();
