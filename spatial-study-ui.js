(() => {
  'use strict';
  const E=window.SPExplorer,C=window.SPCrimeCategories,P=window.SPRegionProfile,$=id=>document.getElementById(id),grid=SPSpatialGrid();
  const pins=[];let result=null,key=null,pending=false,failed=false,token=0,promise=Promise.resolve(),highlight=null;
  const settings=SPState.create('study',{size:250,pins:[]}).value;
  function publishPins(){settings.pins=pins.map(scope=>({city:scope.cityId,area:scope.areaCode||null,bairro:scope.geo.bairro}));}
  async function restorePins(specs){const resolved=await Promise.all((Array.isArray(specs)?specs:[]).slice(0,4).map(E.resolveStudyScope));pins.splice(0,pins.length,...new Map(resolved.map(scope=>[scope.key,scope])).values());publishPins();refreshPins();refresh(true);}
  const fmt=(n,d=0)=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString('pt-BR',{maximumFractionDigits:d}):'—';
  const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const monthName=m=>new Date(m+'-02T12:00:00Z').toLocaleDateString('pt-BR',{month:'short',year:'numeric',timeZone:'UTC'});
  const snapshotKey=()=>E.regionSignature()+':'+settings.size+':'+pins.map(p=>p.key).join('|');
  function refreshPins(){
    const scope=E.currentStudyScope(),saved=pins.some(p=>p.key===scope.key);$('study-pin').textContent=saved?'Remover região':`Salvar região (${pins.length}/4)`;$('study-pin').disabled=!saved&&pins.length>=4;
    $('study-saved').replaceChildren(...pins.map(p=>{const chip=node('span',p.name),button=node('button','×');button.setAttribute('aria-label','Remover '+p.name);button.onclick=()=>{pins.splice(pins.findIndex(x=>x.key===p.key),1);publishPins();refreshPins();refresh(true);};chip.append(button);return chip;}));
  }
  function refresh(force=false){
    refreshPins();
    if(!E.studyVisible())return;
    const currentKey=snapshotKey();if(!force&&key===currentKey&&(pending||result?.key===currentKey||failed))return;
    key=currentKey;pending=true;failed=false;result=null;const version=++token;
    const current=E.currentStudyScope(),filter=E.studyFilter(),months=[...filter.months],plan=P.previousYear(months,E.availableMonths),size=settings.size;
    const automatic=!pins.length,reference=E.studyReferenceScope(),comparison=automatic?[current,...(reference?[reference]:[])]:[...pins];
    const scopes=[...new Map([current,...comparison].map(s=>[s.key,s])).values()];
    $('study-view').setAttribute('aria-busy','true');$('study-content').hidden=true;$('study-export').disabled=true;$('study-status').textContent='Carregando os períodos e calculando as células da região inteira…';
    promise=(async()=>{
      const release=E.retainMonths([...months,...plan.months]);
      try {
      const queue=[...new Set([...months,...plan.months])];
      await Promise.all(Array.from({length:3},async()=>{while(queue.length){if(version!==token)return;await E.loadMonth(queue.shift());}}));
      if(version!==token||snapshotKey()!==currentKey)return;
      const report=await E.askStudy({size,months,previousMonths:plan.months,regions:scopes.map(s=>({key:s.key,filter:{...filter,...s.geo}}))});
      if(version!==token||snapshotKey()!==currentKey)return;
      if(report.missing.length)throw new Error('Há meses indisponíveis. O estudo não será apresentado como completo.');
      result={key:currentKey,signature:E.regionSignature(),current,scopes,comparison:comparison.map(s=>s.key),automatic,filter,months,plan,size,report};
      render();$('study-view').setAttribute('aria-busy','false');$('study-status').textContent='';$('study-content').hidden=false;$('study-export').disabled=false;
      } finally { release(); }
    })();
    promise.then(()=>{if(version===token)pending=false;},error=>{if(version===token){pending=false;if(snapshotKey()===currentKey){failed=true;$('study-view').setAttribute('aria-busy','false');$('study-status').textContent=error.message;$('study-content').hidden=true;}}});
  }
  function metricText(metric){
    if(!metric.occupied)return 'Sem registros';
    if(metric.allTied&&metric.occupied>1)return 'Todas empatadas';
    return `${fmt(metric.share*100,1)}% · ${fmt(metric.selected)}/${fmt(metric.occupied)} células`;
  }
  function table(headers,rows){const t=node('table'),head=node('tr');headers.forEach(h=>head.append(node('th',h)));t.append(head);rows.forEach(values=>{const tr=node('tr');values.forEach(value=>{const td=node('td');if(value instanceof Node)td.append(value);else td.textContent=value;tr.append(td);});t.append(tr);});return t;}
  function deltaText(row){if(!row.before)return '—';const d=P.dailyChange(row.current.total,C.periodDays(result.months[0],result.months.at(-1)),row.before.total,C.periodDays(result.plan.months[0],result.plan.months.at(-1)));return d.status==='new'?'Base zero':`${d.percent>0?'+':''}${fmt(d.percent,1)}%`;}
  function clearHighlight(){const old=highlight;highlight=null;if(old)E.map.removeLayer(old);}
  async function showCell(cell,scope,data){
    const filterKey=JSON.stringify([E.state().start,E.state().end,E.state().nature,E.state().category]);
    E.setDrawer(null);const applied=await E.applyStudyScope(scope);
    if(!applied||E.currentStudyScope().key!==scope.key||filterKey!==JSON.stringify([E.state().start,E.state().end,E.state().nature,E.state().category]))return;
    clearHighlight();
    const polygon=L.polygon(grid.polygon(cell.x,cell.y,data.size),{pane:'areas',color:'#ffe1a9',weight:2,fillColor:'#ffc56c',fillOpacity:.08,interactive:false});
    polygon.studySignature=E.regionSignature();highlight=polygon;
    const current=data.report.regions.find(r=>r.key===scope.key),note=cell.hot!==undefined?`No topo em ${cell.hot} de ${current.spatial.eligibleMonths} meses elegíveis. Critério descritivo de recorrência.`:'Uma das células com mais BOs deste recorte.';
    polygon.bindPopup(E.cellContent(cell,data.size,'Célula do estudo · ≈ '+fmt(data.size)+' m',`${note} ${scope.name}. BOs da região e filtros selecionados; células de borda podem conter apenas parte do recorte.`),{maxWidth:300});
    E.fitBounds(polygon.getBounds(),17);polygon.addTo(E.map).openPopup();
  }
  function cellButton(cell,scope,data,label){const b=node('button',label);b.type='button';b.onclick=()=>showCell(cell,scope,data).catch(error=>{$('study-status').textContent=error.message;});return b;}
  function render(){
    const data=result,row=data.report.regions.find(r=>r.key===data.current.key),s=row.spatial,metric=s.overall,days=C.periodDays(data.months[0],data.months.at(-1));
    $('study-title').textContent=data.current.name;
    $('study-period').textContent=`${monthName(data.months[0])} — ${monthName(data.months.at(-1))} · célula ≈ ${fmt(data.size)} m · ${fmt(row.current.total)} BOs localizados${data.filter.category>=0||data.filter.nature>=0?' · filtros de crime ativos':''}`;
    const warnings=[];if(row.current.total<30)warnings.push('Menos de 30 BOs: poucos registros para interpretar o padrão.');if(metric.occupied<10)warnings.push('Menos de 10 células ocupadas: o arredondamento do topo tem grande efeito.');if(s.eligibleMonths<data.months.length/2)warnings.push('Mais da metade dos meses não atingiu os critérios mínimos de persistência.');
    $('study-caution').hidden=!warnings.length;$('study-caution').textContent=warnings.join(' ');
    $('study-concentration-summary').textContent=!metric.occupied?'Nenhum BO localizado no recorte.':metric.allTied&&metric.occupied>1?`${fmt(metric.occupied)} células têm a mesma contagem. O corte do topo inclui todas por empate.`:`${fmt(metric.selected)} de ${fmt(metric.occupied)} células com registros (${fmt(metric.fraction*100,1)}%) reúnem ${fmt(metric.share*100,1)}% dos BOs.`;
    $('study-distribution').replaceChildren(table(['Categoria','BOs','Células','Top ≈10%'],C.order.map(c=>[C.labels[c],fmt(row.current.categories[c]),fmt(s.byCategory[c].occupied),metricText(s.byCategory[c])])));
    $('study-top-cells').replaceChildren(...s.topCells.map((cell,i)=>cellButton(cell,data.current,data,`${i+1}. ${fmt(cell.count)} BOs · ver célula`)));
    $('study-persistence-summary').textContent=s.eligibleMonths<3?`Persistência indisponível: ${s.eligibleMonths} de ${data.months.length} meses elegíveis; são necessários pelo menos três.`:`${fmt(s.recurringCount)} ${s.recurringCount===1?'célula recorrente':'células recorrentes'} em ${s.eligibleMonths} de ${data.months.length} meses elegíveis. ${s.recurringCount===1?'Reúne':'Reúnem'} ${fmt(s.recurringBOs)} BOs no período.`;
    $('study-recurring').replaceChildren(...s.recurring.map((cell,i)=>cellButton(cell,data.current,data,`${i+1}. ${cell.hot}/${s.eligibleMonths} meses no topo · ${fmt(cell.count)} BOs · ver`)));
    if(s.recurringCount>20)$('study-recurring').append(node('p',`Mostradas as primeiras 20 de ${fmt(s.recurringCount)} células; as métricas incluem todas.`));
    $('study-months').replaceChildren(table(['Mês','BOs','Células','Elegibilidade'],s.monthly.map(m=>[monthName(m.month),fmt(m.total),fmt(m.occupied),m.eligible?`${m.selected} no topo ≥${m.cutoff} BOs`:m.reason])));
    const selected=data.comparison.map(k=>data.report.regions.find(r=>r.key===k));
    $('study-region-comparison').replaceChildren(table(['Região','BOs/dia','Δ diária¹','Concentração²'],selected.map(r=>{const scope=data.scopes.find(x=>x.key===r.key),b=node('button',scope.name);b.onclick=()=>{E.setDrawer(null);E.applyStudyScope(scope).catch(error=>{$('study-status').textContent=error.message;});};const name=node('div');name.append(b,node('small',`${scope.unit} · ${fmt(r.current.total)} BOs`));return [name,fmt(r.current.total/days,2),deltaText(r),metricText(r.spatial.overall)];})));
    $('study-comparison-note').textContent=`${data.automatic?'Comparação inicial com o território superior, que inclui a região. Salve regiões para personalizar. ':''}¹ Variação da média diária frente aos mesmos meses do ano anterior. ${data.plan.reason||('Referência: '+monthName(data.plan.months[0])+' — '+monthName(data.plan.months.at(-1))+'.')} ² Participação de BOs no topo, com k/N células. Curvas: BOs/dia em cada mês atual; não são taxas por morador.`;
    drawComparison(selected,data);
  }
  function drawComparison(rows,data){
    const svg=$('study-region-chart');svg.replaceChildren();$('study-chart-legend').replaceChildren();
    const values=rows.map(r=>r.current.monthly.map((n,i)=>n/C.periodDays(data.months[i],data.months[i]))),max=Math.max(1,...values.flat()),colors=['#efa454','#79a9d5','#b99ad2','#83b8a5'];
    const draw=(tag,attrs,text)=>{const n=document.createElementNS(svg.namespaceURI,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));if(text!==undefined)n.textContent=text;svg.append(n);return n;};
    for(let i=0;i<=4;i++){const y=220-i*46;draw('line',{x1:48,y1:y,x2:480,y2:y,stroke:'#343945'});draw('text',{x:41,y:y+3,'text-anchor':'end'},fmt(max*i/4,1));}
    rows.forEach((row,ri)=>{const points=values[ri].map((v,i)=>[data.months.length===1?264:48+i/(data.months.length-1)*432,220-v/max*184]);draw('polyline',{points:points.map(p=>p.join(',')).join(' '),fill:'none',stroke:colors[ri],'stroke-width':2});points.forEach((p,i)=>{const circle=draw('circle',{cx:p[0],cy:p[1],r:3,fill:colors[ri],tabindex:0});const t=document.createElementNS(svg.namespaceURI,'title');t.textContent=`${data.scopes.find(s=>s.key===row.key).name} · ${monthName(data.months[i])}: ${fmt(values[ri][i],2)} BOs/dia`;circle.append(t);});const label=node('span',data.scopes.find(s=>s.key===row.key).name),dot=node('i');dot.style.background=colors[ri];label.prepend(dot);$('study-chart-legend').append(label);});
    draw('text',{x:48,y:245},monthName(data.months[0]));draw('text',{x:480,y:245,'text-anchor':'end'},monthName(data.months.at(-1)));
  }
  function exportRows(){
    if(!result)return [];
    const d=result,out=[['secao','regiao','unidade','mes','categoria','metrica','valor','unidade_valor','inicio','fim','celula_m','fonte','versao_pontos']],version=SP_INCIDENTS.metadata.chunks[0].file.split('/')[1];
    const add=(scope,section,month,category,metric,value,unit)=>out.push([section,scope.name,scope.unit,month,category,metric,value??'',unit,d.months[0],d.months.at(-1),d.size,'SSP-SP; data/incidents/manifest.json',version]);
    for(const r of d.report.regions){const scope=d.scopes.find(s=>s.key===r.key),s=r.spatial;add(scope,'distribuicao','','','bos',r.current.total,'BOs');add(scope,'distribuicao','','','celulas_ocupadas',s.overall.occupied,'celulas');add(scope,'distribuicao','','','celulas_no_topo_incluindo_empates',s.overall.selected,'celulas');add(scope,'distribuicao','','','participacao_bos_topo',s.overall.share,'fracao');
      C.order.forEach(c=>{add(scope,'categoria','',C.labels[c],'bos',r.current.categories[c],'BOs');add(scope,'categoria','',C.labels[c],'celulas_ocupadas',s.byCategory[c].occupied,'celulas');add(scope,'categoria','',C.labels[c],'participacao_bos_topo',s.byCategory[c].share,'fracao');});
      s.monthly.forEach(m=>{add(scope,'persistencia',m.month,'','mes_elegivel',Number(m.eligible),'booleano');add(scope,'persistencia',m.month,'','corte_bos_topo',m.cutoff,'BOs');});add(scope,'persistencia','','','meses_elegiveis',s.eligibleMonths,'meses');add(scope,'persistencia','','','celulas_recorrentes',s.recurringCount,'celulas');
      s.recurring.forEach(cell=>add(scope,'celula_recorrente','',cell.x+','+cell.y,'meses_no_topo',cell.hot,'meses'));
      r.current.monthly.forEach((n,i)=>add(scope,'evolucao',d.months[i],'','media_diaria',n/C.periodDays(d.months[i],d.months[i]),'BOs/dia'));if(r.before)add(scope,'evolucao','','','bos_periodo_anterior',r.before.total,'BOs');
    }
    return out;
  }
  $('study-pin').onclick=()=>{const scope=E.currentStudyScope(),index=pins.findIndex(p=>p.key===scope.key);if(index>=0)pins.splice(index,1);else if(pins.length<4)pins.push(scope);publishPins();refreshPins();refresh(true);};
  $('study-size').onchange=()=>{settings.size=Number($('study-size').value);clearHighlight();refresh(true);};
  $('open-spatial-study').onclick=()=>{E.setDrawer('analysis-panel');E.setTab('study');};
  $('study-export').onclick = () => SPCsv.download('sp-estudo-espacial.csv', exportRows());
  window.addEventListener('sp:region-change',()=>{if(highlight&&highlight.studySignature!==E.regionSignature())clearHighlight();refresh();});
  window.addEventListener('sp:tab-change',()=>refresh(failed));window.addEventListener('sp:drawer-change',()=>refresh(failed));
  E.map.on('popupclose',e=>{if(highlight&&e.popup===highlight.getPopup())clearHighlight();});
  window.SPStudyUI={ready:()=>promise,data:()=>result,pins,restorePins,rows:exportRows,refresh};refreshPins();
})();
