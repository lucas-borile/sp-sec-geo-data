/* Versioned, shareable queries contain IDs and filters, never geometries or BOs. */
(() => {
  'use strict';
  const E = window.SPExplorer;
  const $ = id => document.getElementById(id);
  let restoring = false;
  let timer;

  function snapshot() {
    const state = E.state();
    const scope = E.currentStudyScope();
    const center = E.map.getCenter();
    return {
      v: 1,
      region: {city: scope.cityId, area: scope.areaCode || null, bairro: scope.geo.bairro},
      period: [E.availableMonths[state.start], E.availableMonths[state.end]],
      crime: {category: state.category, nature: state.nature},
      municipal: {year: String(state.year), metric: state.metric, view: state.view, minimum: String(state.minimum), weight: String(state.weight * 100)},
      ranking: SPState.get('ranking').snapshot(),
      comparison: [...E.compared],
      studyPins: SPState.get('study').snapshot().pins,
      studySize: $('study-size').value,
      profileGroup: $('profile-calendar-group').value,
      viewport: [+center.lat.toFixed(5), +center.lng.toFixed(5), E.map.getZoom()],
      layers: E.layerState(),
      concentration: {view: $('concentration-view').value, size: $('grid-size').value},
      ui: E.ui()
    };
  }

  function encode(query) { return '#q=' + encodeURIComponent(JSON.stringify(query)); }
  function decode(hash) {
    if (!hash.startsWith('#q=')) return null;
    const query = JSON.parse(decodeURIComponent(hash.slice(3)));
    if (!query || query.v !== 1 || !Array.isArray(query.period) || query.period.length !== 2) throw new Error('Consulta inválida.');
    const [first, last] = query.period.map(month => E.availableMonths.indexOf(month));
    if (first < 0 || last < first) throw new Error('Período inválido na consulta.');
    if (query.region?.city && !SP_INCIDENTS.cities.some(city => city.id === query.region.city)) throw new Error('Município inválido na consulta.');
    return query;
  }

  function control(id, value, event = 'change') {
    const element = $(id);
    if (value === undefined || value === null) return;
    if (element.tagName === 'SELECT' && ![...element.options].some(option => option.value === String(value))) return;
    if (element.type === 'range' && (!Number.isFinite(Number(value)) || Number(value) < Number(element.min) || Number(value) > Number(element.max))) return;
    element.value = String(value);
    element.dispatchEvent(new Event(event));
  }

  async function restore(query) {
    if (!query) return;
    restoring = true;
    try {
      const annual = query.municipal || {};
      for (const [id, key] of [['metric-select','metric'],['year-select','year'],['view-select','view'],['minimum-population','minimum'],['lethal-weight','weight']]) control(id, annual[key], 'input');
      E.setPeriod(...query.period.map(month => E.availableMonths.indexOf(month)));
      control('category-select', query.crime?.category);
      control('nature-select', query.crime?.nature);
      const region = query.region || {};
      if (region.city) await E.selectCity(region.city); else E.backToState();
      if (region.area) E.selectArea(region.area);
      else if (Number.isInteger(region.bairro) && region.bairro >= 0 && region.bairro < SP_INCIDENTS.bairros.length && region.city) await E.applyStudyScope({cityId: region.city, geo: {bairro: region.bairro}});
      const rank = query.ranking || {};
      control('ranking-level', rank.level);
      for (const [id, key] of [['ranking-year','year'],['ranking-city','city'],['ranking-metric','metric'],['ranking-population','population'],['ranking-order','order'],['ranking-search','search']]) control(id, rank[key], id === 'ranking-search' ? 'input' : 'change');
      control('study-size', query.studySize);
      E.setCompared(query.comparison);
      await SPStudyUI.restorePins(query.studyPins);
      control('profile-calendar-group', query.profileGroup);
      control('concentration-view', query.concentration?.view);
      control('grid-size', query.concentration?.size);
      E.setLayers(query.layers);
      if (['profile','study','ranking','comparison','correlation'].includes(query.ui?.tab)) E.setTab(query.ui.tab);
      E.setDrawer(['filter-panel','analysis-panel'].includes(query.ui?.drawer) ? query.ui.drawer : null);
      if (Array.isArray(query.viewport) && query.viewport.length === 3) {
        const [lat, lon, zoom] = query.viewport;
        if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180 && Number.isInteger(zoom) && zoom >= 5 && zoom <= 19) E.map.setView([lat, lon], zoom, {animate: false});
      }
      await E.settle();
    } finally { restoring = false; }
  }

  function save() {
    if (restoring || E.testing) return;
    history.replaceState(null, '', location.pathname + location.search + encode(snapshot()));
  }

  function schedule() { clearTimeout(timer); if (!restoring) timer = setTimeout(save, 250); }
  window.SPQuery = {snapshot, encode, decode, restore};
  if (E.testing) return;
  window.addEventListener('sp:state-change', schedule);
  $('study-size').addEventListener('change', schedule);
  E.map.on('moveend overlayadd overlayremove baselayerchange', schedule);
  for (const id of ['grid-size','concentration-view','profile-calendar-group']) $(id).addEventListener('change', schedule);
  window.addEventListener('hashchange', () => {
    try { restore(decode(location.hash)).catch(error => E.notify(error.message)); }
    catch (error) { E.notify(error.message); }
  });
  $('share-query').onclick = async () => {
    save();
    try { await navigator.clipboard.writeText(location.href); E.notify('Link da consulta copiado.'); }
    catch { E.notify('O link da consulta está na barra de endereço.'); }
  };
  try { restore(decode(location.hash)).then(schedule).catch(error => E.notify(error.message)); }
  catch (error) { E.notify(error.message); }
})();
