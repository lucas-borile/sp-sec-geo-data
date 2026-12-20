/* One map, one temporary road selection, backed by the existing BO worker. */
(()=>{
  'use strict';
  const E=SPExplorer,B=SP_INCIDENTS,C=SPCrimeCategories,K=SP_STREET_CONFIG,core=SPStreetCore,source=SPStreetData(),map=E.map;
  const node=(tag,text)=>{const element=document.createElement(tag);if(text!==undefined)element.textContent=text;return element;},fmt=(value,digits=0)=>Number.isFinite(value)?value.toLocaleString('pt-BR',{maximumFractionDigits:digits}):'—';
  const labels=['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'],hour=value=>String(value).padStart(2,'0')+'h';
  let enabled=false,revision=0,popup=null,selected=null,lastPoint=null,controller=null,filterKey=null,report=null;
  map.createPane('streetHighlight').style.zIndex=435;map.getPane('streetHighlight').style.pointerEvents='none';const highlight=L.layerGroup().addTo(map);
  const filter=()=>{const f=E.studyFilter();return {...f,city:-1,bairro:-1,district:-1,neighborhood:null};},signature=()=>{const f=filter();return JSON.stringify([f.months,f.category,f.nature,f.natures]);};
  function clear(){revision++;controller?.abort();controller=null;const old=popup;popup=null;selected=null;report=null;highlight.clearLayers();if(old)map.closePopup(old);}
  function setActive(value){enabled=!!value;button.setAttribute('aria-pressed',String(enabled));button.classList.toggle('selected',enabled);document.body.classList.toggle('street-inspection',enabled);if(!enabled)clear();else{E.setDrawer(null);window.SPFriendlyUI?.setCompact(true);E.notify(map.getZoom()<K.minZoom?'Aproxime o mapa e clique em uma rua.':'Clique no trecho de rua que deseja analisar.');}}
  const control=new (L.Control.extend({options:{position:'topright'},onAdd(){const box=L.DomUtil.create('div','leaflet-bar street-map-control');button=L.DomUtil.create('button','',box);button.type='button';button.textContent='Rua';button.title='Analisar trecho de rua';button.setAttribute('aria-label','Analisar trecho de rua');button.setAttribute('aria-pressed','false');button.onclick=()=>setActive(!enabled);L.DomEvent.disableClickPropagation(box);L.DomEvent.disableScrollPropagation(box);return box;}}))();let button;control.addTo(map);
  function drawStreet(street){highlight.clearLayers();const lat=street.coordinates[Math.floor(street.coordinates.length/2)][0],metersPerPixel=156543.03392*Math.cos(lat*Math.PI/180)/2**map.getZoom();L.polyline(street.coordinates,{pane:'streetHighlight',interactive:false,color:'#e9c27b',opacity:.17,weight:Math.max(3,street.radius*2/metersPerPixel),lineCap:'round',lineJoin:'round'}).addTo(highlight);L.polyline(street.coordinates,{pane:'streetHighlight',interactive:false,color:'#f0cd8d',opacity:.9,weight:3}).addTo(highlight);}
  function loading(text){const box=node('div');box.className='street-profile';box.setAttribute('aria-live','polite');box.append(node('h3',selected?.name||'Trecho de rua'),node('p',text));return box;}
  function hourlySection(current,insight){
    const section=node('section'),label=node('label','Horários por crime'),select=node('select'),content=node('div');section.className='street-hourly';label.append(select);section.append(node('h4','Horários registrados'),label,content);
    const all=node('option','Todos os crimes');all.value='all';select.append(all);
    for(const nature of insight.natures){const option=node('option',nature.name);option.value=String(nature.index);select.append(option);}
    function update(){
      const nature=select.value==='all'?null:insight.natures.find(item=>item.index===Number(select.value)),name=nature?.name||'Todos os crimes';
      const profile=core.hourlyProfile(nature?current.hourly?.byNature[nature.index]:current.hourly,nature?nature.count:current.total);content.replaceChildren();
      content.append(node('p',`${name}: ${fmt(profile.known)} de ${fmt(profile.total)} BOs com horário (${fmt(profile.coverage*100,1)}%). ${fmt(profile.unknown)} sem horário utilizável.`));
      if(!profile.known){content.append(node('p','Não há horários válidos neste recorte.'));return;}
      const chart=node('div');chart.className='street-hour-chart';chart.setAttribute('role','img');chart.setAttribute('aria-label',profile.counts.map((count,h)=>`${hour(h)}: ${count} BOs`).join('; '));const max=Math.max(...profile.counts);
      profile.counts.forEach((count,h)=>{const column=node('div'),bar=node('i'),caption=node('span',[0,6,12,18,23].includes(h)?String(h).padStart(2,'0'):'');column.title=`${hour(h)}–${hour((h+1)%24)}: ${fmt(count)} BOs`;column.dataset.hour=h;bar.style.height=(count/max*64)+'px';column.append(bar,caption);chart.append(column);});content.append(chart);
      if(profile.window){const w=profile.window;content.append(node('p',`${w.ties>1?'Uma das faixas com mais registros':'Faixa com mais registros'}: ${hour(w.start)}–${hour(w.end)}. ${fmt(w.count)} de ${fmt(w.known)} BOs com horário (${fmt(w.share*100,1)}%).`));}
      else content.append(node('p','Todas as faixas de duas horas têm a mesma contagem.'));
      if(profile.smallSample)content.append(node('p',`Amostra pequena: ${fmt(profile.known)} BOs com horário. A distribuição pode mudar bastante com novos registros.`));
      if(profile.lowCoverage)content.append(node('p',`Cobertura de horários abaixo de 60% neste recorte. Os ${fmt(profile.unknown)} BOs sem horário podem alterar a distribuição.`));
      content.append(node('small','Distribuição dos horários disponíveis; ausências não são preenchidas com meia-noite.'));
    }
    select.onchange=()=>{update();popup?.update();};update();return section;
  }
  function render(street,current,before,months,previousMonths,reason){
    const box=node('div');box.className='street-profile';box.setAttribute('aria-live','polite');const insight=core.insights(current,before,months,previousMonths,B.natures);
    box.append(node('h3',street.name),node('p',`≈ ${fmt(street.length)} m de via · faixa de ${street.radius} m para cada lado`));
    const period=months.length===1?months[0]:months[0]+' a '+months.at(-1);box.append(node('p',period));
    const total=node('strong',`${fmt(current.total)} BOs localizados`);total.className='street-total';box.append(total);
    const badge=node('p',!current.total?'Nenhum BO localizado neste recorte.':insight.top?`${insight.top.name}: ${fmt(insight.top.count)} registros`:'Histórico do trecho');badge.className='street-insight';box.append(badge);
    const composition=node('div');composition.className='street-composition';for(const category of C.order){if(!current.categories[category])continue;const row=node('div'),dot=node('i'),name=node('span',C.labels[category]),value=node('strong',`${fmt(current.categories[category])} · ${fmt(current.categories[category]/current.total*100,1)}%`);dot.style.background=`rgb(${C.colors[category].join(',')})`;row.append(dot,name,value);composition.append(row);}box.append(composition);
    box.append(hourlySection(current,insight));
    if(insight.weekday)box.append(node('p',`${labels[insight.weekday.bucket]}: maior média observada, ${fmt(insight.weekday.rate,2)} BOs por dia elegível.`));
    if(before){const change=insight.change;box.append(node('h4','Mesmo período do ano anterior'),node('p',`${fmt(current.total)} agora · ${fmt(before.total)} antes.${change?.percent!==null&&change?.percent!==undefined?` Frequência diária ${change.percent>0?'+':''}${fmt(change.percent,1)}%.`:before.total===0?' A base anterior é zero; não calculamos crescimento percentual.':''}`));}
    else if(reason)box.append(node('p',reason));
    const limits=node('p','Concentração de registros, não previsão nem probabilidade individual de crime. Inclui BOs próximos ao eixo, inclusive imóveis e cruzamentos; não comprova o endereço do fato. Traçado atual aplicado ao histórico.');limits.className='street-caution';box.append(limits);
    const note=node('small',`Período e tipo de crime do mapa; recorte espacial próprio do trecho. Geometria: OpenStreetMap · ${street.provider||'fonte de teste'}. SSP-SP: somente BOs com coordenadas.`),link=node('a','Ver via no OpenStreetMap');link.href='https://www.openstreetmap.org/way/'+street.wayId;link.target='_blank';link.rel='noopener';box.append(note,link);return box;
  }
  async function inspect(latlng,knownStreet=null){
    if(!enabled)return false;if(map.getZoom()<K.minZoom){E.notify('Aproxime o mapa para analisar um trecho de rua.');return false;}
    clear();const version=revision;lastPoint=L.latLng(latlng);filterKey=signature();controller=new AbortController();E.closeHelpers();
    const own=L.popup({className:'street-popup',maxWidth:340,maxHeight:Math.max(200,Math.min(380,innerHeight-320)),autoPanPaddingTopLeft:[innerWidth>680?380:16,85],autoPanPaddingBottomRight:[24,245]}).setLatLng(lastPoint).setContent(loading('Identificando o eixo da rua…')).openOn(map);popup=own;
    try{
      if(knownStreet)selected=knownStreet;else{const roads=await source.resolve(lastPoint.lat,lastPoint.lng,controller.signal,progress=>{if(version===revision&&popup===own&&progress.attempt>0)own.setContent(loading('A consulta de ruas demorou ou falhou. Tentando novamente…'));});if(version!==revision)return false;selected={...core.select(roads.elements,lastPoint.lat,lastPoint.lng,{length:K.segmentLength,radius:K.corridorRadius}),provider:roads.provider};}
      if(version!==revision||popup!==own||!map.hasLayer(own))return false;drawStreet(selected);own.setContent(loading('Analisando o histórico do trecho…'));
      const f={...filter(),street:selected.geo},plan=SPRegionProfile.previousYear(f.months,E.availableMonths),required=[...new Set([...f.months,...plan.months])],release=E.retainMonths(required);
      try{
        const queue=[...required];await Promise.all(Array.from({length:3},async()=>{while(queue.length){if(version!==revision)return;await E.loadMonth(queue.shift());}}));if(version!==revision)return false;
        const current=await E.askProfile({filter:f,reference:null,includeHourly:true});if(current.region.missing.length)throw new Error('Há meses indisponíveis; a análise não será apresentada como completa.');
        const previous=plan.months.length?await E.askProfile({filter:{...f,months:plan.months},reference:null,includeHourly:true}):null;if(previous?.region.missing.length)throw new Error('Há meses indisponíveis no histórico anterior.');
        if(version!==revision||popup!==own||!map.hasLayer(own))return false;report={street:selected,current:current.region,before:previous?.region||null,months:f.months,previousMonths:plan.months};own.setContent(render(selected,report.current,report.before,f.months,plan.months,plan.reason));return true;
      }finally{release();}
    }catch(error){if(version===revision&&popup===own&&error.name!=='AbortError'){highlight.clearLayers();const box=loading(error.message),retry=node('button','Tentar novamente'),point=lastPoint;retry.type='button';retry.onclick=()=>inspect(point);box.append(retry);own.setContent(box);}return false;}
  }
  map.on('popupclose',event=>{if(event.popup===popup)clear();});
  map.on('zoomend',()=>{if(selected)drawStreet(selected);});
  window.addEventListener('sp:selection-start',clear);
  window.addEventListener('sp:region-change',()=>{if(popup&&filterKey!==signature())clear();});
  window.SPStreetUI={active:()=>enabled,setActive,inspect,clear,data:()=>report,...(E.testing?{inspectGeometry:(latlng,elements)=>inspect(latlng,{...core.select(elements,latlng.lat,latlng.lng,{length:K.segmentLength,radius:K.corridorRadius}),provider:'fixture'})}:{})};
})();
