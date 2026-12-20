/* Runs in a Blob worker too, so the local file version needs no server. */
window.SPPointWorker = function () {
  'use strict';
  const chunks = new Map();
  const spatial=typeof self.SPSpatialGrid==='function'?self.SPSpatialGrid():null;
  const heatmap=typeof self.SPHeatmap==='function'?self.SPHeatmap():null;
  const spatialStudy=typeof self.SPSpatialStudy==='function'?self.SPSpatialStudy():null;
  let natureSets = [];
  let categories = [], colors = [[157,168,184],[255,153,51],[255,57,72]], priorities=[0,4,5,3,2,1], cityCount=0;
  let natureGroups=[],natureCount=0;
  let selectionCache=null,revision=0,selectionBuilds=0,selectionHits=0;
  const calendarDays=new Map();
  function calendar(day) {
    if(!calendarDays.has(day)){const date=new Date(Date.UTC(2022,0,1)+day*86400000);calendarDays.set(day,[date.getUTCDay(),date.getUTCDate()-1,date.getUTCMonth()]);}
    return calendarDays.get(day);
  }

  function select(filter) {
    const key=JSON.stringify([filter,chunks.size && filter.months.map(month=>[month,chunks.get(month)?.revision||0])]);
    if(selectionCache?.key===key){selectionHits++;return {...selectionCache,hit:true};}
    const allowed=filter.nature<0?null:natureSets.map(set=>set.some(nature=>filter.natures.includes(nature)));
    const bairroIds=new Set(),categoryCounts=Array(colors.length).fill(0),monthly=[],groups=[];
    const cityCategories=Array.from({length:cityCount},()=>Array(colors.length).fill(0));
    let matched=0,sample=null,selectedBytes=0;
    for(const month of filter.months){
      const chunk=chunks.get(month),summary={month,count:0,categories:Array(colors.length).fill(0),loaded:!!chunk};monthly.push(summary);
      if(!chunk)continue;
      const indices=[];
      for(let i=0;i<chunk.length;i++){
        const offset=i*24,view=chunk.view,set=view.getUint16(offset+12,true),category=categories[set]||0,city=view.getUint16(offset+10,true);
        const matchesType=(!allowed||allowed[set])&&(filter.category==null||filter.category<0||category===filter.category);
        if(matchesType&&cityCategories[city])cityCategories[city][category]++;
        if(filter.city>=0&&city===filter.city)bairroIds.add(view.getUint32(offset+16,true));
        if(!accept(view,offset,filter,allowed))continue;
        indices.push(i);matched++;categoryCounts[category]++;summary.count++;summary.categories[category]++;
        if(!sample&&view.getUint32(offset+16,true)>0)sample={lat:view.getInt32(offset,true)/1e6,lon:view.getInt32(offset+4,true)/1e6,bairro:view.getUint32(offset+16,true)};
      }
      const selected=new Uint32Array(indices);selectedBytes+=selected.byteLength;
      groups.push({chunk,indices:selected});
    }
    selectionBuilds++;
    selectionCache={key,matched,categoryCounts,monthly,cityCategories,bairros:[...bairroIds],sample,groups,selectedBytes,hit:false};
    return selectionCache;
  }
  function onRing(x,y,ring) {
    let inside=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
      const a=ring[i],b=ring[j],cross=(x-a[0])*(b[1]-a[1])-(y-a[1])*(b[0]-a[0]);
      if(Math.abs(cross)<1e-11&&x>=Math.min(a[0],b[0])-1e-10&&x<=Math.max(a[0],b[0])+1e-10&&y>=Math.min(a[1],b[1])-1e-10&&y<=Math.max(a[1],b[1])+1e-10)return 2;
      if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
    }
    return inside?1:0;
  }
  function inNeighborhood(view,offset,feature) {
    if(!feature)return true;
    const x=view.getInt32(offset+4,true)/1e6,y=view.getInt32(offset,true)/1e6,b=feature.bbox;
    if(x<b[0]||x>b[2]||y<b[1]||y>b[3])return false;
    const geometry=feature.geometry,polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
    return polygons.some(rings=>{
      const exterior=onRing(x,y,rings[0]);if(!exterior)return false;if(exterior===2)return true;
      for(let i=1;i<rings.length;i++)if(onRing(x,y,rings[i]))return false;
      return true;
    });
  }
  function accept(view, offset, filter, allowed) {
    return (filter.city < 0 || view.getUint16(offset + 10, true) === filter.city) &&
      (filter.bairro < 0 || view.getUint32(offset + 16, true) === filter.bairro) &&
      (filter.district < 0 || view.getUint16(offset + 14, true) === filter.district) &&
      (filter.category == null || filter.category < 0 || (categories[view.getUint16(offset+12,true)]||0) === filter.category) &&
      (!allowed || allowed[view.getUint16(offset + 12, true)]) && inNeighborhood(view,offset,filter.neighborhood) && inStreet(view,offset,filter.street);
  }
  function inStreet(view,offset,street){
    if(!street)return true;
    if(!spatial||!Array.isArray(street.path)||street.path.length<2||!(street.radius>0))return false;
    const lat=view.getInt32(offset,true)/1e6,lon=view.getInt32(offset+4,true)/1e6,b=street.bbox;
    if(!b||lon<b[0]||lat<b[1]||lon>b[2]||lat>b[3])return false;
    const p=spatial.project(lat,lon),limit=street.radius**2;
    for(let i=1;i<street.path.length;i++){const a=street.path[i-1],c=street.path[i],dx=c[0]-a[0],dy=c[1]-a[1],length=dx*dx+dy*dy,t=length?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/length)):0;if((p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2<=limit+1e-6)return true;}
    return false;
  }
  function handle(message) {
    if(message.type==='geometry-test'){
      const buffer=new ArrayBuffer(24),view=new DataView(buffer);view.setInt32(0,Math.round(message.lat*1e6),true);view.setInt32(4,Math.round(message.lon*1e6),true);
      self.postMessage({type:'geometry-test',request:message.request,inside:inNeighborhood(view,0,message.feature)});return;
    }
    if (message.type === 'init') { natureSets = message.natureSets; categories = message.categories || []; colors = message.colors || colors; priorities=message.priorities||priorities;cityCount=message.cityCount||0;natureGroups=(message.natureGroups||natureSets).map(group=>[...new Set(group)]);natureCount=message.natureCount||0;return; }
    if (message.type === 'evict') {
      for (const month of message.months) {
        const removed=chunks.get(month);
        if(selectionCache?.groups.some(group=>group.chunk===removed))selectionCache=null;
        chunks.delete(month);
      }
      self.postMessage({type:'evict',request:message.request});return;
    }
    if (message.type === 'chunk') {
      const view = new DataView(message.buffer), length = view.byteLength / 24;
      const x = new Float32Array(length), y = new Float32Array(length);
      for (let i = 0; i < length; i++) {
        const lat = view.getInt32(i*24,true)/1e6, lon = view.getInt32(i*24+4,true)/1e6;
        x[i] = (lon+180)/360;
        y[i] = (1 - Math.log(Math.tan(Math.PI/4 + lat*Math.PI/360))/Math.PI)/2;
      }
      chunks.set(message.month,{ view, x, y, length, revision:++revision });
      self.postMessage({type:'loaded',request:message.request,month:message.month}); return;
    }
    if(message.type==='study'){
      if(!spatial||!spatialStudy||!(message.size>0)){self.postMessage({type:'study',request:message.request,error:'Módulo do estudo indisponível.'});return;}
      const specs=message.regions,base=specs[0].filter,allowed=base.nature<0?null:natureSets.map(set=>set.some(n=>base.natures.includes(n))),periods=[message.months,message.previousMonths||[]],missing=[];
      const summaries=specs.map(spec=>({key:spec.key,current:{total:0,categories:Array(colors.length).fill(0),monthly:Array(message.months.length).fill(0)},before:periods[1].length?{total:0,categories:Array(colors.length).fill(0),monthly:Array(periods[1].length).fill(0)}:null,cells:new Map()}));
      for(let period=0;period<periods.length;period++)for(let mi=0;mi<periods[period].length;mi++){
        const month=periods[period][mi],chunk=chunks.get(month);if(!chunk){missing.push(month);continue;}
        for(let i=0;i<chunk.length;i++){const offset=i*24,view=chunk.view,set=view.getUint16(offset+12,true),category=categories[set]||0;if((allowed&&!allowed[set])||(base.category>=0&&category!==base.category))continue;
          let coordinate=null;
          for(let si=0;si<specs.length;si++){if(!accept(view,offset,specs[si].filter,allowed))continue;const item=summaries[si],sum=period===0?item.current:item.before;sum.total++;sum.categories[category]++;sum.monthly[mi]++;
            if(period===0){if(!coordinate)coordinate=spatial.cell(view.getInt32(offset,true)/1e6,view.getInt32(offset+4,true)/1e6,message.size);const key=coordinate[0]+','+coordinate[1];let cell=item.cells.get(key);if(!cell){cell={x:coordinate[0],y:coordinate[1],count:0,categories:new Uint32Array(colors.length),months:new Uint32Array(message.months.length)};item.cells.set(key,cell);}cell.count++;cell.categories[category]++;cell.months[mi]++;}
          }
        }
      }
      self.postMessage({type:'study',request:message.request,size:message.size,missing,regions:summaries.map(item=>({key:item.key,current:item.current,before:item.before,spatial:spatialStudy.summarize([...item.cells.values()],message.months,colors.length)}))});return;
    }
    if(message.type==='profile'){
      const filter=message.filter,reference=message.reference,allowed=filter.nature<0?null:natureSets.map(set=>set.some(nature=>filter.natures.includes(nature)));
      const summary=()=>({total:0,categories:Array(colors.length).fill(0),natures:Array(natureCount).fill(0),monthly:[],missing:[],temporal:{weekday:Array(7).fill(0),day:Array(31).fill(0),month:Array(12).fill(0)},...(message.includeHourly?{hourly:{known:0,unknown:0,counts:Array(24).fill(0),byNature:Array(natureCount).fill(null)}}:{})});
      const region=summary(),parent=reference?summary():null;
      const add=(target,view,offset,month)=>{const set=view.getUint16(offset+12,true),category=categories[set]||0;target.total++;target.categories[category]++;month.count++;month.categories[category]++;for(const nature of natureGroups[set]||[])if(nature<target.natures.length)target.natures[nature]++;const [weekday,day,calendarMonth]=calendar(view.getUint16(offset+8,true));target.temporal.weekday[weekday]++;target.temporal.day[day]++;target.temporal.month[calendarMonth]++;
        if(target.hourly){const time=view.getUint16(offset+22,true),hour=time>0&&time<=1440?Math.floor((time-1)/60):-1;if(hour>=0){target.hourly.known++;target.hourly.counts[hour]++;}else target.hourly.unknown++;
          for(const nature of natureGroups[set]||[]){if(nature>=natureCount)continue;let item=target.hourly.byNature[nature];if(!item)item=target.hourly.byNature[nature]={known:0,unknown:0,counts:Array(24).fill(0),months:[]};if(hour<0)item.unknown++;else{item.known++;item.counts[hour]++;if(item.months.at(-1)!==month.month)item.months.push(month.month);}}
        }
      };
      for(const month of filter.months){
        const currentMonth={month,count:0,categories:Array(colors.length).fill(0)};region.monthly.push(currentMonth);
        const referenceMonth=parent?{month,count:0,categories:Array(colors.length).fill(0)}:null;if(parent)parent.monthly.push(referenceMonth);
        const chunk=chunks.get(month);if(!chunk){region.missing.push(month);if(parent)parent.missing.push(month);continue;}
        for(let i=0;i<chunk.length;i++){const offset=i*24,view=chunk.view;if(parent&&accept(view,offset,reference,allowed))add(parent,view,offset,referenceMonth);if(accept(view,offset,filter,allowed))add(region,view,offset,currentMonth);}
      }
      self.postMessage({type:'profile',request:message.request,region,reference:parent});return;
    }
    if(message.type==='heat-pick'){
      const filter=message.filter,allowed=filter.nature<0?null:natureSets.map(set=>set.some(n=>filter.natures.includes(n))),counts=Array(colors.length).fill(0),rad=Math.PI/180,R=6371007.1809;
      let count=0;const missing=[];
      for(const month of filter.months){const chunk=chunks.get(month);if(!chunk){missing.push(month);continue;}for(let i=0;i<chunk.length;i++){const offset=i*24,view=chunk.view;if(!accept(view,offset,filter,allowed))continue;const lat=view.getInt32(offset,true)/1e6,lon=view.getInt32(offset+4,true)/1e6;if(Math.abs(lat-message.lat)>message.radius/110000||Math.abs(lon-message.lon)>message.radius/97000)continue;const p=(lat-message.lat)*rad,q=(lon-message.lon)*rad,a=Math.sin(p/2)**2+Math.cos(lat*rad)*Math.cos(message.lat*rad)*Math.sin(q/2)**2;if(2*R*Math.asin(Math.sqrt(Math.min(1,a)))<=message.radius){count++;counts[categories[view.getUint16(offset+12,true)]||0]++;}}}
      self.postMessage({type:'heat-pick',request:message.request,signature:message.signature,lat:message.lat,lon:message.lon,radius:message.radius,count,categories:counts,missing});return;
    }
    if(message.type==='ranking'){
      const filter={...message.filter,city:-1,bairro:-1,district:-1,neighborhood:null},allowed=filter.nature<0?null:natureSets.map(set=>set.some(n=>filter.natures.includes(n))),groups=new Map(),missing=[];
      let total=0;
      for(const month of filter.months){const chunk=chunks.get(month);if(!chunk){missing.push(month);continue;}
        for(let i=0;i<chunk.length;i++){const offset=i*24,view=chunk.view;if(!accept(view,offset,filter,allowed))continue;
          const city=view.getUint16(offset+10,true),bairro=view.getUint32(offset+16,true),key=city+':'+bairro,category=categories[view.getUint16(offset+12,true)]||0;
          const lat=view.getInt32(offset,true)/1e6,lon=view.getInt32(offset+4,true)/1e6;
          let row=groups.get(key);if(!row){row={city,bairro,count:0,categories:Array(colors.length).fill(0),bbox:[lon,lat,lon,lat]};groups.set(key,row);}row.count++;row.categories[category]++;row.bbox[0]=Math.min(row.bbox[0],lon);row.bbox[1]=Math.min(row.bbox[1],lat);row.bbox[2]=Math.max(row.bbox[2],lon);row.bbox[3]=Math.max(row.bbox[3],lat);total++;
        }
      }
      self.postMessage({type:'ranking',request:message.request,rows:[...groups.values()],total,missing});return;
    }
    if (message.type !== 'render' && message.type !== 'pick') return;
    const { filter, projection } = message;
    const grid=message.type==='render'&&message.grid&&spatial?{size:message.grid.size,bbox:message.grid.bbox,blocked:!!message.grid.blocked,cells:[],total:0}:null;
    const heat=message.type==='render'&&message.heat&&heatmap&&!message.heat.blocked?heatmap.create(projection.width,projection.height,message.heat.radiusPx):null;
    const buckets=grid&&!grid.blocked?new Map():null;
    const selection=select(filter);
    const {matched,categoryCounts,monthly,cityCategories,sample}=selection;
    let onScreen=0, nearest=null, distance=Infinity, coincident=0;
    const width=Math.round(projection.width*projection.ratio), height=Math.round(projection.height*projection.ratio);
    const pixels = message.type === 'render'&&message.drawPoints!==false ? new Uint8ClampedArray(width*height*4) : null;
    const radius=projection.zoom>=14 ? 3 : projection.zoom>=11 ? 2 : 1;
    const stencil=[];
    for(let y=-radius;y<=radius;y++) for(let x=-radius;x<=radius;x++) if(x*x+y*y<=radius*radius) stencil.push([x,y]);
    for(const {chunk,indices} of selection.groups) {
      for(const i of indices) {
        const offset=i*24, view=chunk.view;
        const category=categories[view.getUint16(offset+12,true)]||0;
        if(buckets){const lat=view.getInt32(offset,true)/1e6,lon=view.getInt32(offset+4,true)/1e6;if(spatial.candidate(lat,lon,grid.size,grid.bbox)){const [gx,gy]=spatial.cell(lat,lon,grid.size),key=gx+','+gy;let bucket=buckets.get(key);if(!bucket){bucket={x:gx,y:gy,count:0,categories:Array(colors.length).fill(0)};buckets.set(key,bucket);}bucket.count++;bucket.categories[category]++;}}
        const x=chunk.x[i]*projection.scale-projection.left, y=chunk.y[i]*projection.scale-projection.top;
        if(heat)heat.add(x,y);
        if(x<-5||y<-5||x>projection.width+5||y>projection.height+5)continue;
        onScreen++;
        if(message.type==='pick') {
          const squared=(x-message.x)**2+(y-message.y)**2;
          if(squared<36)coincident++;
          if(squared<distance && squared<64) {
            distance=squared;
            nearest={ lat:view.getInt32(offset,true)/1e6,lon:view.getInt32(offset+4,true)/1e6,day:view.getUint16(offset+8,true),city:view.getUint16(offset+10,true),natureSet:view.getUint16(offset+12,true),district:view.getUint16(offset+14,true),bairro:view.getUint32(offset+16,true),category:categories[view.getUint16(offset+12,true)]||0 };
          }
          continue;
        }
        if(!pixels)continue;
        const px=Math.round(x*projection.ratio),py=Math.round(y*projection.ratio);
        const color=colors[category], alpha=170+(priorities[category]||0)*14;
        for(const [dx,dy] of stencil) {
          const sx=px+Math.round(dx*projection.ratio),sy=py+Math.round(dy*projection.ratio);
          if(sx<0||sy<0||sx>=width||sy>=height)continue;
          const index=(sy*width+sx)*4;
          // Preserve lethal points over property/other points at coincident pixels.
          if(alpha>=pixels[index+3]){pixels[index]=color[0];pixels[index+1]=color[1];pixels[index+2]=color[2];pixels[index+3]=alpha;}
        }
      }
    }
    if(message.type==='pick') { self.postMessage({type:'pick',request:message.request,point:nearest,nearby:coincident});return; }
    if(buckets){for(const bucket of buckets.values())if(spatial.intersects(bucket.x,bucket.y,grid.size,grid.bbox)){grid.cells.push(bucket);grid.total+=bucket.count;}}
    const heatFrame=heat?{...heat.render(),radiusMeters:message.heat.radiusMeters}:message.heat?{blocked:true,reason:message.heat.reason}:null,transfers=[];
    if(pixels)transfers.push(pixels.buffer);if(heatFrame?.pixels)transfers.push(heatFrame.pixels);
    const performance={selectionBuilds,selectionHits,selectionCacheHit:selection.hit,selectedBytes:selection.selectedBytes,decodedBytes:[...chunks.values()].reduce((sum,chunk)=>sum+chunk.length*32,0)};
    self.postMessage({type:'render',request:message.request,signature:message.signature,width,height,pixels:pixels?.buffer||null,matched,onScreen,bairros:selection.bairros,sample,categoryCounts,monthly,cityCategories,grid,heat:heatFrame,performance},transfers);
  }
  self.onmessage = event => {
    try { handle(event.data); }
    catch (error) { self.postMessage({type:'error',operation:event.data.type,request:event.data.request,error:error.message||String(error)}); }
  };
};
