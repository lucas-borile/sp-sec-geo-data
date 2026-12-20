/* Synthetic geometry/clock fixtures plus a real-data street-corridor integration. */
window.SPStreetTests=async function({assert,waitFor,settle,spatial,savedQuery}){
  const E=SPExplorer,core=SPStreetCore,origin=spatial.project(-23.967,-46.333),coordinate=(x,y)=>{const p=spatial.unproject(origin[0]+x,origin[1]+y);return {lat:p[0],lon:p[1]};};
  const way=(id,name,points)=>({type:'way',id,tags:{name,highway:'residential'},geometry:points.map(([x,y])=>coordinate(x,y))});
  const elements=[way(1,'Rua de teste',[[-300,0],[0,0]]),way(2,'Rua de teste',[[0,0],[300,0]]),way(3,'Rua paralela',[[-300,10],[300,10]])],click=coordinate(0,-2),street=core.select(elements,click.lat,click.lon);
  assert('Rua usa o eixo mais próximo, une trechos homônimos e limita a extensão',street.name==='Rua de teste'&&Math.abs(street.length-500)<.01&&street.wayIds.length===2&&street.radius===40);
  let distantRejected=false;try{const p=coordinate(0,200);core.select(elements,p.lat,p.lon);}catch{distantRejected=true;}
  assert('Clique longe de um eixo real não recebe nome de rua inventado',distantRejected);
  const hourly={known:20,unknown:0,months:['2025-01','2025-02','2025-03'],counts:Array(24).fill(0)};hourly.counts[16]=12;hourly.counts[17]=8;
  assert('Faixa de duas horas vem da distribuição observada, sem índice de risco',core.peak(hourly,20)?.start===16&&core.peak(hourly,20)?.end===18&&core.peak(hourly,20)?.share===1);
  const sparse={known:3,counts:Array(24).fill(0),months:['2025-01']};sparse.counts[16]=2;sparse.counts[17]=1;const sparseProfile=core.hourlyProfile(sparse,10);
  assert('Um único mês e amostra pequena continuam disponíveis para descrição horária',sparseProfile.window.start===16&&sparseProfile.window.count===3&&sparseProfile.smallSample&&sparseProfile.lowCoverage&&sparseProfile.unknown===7);
  const noTime=core.hourlyProfile(null,10);assert('Ausência real de horários é distinta de uma amostra pequena',noTime.known===0&&noTime.unknown===10&&noTime.window===null&&!noTime.smallSample);
  const uniform={known:24,counts:Array(24).fill(1)};assert('Distribuição uniforme não inventa uma faixa predominante',core.peak(uniform,24)===null&&core.hourlyProfile(uniform,24).counts.length===24);
  const overnight={...hourly,counts:Array(24).fill(0)};overnight.counts[23]=12;overnight.counts[0]=8;assert('Faixa horária atravessa meia-noite sem deslocar o fuso',core.peak(overnight,20).start===23&&core.peak(overnight,20).end===1);
  const fixture=await new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(new Blob([`self.SPSpatialGrid=${SPSpatialGrid.toString()};(${SPPointWorker.toString()})();`],{type:'text/javascript'})),worker=new Worker(url);URL.revokeObjectURL(url);
    const timer=setTimeout(()=>{worker.terminate();reject(new Error('Street worker fixture timed out'));},5000);
    worker.onerror=error=>{clearTimeout(timer);worker.terminate();reject(new Error(error.message));};
    worker.onmessage=event=>{if(event.data.type==='loaded')worker.postMessage({type:'profile',request:9,filter:{city:-1,bairro:-1,district:-1,category:-1,nature:-1,months:['2025-01'],street:street.geo},reference:null,includeHourly:true});else if(event.data.type==='profile'){clearTimeout(timer);worker.terminate();resolve(event.data.region);}};
    worker.postMessage({type:'init',natureSets:[[0],[1]],natureGroups:[[0],[1]],natureCount:2,categories:[1,2],cityCount:1});
    const points=[[0,0,991,0],[100,20,1051,0],[100,60,721,0],[300,0,721,0],[0,0,0,1],[0,15,1,0]],buffer=new ArrayBuffer(points.length*24),view=new DataView(buffer),day=(Date.UTC(2025,0,2)-Date.UTC(2022,0,1))/86400000;
    points.forEach(([x,y,time,nature],index)=>{const p=coordinate(x,y),offset=index*24;view.setInt32(offset,Math.round(p.lat*1e6),true);view.setInt32(offset+4,Math.round(p.lon*1e6),true);view.setUint16(offset+8,day,true);view.setUint16(offset+12,nature,true);view.setUint16(offset+22,time,true);});
    worker.postMessage({type:'chunk',month:'2025-01',buffer},[buffer]);
  });
  assert('Corredor filtra por distância da linha e exclui pontos fora e além das pontas',fixture.total===4&&fixture.categories[1]===3&&fixture.categories[2]===1);
  assert('Hora desconhecida fica separada da meia-noite real no worker',fixture.hourly.known===3&&fixture.hourly.unknown===1&&fixture.hourly.counts[0]===1&&fixture.hourly.counts[16]===1&&fixture.hourly.counts[17]===1&&fixture.hourly.counts.reduce((a,b)=>a+b,0)===3);
  let queries=0;const service=SPStreetData({config:{queryRadius:350,endpoints:[{name:'fixture',url:'https://fixture.invalid/'}]},fetch:async()=>{queries++;return {ok:true,text:async()=>JSON.stringify({elements})};}});
  await service.resolve(click.lat,click.lon);await service.resolve(click.lat,click.lon);assert('Repetir a seleção reutiliza cartografia em cache sem consultar BOs fora do navegador',queries===1);
  const attempts=[];const recovery=SPStreetData({config:{queryRadius:350,endpoints:[{name:'first',url:'https://first.invalid/'},{name:'second',url:'https://second.invalid/'}]},fetch:async(url,request)=>{attempts.push({url,method:request.method});return {ok:true,text:async()=>attempts.length<3?'<html>Backend unavailable</html>':JSON.stringify({elements})};}});
  const recovered=await recovery.resolve(click.lat,click.lon);assert('Erro XML do provedor não vira rua vazia e permite recuperação com outro transporte',recovered.elements.length===elements.length&&attempts.length===3&&attempts[0].method==='GET'&&attempts[1].url.startsWith('https://second.invalid/')&&attempts[2].method==='POST');
  const canceled=new AbortController();canceled.abort();let canceledQuery=false;try{await recovery.resolve(click.lat,click.lon,canceled.signal);}catch(error){canceledQuery=error.name==='AbortError';}assert('Consulta cancelada não inicia requisição nem reutiliza resultado antigo',canceledQuery&&attempts.length===3);
  await waitFor(()=>!!window.SPStreetUI,'ferramenta de rua');const UI=SPStreetUI,sample=E.result().sample,sampleXY=spatial.project(sample.lat,sample.lon),point=spatial.unproject(...sampleXY);
  const line=[[-250,0],[250,0]].map(([x,y])=>{const p=spatial.unproject(sampleXY[0]+x,sampleXY[1]+y);return {lat:p[0],lon:p[1]};}),local=[{type:'way',id:123,name:'fixture',tags:{name:'Rua de teste · geometria sintética',highway:'residential'},geometry:line}];
  {E.map.setView(point,17,{animate:false});await settle();UI.setActive(true);const success=await UI.inspectGeometry(L.latLng(point),local),data=UI.data();
    assert('Clique em trecho produz perfil com BOs reais e cobre horários sem transformar frequência em risco',success&&data.current.total>0&&data.current.hourly.known+data.current.hourly.unknown===data.current.total&&document.querySelector('.street-profile').textContent.includes('não previsão'));
    const hourlySelect=document.querySelector('.street-hourly select');assert('Perfil horário começa com todos os crimes e exibe a cobertura do próprio recorte',hourlySelect.value==='all'&&document.querySelector('.street-hourly').textContent.includes(`${data.current.hourly.known.toLocaleString('pt-BR')} de ${data.current.total.toLocaleString('pt-BR')} BOs com horário`)&&(!data.current.hourly.known||document.querySelectorAll('.street-hour-chart [data-hour]').length===24));
    const nature=core.insights(data.current,null,data.months,[],SP_INCIDENTS.natures).natures[0];hourlySelect.value=String(nature.index);hourlySelect.onchange();const natureKnown=data.current.hourly.byNature[nature.index]?.known||0;
    assert('Trocar o crime recalcula contagens e denominador sem misturar cobertura geral',document.querySelector('.street-hourly').textContent.includes(`${nature.name}: ${natureKnown.toLocaleString('pt-BR')} de ${nature.count.toLocaleString('pt-BR')} BOs com horário`));
    E.municipalityLayers.get('3548500').openTooltip();assert('Mover o cursor por uma cidade não fecha a análise de rua',UI.data()===data&&!!document.querySelector('.street-profile')&&!E.municipalityLayers.get('3548500').isTooltipOpen());
    const previous=UI.data();E.setPeriod(E.availableMonths.indexOf('2025-03'),E.availableMonths.indexOf('2025-04'));await settle();assert('Alterar período fecha o card de rua antigo',UI.data()===null&&!document.querySelector('.street-profile'));
    const again=await UI.inspectGeometry(L.latLng(point),local);assert('Nova análise do trecho respeita a janela selecionada',again&&UI.data().months.join(',')==='2025-03,2025-04'&&UI.data().current.total<=previous.current.total);
    UI.setActive(false);assert('Desativar análise da rua remove seu card e seleção',!UI.active()&&UI.data()===null&&!document.querySelector('.street-profile'));
  }
  await SPQuery.restore(savedQuery);await settle();
};
