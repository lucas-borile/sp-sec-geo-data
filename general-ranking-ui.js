(() => {
  'use strict';
  const E=window.SPExplorer,A=window.SPAnalysis,D=window.SP_DATA,S=window.SP_SECURITY,B=window.SP_INCIDENTS,C=window.SPCrimeCategories;
  const $=id=>document.getElementById(id),node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
  const fmt=(v,d=0)=>Number.isFinite(v)?v.toLocaleString('pt-BR',{maximumFractionDigits:d}):'—';
  const fold=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const unknown=new Set(['','0','-','.','nao informado','nao informada','ignorado','ignorada','indeterminado','desconhecido','sem informacao','sem bairro','nao consta','s/n','sn','null','undefined','nao identificado','nao identificada']);
  const cities=new Map(D.municipalities.map(c=>[String(c.id),c]));
  const settings=SPState.create('ranking',{level:'cities',year:String(SPDatasetConfig.latestYear),city:'',metric:'score',population:'0',search:'',order:'safer'}).value;
  let page=0,listed=[],report=null,cacheKey=null,pending=false,version=0,promise=Promise.resolve(),error=null,lastRendered=null,annualCache=null;
  const flagPreview=node('div');flagPreview.id='flag-preview';flagPreview.className='flag-preview';flagPreview.setAttribute('role','tooltip');flagPreview.hidden=true;document.body.append(flagPreview);
  let previewTarget=null,previewButton=null,previewButtonTitle='';
  function hideFlagPreview(){
    flagPreview.hidden=true;previewTarget=null;
    if(previewButton){previewButton.title=previewButtonTitle;if(previewButton.getAttribute('aria-describedby')===flagPreview.id)previewButton.removeAttribute('aria-describedby');}
    previewButton=null;flagPreview.replaceChildren();
  }
  function positionFlagPreview(event){
    if(!previewTarget||flagPreview.hidden)return;
    const anchor=previewTarget.getBoundingClientRect(),width=flagPreview.offsetWidth,height=flagPreview.offsetHeight;
    const x=Number.isFinite(event?.clientX)?event.clientX:anchor.right,y=Number.isFinite(event?.clientY)?event.clientY:anchor.top;
    const left=x+16+width>innerWidth-12?x-width-16:x+16,top=y+16+height>innerHeight-12?y-height-16:y+16;
    flagPreview.style.left=Math.max(12,Math.min(left,innerWidth-width-12))+'px';flagPreview.style.top=Math.max(12,Math.min(top,innerHeight-height-12))+'px';
  }
  function showFlagPreview(image,name,asset,event){
    if(!image.isConnected||!image.getClientRects().length)return;
    if(previewTarget===image&&!flagPreview.hidden){positionFlagPreview(event);return;}
    hideFlagPreview();E.closeHelpers();previewTarget=image;previewButton=image.closest('button');
    if(previewButton){previewButtonTitle=previewButton.title;previewButton.title='';previewButton.setAttribute('aria-describedby',flagPreview.id);}
    const large=node('img');large.src=image.src;large.alt=image.alt;
    large.onerror=()=>{if(previewTarget===image)hideFlagPreview();};
    flagPreview.replaceChildren(node('strong',name),large,node('small',[asset.source?.autor,asset.source?.licenca].filter(Boolean).join(' · ')));
    flagPreview.hidden=false;positionFlagPreview(event);
  }
  for(const event of ['sp:map-helper-open','sp:selection-start','sp:tab-change','sp:drawer-change','sp:region-change','resize','blur'])window.addEventListener(event,hideFlagPreview);
  window.addEventListener('scroll',()=>{if(previewButton&&document.activeElement===previewButton)positionFlagPreview();else hideFlagPreview();},{capture:true,passive:true});
  window.addEventListener('keydown',event=>{if(event.key==='Escape')hideFlagPreview();});
  E.map.on('movestart',hideFlagPreview);
  const pageSize=40;
  for(const c of [...cities.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))){const opt=node('option',c.name);opt.value=c.id;$('ranking-city').append(opt);}
  const isLocal=()=>settings.level==='neighborhoods';
  const signature=()=>{const f=E.studyFilter();return JSON.stringify([f.months,f.category,f.nature,f.natures]);};
  const metric=()=>settings.metric;
  const selection=()=>isLocal()?B.cities.findIndex(c=>String(c.id)===settings.city):-1;
  function syncControls() {
    settings.metric = $('ranking-metric').value;
    settings.year = $('ranking-year').value;
    settings.search = $('ranking-search').value;
    settings.population = $('ranking-population').value;
    settings.order = $('ranking-order').value;
    settings.city = $('ranking-city').value;
  }
  function setup(){
    settings.level=$('ranking-level').value;page=0;
    $('ranking-year-field').hidden=isLocal();$('ranking-population-field').hidden=isLocal();$('ranking-city-field').hidden=!isLocal();
    $('ranking-search').placeholder=isLocal()?'Buscar bairro ou cidade':'Buscar cidade';
    const choices=isLocal()?[['count','BOs localizados'],['lethal','BOs letais'],['property','BOs patrimoniais']]:[['score','Índice geral'],['homicideVictims','Homicídios / 100 mil'],['robberyOther','Roubos / 100 mil'],['theftOther','Furtos / 100 mil']];
    $('ranking-metric').replaceChildren(...choices.map(([value,label])=>{const o=node('option',label);o.value=value;return o;}));
    $('ranking-order').value='safer';syncControls();refresh();
  }
  function flag(id,name,button){
    const asset=window.SP_FLAGS?.municipalities[id];
    if(!asset?.file){const fallback=node('span',id);fallback.className='ranking-flag-missing';fallback.title='Bandeira indisponível · código IBGE';return fallback;}
    const image=node('img');image.src='data/flags/'+asset.file;image.alt='Bandeira de '+name;image.className='ranking-flag';image.loading='lazy';image.width=30;image.height=21;
    image.addEventListener('mouseenter',event=>showFlagPreview(image,name,asset,event));
    image.addEventListener('mousemove',event=>{if(previewTarget===image)positionFlagPreview(event);});
    image.addEventListener('mouseleave',()=>{if(previewTarget===image&&document.activeElement!==button)hideFlagPreview();});
    button.addEventListener('focus',()=>showFlagPreview(image,name,asset));
    button.addEventListener('blur',()=>{if(previewTarget===image&&!image.matches(':hover'))hideFlagPreview();});
    image.onerror=()=>{if(previewTarget===image)hideFlagPreview();const fallback=node('span',id);fallback.className='ranking-flag-missing';fallback.title='Bandeira indisponível · código IBGE';image.replaceWith(fallback);};return image;
  }
  function annualRows(){
    const key=metric(),year=settings.year,weight=E.state().weight;
    if(annualCache?.year!==year||annualCache?.weight!==weight)annualCache={year,weight,rows:A.rows(D,S,year.split('-').map(Number),weight)};
    return annualCache.rows.filter(r=>SPIndicatorCatalog.matchesPopulation(r.population,settings.population)).map(r=>({...r,value:key==='score'?r.score:r.rates[key],lethal:r.counts.homicideCases+r.counts.robberyDeath,property:SPIndicatorCatalog.index.property.reduce((sum,k)=>sum+r.counts[k],0)})).filter(r=>Number.isFinite(r.value));
  }
  function localRows(){
    const city=selection(),key=metric();
    return (report?.rows||[]).filter(r=>r.bairro>0&&!unknown.has(fold(B.bairros[r.bairro]))&&(city<0||r.city===city)).map(r=>{
      const municipality=B.cities[r.city];return {...r,id:String(municipality.id),name:B.bairros[r.bairro],cityName:municipality.name,lethal:r.categories[2],property:r.categories[1],value:key==='lethal'?r.categories[2]:key==='property'?r.categories[1]:r.count};
    });
  }
  function renderIdentity(){return JSON.stringify([settings.level,metric(),settings.city,settings.year,settings.population,settings.search,settings.order,E.state().weight,isLocal()?cacheKey:null,page]);}
  function renderCached(){if(E.rankingVisible())$('analysis-reference').textContent=isLocal()?'Bairros · período do mapa':`Cidades · ${settings.year}`;if(lastRendered!==renderIdentity())render();}
  function clearPending(text){hideFlagPreview();lastRendered=null;$('ranking-body').replaceChildren();$('ranking-flag-credits').replaceChildren();$('ranking-note').textContent=text;$('ranking-export').disabled=true;$('ranking-previous').disabled=true;$('ranking-next').disabled=true;$('ranking-page').textContent='';}
  function refresh(){
    if(!isLocal()){renderCached();return;}
    const key=signature();
    if(cacheKey===key){if(pending)return;if(error){clearPending(error);return;}renderCached();return;}
    if(!E.rankingVisible())return;
    cacheKey=key;pending=true;error=null;report=null;listed=[];page=0;const token=++version,filter=E.studyFilter();
    $('ranking-view').setAttribute('aria-busy','true');clearPending('Carregando o período e agrupando os bairros do estado…');
    promise=(async()=>{
      const release=E.retainMonths(filter.months);
      try {
      const queue=[...filter.months];await Promise.all(Array.from({length:3},async()=>{while(queue.length){if(token!==version)return;await E.loadMonth(queue.shift());}}));
      if(token!==version)return;
      const result=await E.askRanking({filter});
      if(token!==version||signature()!==key)return;
      if(result.missing.length)throw new Error('Há meses indisponíveis. O ranking não será apresentado como completo.');
      report=result;pending=false;$('ranking-view').setAttribute('aria-busy','false');if(isLocal())render();
      } finally { release(); }
    })();
    promise.catch(e=>{if(token===version){pending=false;error=e.message;$('ranking-view').setAttribute('aria-busy','false');if(isLocal())clearPending(error);}});
  }
  async function open(row){
    try{
      if(!isLocal()){
        await E.selectCity(row.id);$('ranking-city').value=row.id;$('ranking-level').value='neighborhoods';setup();
      }else{
        const applied=await E.applyStudyScope({cityId:row.id,geo:{bairro:row.bairro}});if(applied){E.setDrawer(null);if(row.bbox){const b=row.bbox;E.fitBounds(L.latLngBounds([[b[1],b[0]],[b[3],b[2]]]),16);}}
      }
    }catch(e){$('ranking-note').textContent=e.message;}
  }
  function render(){
    hideFlagPreview();
    const local=isLocal(),key=metric(),higher=local||key==='score',inverse=settings.order==='riskier';
    $('ranking-view').setAttribute('aria-busy','false');
    $('ranking-order').options[0].textContent=local?'Mais registros primeiro':key==='score'?'Maior índice primeiro':'Menor taxa primeiro';
    $('ranking-order').options[1].textContent=local?'Menos registros primeiro':key==='score'?'Menor índice primeiro':'Maior taxa primeiro';
    let rows=local?localRows():annualRows();
    rows.sort((a,b)=>(higher?-1:1)*(inverse?-1:1)*(a.value-b.value)||a.name.localeCompare(b.name,'pt-BR')||(a.cityName||'').localeCompare(b.cityName||'','pt-BR'));
    let rank=0,last=null;rows=rows.map((r,i)=>{if(last===null||Math.abs(last-r.value)>1e-9)rank=i+1;last=r.value;return {...r,position:rank};});
    const q=fold(settings.search);listed=rows.filter(r=>fold(r.name+' '+(r.cityName||'')).includes(q));
    const pages=Math.max(1,Math.ceil(listed.length/pageSize));page=Math.min(page,pages-1);
    const visible=listed.slice(page*pageSize,(page+1)*pageSize),body=$('ranking-body');body.replaceChildren();
    for(const row of visible){
      const tr=node('tr'),place=node('td'),button=node('button'),names=node('span'),name=node('strong',row.name),subtitle=node('small',local?row.cityName:`${fmt(row.population)} hab.`);
      button.className='ranking-place-button';button.title=local?'Ver bairro no mapa':'Ver bairros de '+row.name;
      names.append(name,subtitle);button.append(flag(row.id,row.cityName||row.name,button),names);button.onclick=()=>open(row);place.append(button);
      const value=node('td',fmt(row.value,local?0:key==='score'?2:1));value.className='ranking-value';
      if(local){const daily=node('small',fmt(row.count/C.periodDays(E.studyFilter().months[0],E.studyFilter().months.at(-1)),2)+'/dia');daily.className='ranking-daily';value.append(daily);value.title='Média diária de todos os BOs dos filtros selecionados';
        const bar=node('div');bar.className='ranking-composition';bar.setAttribute('role','img');bar.setAttribute('aria-label',row.categories.map((n,i)=>`${C.labels[i]}: ${n}`).join('; '));
        for(const category of C.order){if(!row.categories[category])continue;const part=node('i');part.style.width=(row.categories[category]/row.count*100)+'%';part.style.background=`rgb(${C.colors[category].join(',')})`;part.title=`${C.labels[category]}: ${fmt(row.categories[category])}`;bar.append(part);}names.append(bar);
      }
      const lethal=node('td',fmt(row.lethal)),property=node('td',fmt(row.property));lethal.className='lethal-text';property.className='property-text';
      if(!local){lethal.title='Casos de homicídio doloso + latrocínio';property.title='Roubos e furtos, com e sem veículos';}
      tr.append(node('td',row.position),place,value,lethal,property);body.append(tr);
    }
    if(!visible.length){const tr=node('tr'),td=node('td','Nenhum resultado para os filtros.');td.colSpan=5;tr.append(td);body.append(tr);}
    $('ranking-place').textContent=local?'Bairro / cidade':'Cidade';$('ranking-unit').textContent=local?'Registros':key==='score'?'Índice ↑':'/ 100 mil';
    $('ranking-page').textContent=`${page+1} / ${pages}`;$('ranking-previous').disabled=page===0;$('ranking-next').disabled=page>=pages-1;$('ranking-export').disabled=!listed.length;
    if(local){
      const f=E.studyFilter(),city=selection(),excluded=(report?.rows||[]).filter(r=>(city<0||r.city===city)&&(r.bairro===0||unknown.has(fold(B.bairros[r.bairro])))).reduce((sum,r)=>sum+r.count,0);
      $('ranking-note').textContent=`${fmt(listed.length)} de ${fmt(rows.length)} bairros · ${fmt(excluded)} registros sem bairro válido excluídos.${SPDatasetConfig.latestPartial&&f.months.some(month=>month.startsWith(SPDatasetConfig.latestIncidentYear+'-'))?` ${SPDatasetConfig.latestIncidentYear} parcial.`:''}`;
      $('ranking-method').textContent='Nomes informados nos BOs, agrupados por município; podem conter variantes e não representam limites oficiais. Apenas bairros com registros localizados no período e filtros do mapa. Volume não mede segurança; não há taxa populacional disponível.';
    }else{
      const weight=E.state().weight;$('ranking-note').textContent=`${listed.length} de ${rows.length} cidades · ${settings.year}. Clique numa cidade para ver os bairros.`;
      $('ranking-method').textContent=`Índice relativo (0–100): maior = menor incidência, com ${fmt(weight*100)}% violência letal e ${fmt((1-weight)*100)}% crimes patrimoniais. Eixo letal: percentis de vítimas de homicídio doloso e casos de latrocínio; patrimonial: roubos e furtos, com e sem veículos. Letais na tabela são casos de homicídio doloso + latrocínio, distintos da categoria mais ampla dos pontos. Taxas por 100 mil habitantes-ano; na janela de dois anos, contagens são acumuladas e população é a média anual. Municípios pequenos têm taxas mais instáveis. Posições no grupo filtrado; índice na coorte completa. Busca preserva posições e empates.`;
    }
    if(E.rankingVisible())$('analysis-reference').textContent=local?'Bairros · período do mapa':`Cidades · ${settings.year}`;
    const credit=$('ranking-flag-credits');credit.replaceChildren();
    for(const id of new Set(visible.map(r=>r.id))){const asset=window.SP_FLAGS?.municipalities[id];if(!asset?.file)continue;const line=node('p'),link=node('a',asset.name);link.href=asset.source.pagina;link.target='_blank';link.rel='noopener';line.append(link,document.createTextNode(` · ${asset.source.autor} · ${asset.source.licenca}`));if(asset.source.licenca_url){const license=node('a',' licença');license.href=asset.source.licenca_url;license.target='_blank';license.rel='noopener';line.append(license);}credit.append(line);}
    lastRendered=renderIdentity();
  }
  function csvRows(){
    if(isLocal()&&(pending||cacheKey!==signature()||!report))return [];
    const local=isLocal(),f=E.studyFilter(),weight=E.state().weight;
    const header=['posicao','ibge','municipio','bairro_ssp','criterio','valor','ano_serie_municipal','periodo_bos','populacao_municipal_media','peso_letal','peso_patrimonial','bos_localizados','bos_por_dia','letais','patrimoniais',...C.labels.map(n=>'categoria_'+n),'fonte','observacao','filtro_categoria','filtro_natureza_indice','ordem','filtro_populacao','pessoas_ano','versao_indice','versao_pontos'];
    const data=listed.map(r=>[
      r.position,r.id,local?r.cityName:r.name,local?r.name:'',metric(),r.value,
      local?'':settings.year,local?f.months.join(','):'',local?'':r.population,
      local?'':weight,local?'':1-weight,local?r.count:'',local?r.count/C.periodDays(f.months[0],f.months.at(-1)):'',r.lethal,r.property,
      ...(local?r.categories:Array(6).fill('')),local?'SSP-SP; data/incidents/manifest.json':'SSP-SP; IBGE; data/security/manifest.json',
      local?'Bairro cadastral SSP; somente BOs localizados; sem denominador populacional':'Índice relativo; letais: casos de homicídio doloso + latrocínio',
      local?f.category:'',local?f.nature:'',settings.order,local?'':settings.population,local?'':r.personYears,local?'':SPIndicatorCatalog.index.version,local?B.metadata.buildId:''
    ]);
    return [header,...data];
  }
  function exportCsv() { const rows = csvRows(); if (rows.length) SPCsv.download('sp-ranking-' + settings.level + '.csv', rows); }
  $('ranking-level').onchange=setup;
  for(const id of ['ranking-city','ranking-metric','ranking-population','ranking-year','ranking-order'])$(id).onchange=()=>{syncControls();page=0;refresh();};
  $('ranking-search').oninput=()=>{syncControls();page=0;refresh();};$('ranking-previous').onclick=()=>{page--;render();};$('ranking-next').onclick=()=>{page++;render();};$('ranking-export').onclick=exportCsv;
  for(const event of ['sp:tab-change','sp:drawer-change','sp:region-change'])window.addEventListener(event,refresh);
  window.SPRankingUI={refresh,ready:()=>promise,data:()=>report,rows:()=>listed,csvRows,open,level:()=>settings.level};setup();
})();
