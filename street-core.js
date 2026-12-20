/* Short road segments and descriptive historical patterns; no risk prediction. */
window.SPStreetCore=(()=>{
  'use strict';
  const spatial=SPSpatialGrid(),fold=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  function nearest(path,point){let best=null,along=0;for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],dx=b[0]-a[0],dy=b[1]-a[1],length=distance(a,b);if(!length)continue;const t=Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/(length*length))),p=[a[0]+t*dx,a[1]+t*dy],d=distance(p,point);if(!best||d<best.distance)best={distance:d,along:along+t*length,point:p};along+=length;}return best;}
  function length(path){return path.slice(1).reduce((sum,p,i)=>sum+distance(path[i],p),0);}
  function clip(path,start,end){const result=[];let offset=0;for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],size=distance(a,b),next=offset+size;if(size&&next>=start&&offset<=end){const from=Math.max(0,(start-offset)/size),to=Math.min(1,(end-offset)/size);if(from<=to){const first=[a[0]+from*(b[0]-a[0]),a[1]+from*(b[1]-a[1])],last=[a[0]+to*(b[0]-a[0]),a[1]+to*(b[1]-a[1])];if(!result.length||distance(result.at(-1),first)>.01)result.push(first);if(distance(result.at(-1),last)>.01)result.push(last);}}offset=next;}return result;}
  function select(elements,lat,lon,options={}){
    if(!Number.isFinite(lat)||!Number.isFinite(lon))throw new Error('Coordenada inválida.');
    const radius=options.radius||40,half=(options.length||500)/2,point=spatial.project(lat,lon);
    const ways=elements.filter(item=>item.type==='way'&&item.tags?.name&&item.tags.highway&&!['footway','cycleway','path','steps','track'].includes(item.tags.highway)&&Array.isArray(item.geometry)&&item.geometry.length>=2&&item.geometry.length<=10000).map(item=>({id:String(item.id),name:String(item.tags.name).slice(0,180),path:item.geometry.filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)).map(p=>spatial.project(p.lat,p.lon))})).filter(item=>item.path.length>=2);
    let chosen=null,hit=null;for(const way of ways){const candidate=nearest(way.path,point);if(candidate&&(!hit||candidate.distance<hit.distance)){chosen=way;hit=candidate;}}
    if(!chosen||hit.distance>(options.maxDistance||65))throw new Error('Nenhuma rua nomeada encontrada perto desse ponto. Clique mais próximo do eixo da via.');
    let path=chosen.path.map(p=>[...p]),center=hit.along;const used=new Set([chosen.id]);
    function extend(left){for(let count=0;count<80&&(left?center:length(path)-center)<half;count++){
      const edge=left?path[0]:path.at(-1),previous=left?path[1]:path.at(-2),direction=[edge[0]-previous[0],edge[1]-previous[1]];let best=null;
      for(const candidate of ways){if(used.has(candidate.id)||fold(candidate.name)!==fold(chosen.name))continue;for(const reverse of [false,true]){const line=reverse?[...candidate.path].reverse():candidate.path;if(distance(edge,line[0])>1.5)continue;const next=line.find(p=>distance(edge,p)>1);if(!next)continue;const dx=next[0]-edge[0],dy=next[1]-edge[1],score=(direction[0]*dx+direction[1]*dy)/(Math.hypot(...direction)*Math.hypot(dx,dy));if(!best||score>best.score)best={candidate,line,score};}}
      if(!best)break;used.add(best.candidate.id);const added=best.line.slice(1);if(left){const before=length(path);path=[...added.reverse(),...path];center+=length(path)-before;}else path.push(...added);
    }}
    extend(true);extend(false);path=clip(path,Math.max(0,center-half),Math.min(length(path),center+half));
    if(path.length<2||length(path)<2)throw new Error('Trecho muito curto para análise.');
    const xs=path.map(p=>p[0]),ys=path.map(p=>p[1]),corners=[[Math.min(...xs)-radius,Math.min(...ys)-radius],[Math.max(...xs)+radius,Math.min(...ys)-radius],[Math.max(...xs)+radius,Math.max(...ys)+radius],[Math.min(...xs)-radius,Math.max(...ys)+radius]].map(p=>spatial.unproject(...p));
    return {name:chosen.name,wayId:chosen.id,wayIds:[...used],length:length(path),radius,coordinates:path.map(p=>spatial.unproject(...p)),geo:{path,radius,bbox:[Math.min(...corners.map(p=>p[1])),Math.min(...corners.map(p=>p[0])),Math.max(...corners.map(p=>p[1])),Math.max(...corners.map(p=>p[0]))]}};
  }
  function peak(hourly,total){
    if(!hourly||!hourly.known)return null;
    const windows=hourly.counts.map((count,start)=>({start,end:(start+2)%24,count:count+hourly.counts[(start+1)%24]})).sort((a,b)=>b.count-a.count||a.start-b.start),best=windows[0];
    const ties=windows.filter(item=>item.count===best.count).length;
    return !best.count||ties===24?null:{...best,known:hourly.known,share:best.count/hourly.known,ties};
  }
  function hourlyProfile(hourly,total){
    const known=hourly?.known||0,coverage=total?known/total:0;
    return {total,known,unknown:total-known,coverage,counts:hourly?.counts||Array(24).fill(0),window:peak(hourly,total),smallSample:known>0&&known<20,lowCoverage:known>0&&coverage<.6};
  }
  function insights(current,before,months,previousMonths,labels){
    const natures=SPRegionProfile.natureRanking(current.natures,labels,current.total,null,null),top=natures[0]||null;
    const hourly=top?current.hourly?.byNature[top.index]:null,window=peak(hourly,top?.count||0);
    const exposure=SPTemporal.exposure(months),weekdays=SPTemporal.distribution(current.temporal.weekday,exposure.weekday).filter(row=>row.count>0&&row.rate!==null).sort((a,b)=>b.rate-a.rate||a.bucket-b.bucket);
    const days=list=>list.reduce((sum,month)=>sum+SPCrimeCategories.periodDays(month,month),0);
    return {natures,top,window,weekday:current.total>=20?weekdays[0]||null:null,change:before&&previousMonths.length?SPRegionProfile.dailyChange(current.total,days(months),before.total,days(previousMonths)):null};
  }
  return {select,nearest,clip,length,peak,hourlyProfile,insights};
})();
