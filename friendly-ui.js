/* Progressive presentation. Filters and calculations remain in their existing controllers. */
(() => {
  'use strict';
  const E = SPExplorer, $ = id => document.getElementById(id);
  const make = (tag,text,className) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  const fmt = number => number.toLocaleString('pt-BR');
  const mobile = () => innerWidth <= 680;
  const fold = text => text.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  let compact = mobile(), lastGeography = '', lastCrimeKey = '', comparisonError = '', comparisonDetails = false;

  function activate(tab) {
    if (E.ui().drawer === 'analysis-panel' && E.ui().tab === tab) { E.setDrawer(null); return; }
    E.setTab(tab); E.setDrawer('analysis-panel');
  }
  $('open-analysis').onclick = () => activate('profile');
  $('open-ranking').onclick = () => activate('ranking');
  $('open-comparison').onclick = () => activate('comparison');

  function setCompact(value) {
    compact = value;
    $('place-content').hidden = value;
    $('place-card').classList.toggle('is-compact',value);
    $('place-mini-summary').hidden = !value;
    for (const id of ['close-place','place-summary-toggle']) $(id).setAttribute('aria-expanded',String(!value));
    $('close-place').textContent = value ? '+' : '−';
    $('close-place').setAttribute('aria-label',value ? 'Abrir resumo da região' : 'Recolher resumo da região');
    $('place-summary-toggle').textContent = value ? (E.state().city&&!E.state().area&&E.state().bairro<0?'Ver bairros':'Ver resumo') : 'Recolher';
  }
  $('close-place').onclick = $('place-summary-toggle').onclick = () => setCompact(!compact);
  $('place-details').addEventListener('click',() => sync());
  const instructions = make('p','Busque uma cidade ou selecione uma no mapa.','explore-instruction');
  $('place-type').after(instructions);
  const empty = make('p','Nenhum registro no período e filtros selecionados.','fine');
  empty.id = 'region-empty'; empty.hidden = true; $('region-composition').after(empty);
  const filterContext = make('div',undefined,'filter-context'), contextText = make('p',undefined,'fine'), changeDates = make('button','Alterar datas');
  changeDates.type = 'button'; changeDates.onclick = () => $('analysis-period').click();
  filterContext.append(contextText,changeDates); $('filter-panel').querySelector('.drawer-body').prepend(filterContext);
  const analysisContext = make('div',undefined,'analysis-context');
  $('analysis-reference').before(analysisContext); analysisContext.append($('analysis-reference'),$('analysis-period'));
  const comparisonScrollNote = make('p','Role a tabela para ver todas as cidades.','fine'); comparisonScrollNote.hidden = true;
  $('comparison-content').before(comparisonScrollNote); $('comparison-content').tabIndex = 0;
  const comparisonGuide = make('p','Taxas por 100 mil habitantes. No índice, maior significa menor incidência relativa.','comparison-guide fine');
  const comparisonToggle = make('button','Mostrar todos os indicadores','comparison-details-toggle');
  comparisonToggle.id = 'comparison-details-toggle'; comparisonToggle.type = 'button'; comparisonToggle.setAttribute('aria-controls','comparison-content');
  comparisonToggle.onclick = () => { comparisonDetails = !comparisonDetails; sync(); };
  $('comparison-content').before(comparisonGuide,comparisonToggle);
  const mainFilters = make('div',undefined,'main-filters'), areaPicker = make('div',undefined,'area-picker');
  $('area-picker-label').before(mainFilters);
  areaPicker.append($('area-picker-label'),$('area-select'));
  mainFilters.append(areaPicker,document.querySelector('.crime-filter'));

  function refinement(label,element) {
    const details = make('details',undefined,'advanced-options');
    details.append(make('summary',label)); element.before(details); details.append(element);
    return details;
  }
  const rankingOptions = refinement('Refinar comparação',$('ranking-metric').closest('.field-pair'));
  $('ranking-search').closest('.field-pair').after(rankingOptions);
  rankingOptions.append(document.querySelector('.ranking-method-details'));
  const rankingHelp = make('p',undefined,'ranking-help fine'); $('ranking-note').after(rankingHelp);
  const rankingSelect = $('ranking-level'), kind = make('div',undefined,'ranking-kind');
  kind.setAttribute('role','group'); kind.setAttribute('aria-label','Locais do ranking');
  for (const [value,label] of [['cities','Cidades'],['neighborhoods','Bairros']]) {
    const button = make('button',label); button.type = 'button'; button.dataset.rankingMode = value;
    button.onclick = () => {
      if (value === 'neighborhoods') $('ranking-city').value = E.state().city || '';
      rankingSelect.value = value; rankingSelect.dispatchEvent(new Event('change'));
    };
    kind.append(button);
  }
  const previousKindField = rankingSelect.parentElement, kindField = make('div',undefined,'ranking-kind-field');
  previousKindField.before(kindField); kindField.append(kind,rankingSelect); previousKindField.remove();
  rankingSelect.hidden = true; rankingSelect.setAttribute('aria-hidden','true'); rankingSelect.tabIndex = -1;
  const method = $('correlation-method'), methodOptions = refinement('Opções estatísticas',method.previousElementSibling);
  methodOptions.append(method);
  const nature = $('nature-select'), natureLabel = nature.previousElementSibling;
  const filterCategoryLabel = make('label','Tipo de ocorrência'); filterCategoryLabel.htmlFor = 'filter-category-select';
  const filterCategory = make('select'); filterCategory.id = 'filter-category-select';
  filterCategory.replaceChildren(...[...$('category-select').options].map(option => option.cloneNode(true)));
  natureLabel.before(filterCategoryLabel,filterCategory);
  const natureOptions = refinement('Escolher um crime específico',natureLabel); natureOptions.append(nature);
  filterCategory.onchange = () => { $('category-select').value = filterCategory.value; $('category-select').dispatchEvent(new Event('change')); };
  $('correlation-x').previousElementSibling.textContent = 'Comparar';
  $('correlation-y').previousElementSibling.textContent = 'Com';
  $('correlation-value').after(make('p','Próximo de 1: aumentam juntos. Próximo de −1: um aumenta e o outro diminui. Próximo de 0: relação fraca pelo método escolhido.','fine'));

  const menu = $('more-analysis-menu');
  function closeMenu(focus = false) {
    menu.hidden = true; $('more-analysis-toggle').setAttribute('aria-expanded','false');
    if (focus) $('more-analysis-toggle').focus();
  }
  $('more-analysis-toggle').onclick = () => {
    const open = menu.hidden; menu.hidden = !open;
    $('more-analysis-toggle').setAttribute('aria-expanded',String(open));
    if (open) { menu.querySelectorAll('button').forEach(button => button.tabIndex = 0); menu.querySelector('button').focus(); }
  };
  menu.addEventListener('keydown',event => {
    if (event.key === 'Escape') { event.stopPropagation(); closeMenu(true); }
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) {
      event.preventDefault(); event.stopPropagation();
      const buttons = [...menu.querySelectorAll('button')], index = buttons.indexOf(document.activeElement);
      buttons[(index + (['ArrowUp','ArrowLeft'].includes(event.key) ? -1 : 1) + buttons.length) % buttons.length].focus();
    }
  },true);
  document.addEventListener('pointerdown',event => { if (!event.target.closest('.analysis-navigation')) closeMenu(); });
  window.addEventListener('sp:tab-change',() => { if (!menu.hidden) closeMenu(true); });

  function periodLabel() {
    const state = E.state(), first = E.availableMonths[state.start], last = E.availableMonths[state.end];
    if (first.slice(0,4) === last.slice(0,4) && first.endsWith('-01') && last.endsWith('-12')) return first.slice(0,4);
    const format = month => new Date(month+'-02T12:00:00Z').toLocaleDateString('pt-BR',{month:'short',year:'numeric',timeZone:'UTC'});
    return first === last ? format(first) : format(first)+' — '+format(last);
  }
  function timeline() {
    $('period-summary').textContent = periodLabel();
    $('timeline-toggle').textContent = $('timeline-controls').hidden ? 'Escolher meses' : 'Fechar datas';
    const state = E.state();
    $('date-start-input').value = E.availableMonths[state.start]; $('date-end-input').value = E.availableMonths[state.end];
    for (const button of document.querySelectorAll('[data-period]')) button.setAttribute('aria-pressed',String(button.classList.contains('selected')));
  }
  for (const id of ['date-start-input','date-end-input']) {
    $(id).min = E.availableMonths[0]; $(id).max = E.availableMonths.at(-1);
    $(id).onchange = () => {
      if (!$(id).checkValidity() || !E.availableMonths.includes($(id).value)) { $(id).reportValidity(); timeline(); return; }
      let first = E.availableMonths.indexOf($('date-start-input').value), last = E.availableMonths.indexOf($('date-end-input').value);
      if (first > last) { if (id === 'date-start-input') last = first; else first = last; }
      E.setPeriod(first,last);
    };
  }
  $('timeline-toggle').addEventListener('click',() => { timeline(); if (mobile() && !$('timeline-controls').hidden) setCompact(true); });
  $('analysis-period').onclick = () => { E.setDrawer(null); if ($('timeline-controls').hidden) $('timeline-toggle').click(); $('date-start-input').focus(); };
  if (!$('timeline-controls').hidden) $('timeline-toggle').click();
  function mode() { return E.map.hasLayer(E.concentration) ? $('concentration-view').value : 'points'; }
  for (const button of document.querySelectorAll('[data-map-mode]')) button.onclick = () => {
    const selected = button.dataset.mapMode;
    if (selected === 'points') E.setLayers({concentration:false,points:true});
    else { $('concentration-view').value = selected; $('concentration-view').dispatchEvent(new Event('change')); E.setLayers({concentration:true,points:false}); }
    sync();
  };

  const cities = new Map(SP_DATA.municipalities.map(city => [fold(city.name),city]));
  for (const city of [...SP_DATA.municipalities].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))) {
    const option = make('option'); option.value = city.name; $('comparison-city-options').append(option);
  }
  $('comparison-city-input').oninput = () => { comparisonError = ''; $('comparison-city-input').removeAttribute('aria-invalid'); sync(); };
  $('comparison-city-form').onsubmit = event => {
    event.preventDefault();
    const input = $('comparison-city-input'), city = cities.get(fold(input.value));
    if (!city) { comparisonError = 'Escolha uma cidade da lista.'; input.setAttribute('aria-invalid','true'); sync(); return; }
    if (E.compared.has(city.id)) { comparisonError = city.name+' já está na comparação.'; sync(); return; }
    E.setCompared([...E.compared,city.id]); input.value = ''; input.removeAttribute('aria-invalid'); comparisonError = ''; sync();
  };
  $('comparison-year').onchange = () => { $('view-select').value = 'level'; $('year-select').value = $('comparison-year').value; $('year-select').dispatchEvent(new Event('input')); };

  function crimeFilters(state) {
    const key = state.category+':'+state.nature;
    if (key === lastCrimeKey) return; lastCrimeKey = key;
    const list = $('active-crime-filters'); list.replaceChildren();
    for (const [active,label,id] of [[state.category>=0,SPCrimeCategories.labels[state.category],'category-select'],[state.nature>=0,SP_INCIDENTS.natures[state.nature],'nature-select']]) {
      if (!active) continue;
      const button = make('button',label+' ×'); button.type = 'button'; button.setAttribute('aria-label','Remover filtro: '+label);
      button.onclick = () => { $(id).value = '-1'; $(id).dispatchEvent(new Event('change')); };
      list.append(button);
    }
    list.hidden = !list.children.length;
  }
  function sync() {
    const state = E.state(), ui = E.ui(), layers = E.layerState(), selectedMode = mode();
    if (ui.drawer!=='analysis-panel'||ui.tab!=='comparison') { comparisonError=''; $('comparison-city-input').removeAttribute('aria-invalid'); }
    document.body.classList.toggle('has-drawer',!!ui.drawer);
    const city = SP_DATA.municipalities.find(item=>item.id===state.city), local = !!state.area || state.bairro>=0;
    const searchLabel=city&&!$('area-select').hidden?(state.city==='3550308'?'Buscar cidade ou distrito':'Buscar cidade ou bairro'):'Buscar uma cidade';
    $('place-search').placeholder=searchLabel; $('place-search').setAttribute('aria-label',searchLabel);
    $('state-view').hidden = !city || !local;
    $('city-back').textContent = city ? (local?'← '+city.name:'← Todo o estado') : 'São Paulo';
    $('city-back').setAttribute('aria-label',city?(local?'Voltar para '+city.name:'Voltar para todo o estado'):'Estado de São Paulo');
    $('area-breadcrumb').textContent = !city?'Estado':local?(state.areaType==='district'?'Distrito':'Bairro'):'Cidade';
    $('area-picker-label').hidden = $('area-select').hidden;
    $('area-picker-label').textContent = state.city==='3550308'?'Distrito':'Bairro';
    areaPicker.hidden = $('area-select').hidden;
    mainFilters.classList.toggle('one-filter',areaPicker.hidden);
    $('reported-neighborhood').hidden = !city;
    const geography = (state.city||'state')+':'+$('area-select').options.length;
    if (lastGeography !== geography) {
      if (lastGeography && state.city && !lastGeography.startsWith(state.city+':') && mobile()) setCompact(true);
      lastGeography = geography; $('reported-neighborhood').open = !!city && $('area-select').hidden;
    }
    instructions.hidden = !!city;
    if (compact) $('place-summary-toggle').textContent = city&&!local?'Ver bairros':'Ver resumo';
    filterCategory.value = String(state.category);
    if (city && !local) { const population = SP_SECURITY.municipalities[state.city]?.[state.year]?.population; $('place-type').textContent = population ? fmt(population)+' habitantes · '+state.year : 'Cidade selecionada'; }
    const result = E.result(), valid = result?.signature === E.regionSignature() && result.monthly.every(month=>month.loaded);
    $('place-mini-summary').textContent = (valid?fmt(result.matched)+' registros':'Atualizando registros')+' · '+periodLabel();
    $('region-empty').hidden = !valid || result.matched !== 0;
    $('compare-add').textContent = E.compared.has(state.city)?'Remover comparação':'Comparar cidade';
    $('place-details').textContent = $('place-more').hidden?'Dados da cidade ↓':'Recolher dados ↑';
    crimeFilters(state); timeline();
    contextText.textContent = E.currentStudyScope().name+' · '+periodLabel();
    const titles = {profile:'Resumo da região',ranking:'Ranking',comparison:'Comparar cidades',study:'Concentração no tempo',correlation:'Relações entre indicadores'};
    $('analysis-title').textContent = titles[ui.tab];
    $('analysis-description').textContent = {profile:'Crimes mais frequentes e evolução do lugar selecionado.',ranking:'Compare cidades ou consulte os bairros de uma cidade.',comparison:'Escolha até quatro cidades para comparar os mesmos indicadores.',study:'Veja onde os registros se concentram e se o padrão se repete.',correlation:'Compare dois indicadores entre cidades. Uma relação não prova causa.'}[ui.tab];
    const cityRanking = ui.tab==='ranking' && $('ranking-level').value==='cities';
    $('analysis-panel').dataset.analysisView = ui.tab;
    $('analysis-reference').hidden = cityRanking;
    analysisContext.hidden = cityRanking;
    document.querySelector('.analysis-intro').hidden = cityRanking || ui.tab==='profile';
    $('analysis-description').hidden = ui.tab==='ranking';
    const typeLabel = state.nature>=0?SP_INCIDENTS.natures[state.nature]:state.category>=0?SPCrimeCategories.labels[state.category]:'';
    if (['profile','study'].includes(ui.tab)) $('analysis-reference').textContent = E.currentStudyScope().name+(typeLabel?' · '+typeLabel:'');
    else if (['comparison','correlation'].includes(ui.tab)) $('analysis-reference').textContent = 'Dados municipais · '+state.year;
    $('analysis-period').hidden = !['profile','study'].includes(ui.tab) && !(ui.tab==='ranking'&&$('ranking-level').value==='neighborhoods');
    $('analysis-period').textContent = 'Período: '+periodLabel()+' ↗';
    for (const [id,tab] of [['open-analysis','profile'],['open-ranking','ranking'],['open-comparison','comparison']]) { const active = ui.drawer==='analysis-panel'&&ui.tab===tab; $(id).classList.toggle('is-selected',active); $(id).setAttribute('aria-expanded',String(active)); }
    const extra = ['study','correlation'].includes(ui.tab);
    $('more-analysis-toggle').classList.toggle('is-selected',extra); $('more-analysis-toggle').textContent = (extra?(ui.tab==='study'?'Concentração':'Relações'):'Mais análises')+' ▾';
    for (const button of document.querySelectorAll('[data-map-mode]')) button.setAttribute('aria-pressed',String(selectedMode===button.dataset.mapMode));
    $('map-mode-explanation').textContent = selectedMode==='points'?'Vermelho: crimes letais. Laranja: patrimoniais. Clique num ponto para ver o registro.':selectedMode==='heat'?'Cores mais quentes indicam mais registros próximos. Clique numa mancha para contar.':'Cada área soma os registros dentro dela. Clique para ver os tipos de ocorrência.';
    $('grid-key').hidden = selectedMode==='points'; $('map-options').hidden = selectedMode==='points'; $('point-legend-details').hidden = selectedMode!=='points';
    $('toggle-concentration').setAttribute('aria-pressed',String(layers.concentration));
    for (const button of document.querySelectorAll('[data-ranking-mode]')) button.setAttribute('aria-pressed',String(button.dataset.rankingMode===$('ranking-level').value));
    kindField.style.gridColumn = $('ranking-year-field').hidden?'1 / -1':'';
    rankingHelp.textContent = $('ranking-level').value==='neighborhoods'?'A ordem mostra a quantidade de registros, não uma taxa de segurança.':$('ranking-metric').value==='score'?'Índice maior significa menor incidência relativa.':'Taxas consideram a população de cada cidade.';
    $('comparison-city-add').disabled = E.compared.size>=4; $('comparison-city-input').disabled = E.compared.size>=4;
    $('comparison-feedback').textContent = comparisonError || (E.compared.size===4?'Quatro cidades selecionadas. Remova uma para adicionar outra.':E.compared.size?E.compared.size+' de 4 cidades selecionadas.':'Digite o nome de uma cidade para começar.');
    $('comparison-year').value = String(state.year);
    $('comparison-content').classList.toggle('show-details',comparisonDetails);
    comparisonToggle.textContent = comparisonDetails?'Mostrar apenas taxas e resumo':'Mostrar todos os indicadores';
    comparisonToggle.setAttribute('aria-expanded',String(comparisonDetails));
    comparisonGuide.hidden = comparisonToggle.hidden = E.compared.size===0;
    const table = $('comparison-content').querySelector('table');
    if (table) {
      table.style.minWidth = E.compared.size>2?(160+E.compared.size*112)+'px':'100%';
      table.style.setProperty('--comparison-label-width',E.compared.size>2?'160px':'42%');
    }
    comparisonScrollNote.hidden = !table || $('comparison-content').scrollWidth<=$('comparison-content').clientWidth+1;
  }
  for (const event of ['sp:region-change','sp:drawer-change','sp:tab-change','sp:state-change']) window.addEventListener(event,sync);
  window.addEventListener('sp:selection-start',() => { if (mobile()) setCompact(true); });
  E.map.on('overlayadd overlayremove',sync);
  for (const id of ['concentration-view','grid-size']) $(id).addEventListener('change',sync);
  const resize = new ResizeObserver(() => document.body.style.setProperty('--timeline-height',document.querySelector('.timeline').getBoundingClientRect().height+'px'));
  resize.observe(document.querySelector('.timeline'));
  setCompact(compact); sync();
  window.SPFriendlyUI = {sync,setCompact,mode};
})();
