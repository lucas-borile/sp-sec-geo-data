/* Regional profile orchestration and presentation. */
window.SPProfilePanel = function (options) {
  'use strict';
  const {$, node, fmt, state, uiState, cities, months, regionSignature, pointFilter, regionName, monthText, updateAnalysisReference, incidentLoader, loadMonth, workerClient, crime, profileLabels} = options;
  let profileKey=null,profileToken=0,profileData=null,profileFailed=false,profilePending=false,profilePromise=Promise.resolve();
  const settings=SPState.create('profile',{group:'weekday'}).value;
  function askProfile(filter, reference) { return workerClient.request('profile', {filter, reference}); }
  function refreshProfile(force=false){
    if(uiState.drawer!=='analysis-panel'||uiState.tab!=='profile')return;
    const key=regionSignature();if(!force&&key===profileKey&&(profilePending||profileData?.signature===key||profileFailed))return;
    profileKey=key;profileFailed=false;profilePending=true;profileData=null;const token=++profileToken;
    const filter=pointFilter(),plan=SPRegionProfile.previousYear(filter.months,months),name=regionName();
    const local=!!state.area||state.bairro>=0;
    const reference=state.city?{...filter,city:local?state.cityIndex:-1,bairro:-1,district:-1,neighborhood:null}:null;
    const referenceName=state.city?(local?cities.get(state.city).name:'Estado de São Paulo'):null;
    $('profile-view').setAttribute('aria-busy','true');$('profile-content').hidden=true;$('profile-status').textContent=plan.months.length?'Calculando o perfil e carregando os mesmos meses do ano anterior…':'Calculando o perfil da região…';updateAnalysisReference();
    profilePromise=(async()=>{
      const release=incidentLoader.retain([...filter.months,...plan.months]);
      try {
      const queue=[...new Set([...filter.months,...plan.months])];
      await Promise.all(Array.from({length:3},async()=>{while(queue.length){if(token!==profileToken)return;await loadMonth(queue.shift());}}));
      if(token!==profileToken||regionSignature()!==key)return;
      const current=await askProfile(filter,reference);
      const before=plan.months.length?await askProfile({...filter,months:plan.months},null):null;
      if(token!==profileToken||regionSignature()!==key)return;
      if(current.region.missing.length||current.reference?.missing.length||before?.region.missing.length)throw new Error('Perfil incompleto: há meses indisponíveis.');
      profileData={signature:key,name,filter,referenceName,local,plan,current:current.region,reference:current.reference,before:before?.region||null};
      renderProfile(profileData);$('profile-view').setAttribute('aria-busy','false');$('profile-status').textContent='';$('profile-content').hidden=false;
      } finally { release(); }
    })();
    profilePromise.then(()=>{if(token===profileToken)profilePending=false;},error=>{if(token===profileToken){profilePending=false;if(regionSignature()===key){profileFailed=true;$('profile-view').setAttribute('aria-busy','false');$('profile-status').textContent=error.message;$('profile-content').hidden=true;}}});
  }
  function renderProfile(data){
    renderCalendar(data);
    const P=SPRegionProfile,current=data.current,parent=data.reference,before=data.before,total=current.total;
    const start=data.filter.months[0],end=data.filter.months.at(-1),days=crime.periodDays(start,end);
    const filtered=data.filter.category>=0||data.filter.nature>=0;
    $('profile-title').textContent=data.name;
    $('profile-period').textContent=`${monthText(start)} — ${monthText(end)} · ${fmt(total)} BOs localizados${filtered?' · filtros de crime ativos':''}`;
    const dominant=crime.order.filter(c=>current.categories[c]>0).sort((a,b)=>current.categories[b]-current.categories[a]);
    const first=dominant[0],tied=dominant.filter(c=>current.categories[c]===current.categories[first]);
    $('profile-summary').textContent=!total?'Nenhum BO localizado neste recorte e período.':tied.length>1?`Maiores participações: ${tied.map(c=>crime.labels[c].toLowerCase()).join(' e ')} · ${fmt(current.categories[first]/total*100,1)}% cada.`:`${crime.labels[first]}: ${fmt(current.categories[first])} BOs · ${fmt(current.categories[first]/total*100,1)}% · ${current.categories[first]/total>=.5?'categoria predominante':'maior participação'}.`;
    const caution=[];if(total<30)caution.push('Poucos registros: o perfil é sensível a pequenas mudanças.');if(filtered)caution.push('O perfil considera apenas BOs que atendem aos filtros de crime.');
    $('profile-caution').hidden=!caution.length;$('profile-caution').textContent=caution.join(' ');
    const ranking=P.natureRanking(current.natures,profileLabels,total,parent?.natures,parent?.total),list=$('profile-natures');list.replaceChildren();
    if(!ranking.length)list.append(node('p','Sem naturezas registradas no filtro.'));
    ranking.slice(0,5).forEach((row,index)=>{const item=node('div'),heading=node('div'),label=node('span',`${index+1}. ${row.name}`),value=node('strong',`${fmt(row.count)} · ${fmt(row.share*100,1)}%`);heading.append(label,value);item.append(heading);if(before)item.append(node('small',`${fmt(before.natures[row.index])} BOs no período anterior equivalente`));list.append(item);});
    const refRows=$('profile-reference-rows');refRows.replaceChildren();
    $('profile-reference-title').textContent=parent?'Participação na região e na referência':'Comparação territorial';
    $('profile-reference-note').textContent=parent?`Referência: ${data.referenceName}, incluindo a região selecionada · mesmo período e filtros. Relação = participação local ÷ participação na referência.`:'O estado é o recorte mais amplo desta base; não há uma referência superior para comparar.';
    if(parent){
      const table=node('table'),head=node('tr');['Categoria','Região',data.local?'Cidade':'Estado','Relação'].forEach(t=>head.append(node('th',t)));table.append(head);
      crime.order.forEach(c=>{const tr=node('tr'),localShare=P.share(current.categories[c],total),referenceShare=P.share(parent.categories[c],parent.total),ratio=P.concentration(current.categories[c],total,parent.categories[c],parent.total);tr.append(node('td',crime.labels[c]),node('td',localShare===null?'—':fmt(localShare*100,1)+'%'),node('td',referenceShare===null?'—':fmt(referenceShare*100,1)+'%'),node('td',ratio===null?'—':fmt(ratio,2)+'×'));table.append(tr);});refRows.append(table);
    }
    const distinct=parent&&total>=30?ranking.filter(r=>r.count>=5&&r.referenceCount>=20&&r.ratio>1).sort((a,b)=>b.ratio-a.ratio||b.count-a.count)[0]:null;
    $('profile-specialization').textContent=distinct?`${distinct.name}: ${fmt(distinct.share*100,1)}% dos BOs locais, contra ${fmt(distinct.referenceShare*100,1)}% em ${data.referenceName} (${fmt(distinct.ratio,2)}× a participação). Isso não é uma razão de risco.`:parent?(total<30?'Destaques relativos não são destacados automaticamente com menos de 30 BOs.':'Sem destaque automático com participação maior e pelo menos 5 BOs locais e 20 na referência.') : '';
    const evolution=$('profile-evolution'),chart=$('profile-evolution-chart');evolution.replaceChildren();chart.replaceChildren();
    if(before){
      const oldStart=data.plan.months[0],oldEnd=data.plan.months.at(-1),oldDays=crime.periodDays(oldStart,oldEnd),delta=P.dailyChange(total,days,before.total,oldDays);
      const headline=delta.status==='new'?'Base anterior zero: variação percentual indisponível.':delta.status==='stable'?'Sem variação na média diária.':`Média diária ${delta.status==='up'?'aumentou':'diminuiu'} ${fmt(Math.abs(delta.percent),1)}%.`;
      evolution.append(node('strong',headline),node('p',`${fmt(total)} BOs agora (${fmt(delta.current,2)}/dia) · ${fmt(before.total)} antes (${fmt(delta.previous,2)}/dia). Diferença: ${delta.delta>0?'+':''}${fmt(delta.delta)} BOs.`));
      const max=Math.max(1,...current.monthly.map(m=>m.count),...before.monthly.map(m=>m.count));
      current.monthly.forEach((month,index)=>{const group=node('div'),now=node('span'),old=node('span');now.className='current';old.className='previous';now.style.height=Math.max(1,month.count/max*100)+'%';old.style.height=Math.max(1,before.monthly[index].count/max*100)+'%';group.title=`${monthText(month.month)}: ${fmt(month.count)} BOs; ${monthText(before.monthly[index].month)}: ${fmt(before.monthly[index].count)} BOs`;group.setAttribute('aria-label',group.title);group.tabIndex=0;group.append(old,now);chart.append(group);});
      $('profile-evolution-note').textContent=`Barras: anterior em cinza, atual em laranja. Comparação com ${monthText(oldStart)} — ${monthText(oldEnd)}; ${days} dias atuais e ${oldDays} anteriores. A variação usa médias diárias; as barras mostram contagens.`;
    }else{evolution.append(node('p',data.plan.reason));$('profile-evolution-note').textContent='Não substituímos histórico ausente por zero e não comparamos janelas sobrepostas.';}
    const peak=current.monthly.filter(m=>m.count>0).sort((a,b)=>b.count/crime.periodDays(b.month,b.month)-a.count/crime.periodDays(a.month,a.month))[0];
    if(peak)evolution.append(node('p',`Maior frequência diária dentro da janela: ${monthText(peak.month)} · ${fmt(peak.count/crime.periodDays(peak.month,peak.month),2)} BOs/dia. Um pico isolado não demonstra sazonalidade.`));
  }

  function renderCalendar(data) {
    if(!data?.current.temporal)return;
    const group=settings.group,exposure=SPTemporal.exposure(data.filter.months);
    const rows=SPTemporal.distribution(data.current.temporal[group],exposure[group]);
    const labels=group==='weekday'?['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']:group==='day'?Array.from({length:31},(_,i)=>String(i+1)):['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
    const order=group==='weekday'?[1,2,3,4,5,6,0]:rows.map(row=>row.bucket),maximum=Math.max(0.001,...rows.map(row=>row.rate||0)),chart=$('profile-calendar-chart');chart.replaceChildren();
    for(const index of order){const row=rows[index],bar=node('div'),fill=node('i'),label=node('span',group==='day'&&index%5!==0&&index!==30?'':labels[index]);bar.className='calendar-bar';bar.tabIndex=0;bar.title=row.rate===null?`${labels[index]}: sem dias elegíveis`:`${labels[index]}: ${fmt(row.count)} BOs / ${row.days} dias elegíveis = ${fmt(row.rate,2)} BOs/dia`;bar.setAttribute('aria-label',bar.title);fill.style.height=(row.rate===null?0:row.rate/maximum*100)+'%';bar.append(fill,label);chart.append(bar);}
    const peak=rows.filter(row=>row.rate!==null&&row.count>0).sort((a,b)=>b.rate-a.rate)[0];
    $('profile-calendar-note').textContent=peak?`${labels[peak.bucket]}: maior média observada (${fmt(peak.rate,2)} BOs/dia elegível). Barras ajustadas à quantidade real de dias no período, incluindo anos bissextos.`:'Nenhum registro no recorte. Dias ausentes do período não entram como zero na média.';
  }
  $('profile-calendar-group').onchange=()=>{settings.group=$('profile-calendar-group').value;renderCalendar(profileData);};
  return {refresh:refreshProfile,data:()=>profileData,ready:()=>profilePromise,failed:()=>profileFailed};
};
