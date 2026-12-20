/* Only explicit street selections query OSM. BO records stay in the browser. */
window.SPStreetData=function(options={}){
  const fetcher=options.fetch||window.fetch.bind(window),config=options.config||SP_STREET_CONFIG,cache=new Map();let lastRequest=0;
  const wait=(ms,signal)=>new Promise((resolve,reject)=>{if(signal?.aborted){reject(new DOMException('Canceled','AbortError'));return;}const abort=()=>{clearTimeout(timer);reject(new DOMException('Canceled','AbortError'));},timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);signal?.addEventListener('abort',abort,{once:true});});
  return {async resolve(lat,lon,signal,onProgress){
    if(signal?.aborted)throw new DOMException('Canceled','AbortError');
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat< -25.4||lat> -19.7||lon< -53.2||lon> -44)throw new Error('Selecione uma rua no estado de São Paulo.');
    const key=lat.toFixed(3)+','+lon.toFixed(3);if(cache.has(key)){const value=cache.get(key);cache.delete(key);cache.set(key,value);return value;}
    const query=`[out:json][timeout:18][maxsize:8388608];way(around:${config.queryRadius},${lat.toFixed(6)},${lon.toFixed(6)})["highway"]["name"]["highway"!~"^(footway|cycleway|path|steps|track)$"];out tags geom;`;
    const attempts=[...config.endpoints.map(endpoint=>({endpoint,method:'GET'})),{endpoint:config.endpoints[0],method:'POST'}],deadline=Date.now()+(config.totalTimeoutMs||45000);
    for(let attempt=0;attempt<attempts.length;attempt++){
      const {endpoint,method}=attempts[attempt];if(!endpoint||Date.now()>=deadline)break;
      await wait(Math.max(0,1100-(Date.now()-lastRequest)),signal);lastRequest=Date.now();
      if(Date.now()>=deadline)break;onProgress?.({attempt,provider:endpoint.name});
      const controller=new AbortController(),cancel=()=>controller.abort(),timer=setTimeout(cancel,Math.min(config.requestTimeoutMs||22000,deadline-Date.now()));signal?.addEventListener('abort',cancel,{once:true});
      try{
        const response=await fetcher(endpoint.url+(method==='GET'?(endpoint.url.includes('?')?'&':'?')+'data='+encodeURIComponent(query):''),{method,...(method==='POST'?{body:'data='+encodeURIComponent(query),headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'}}:{}),signal:controller.signal,credentials:'omit',referrerPolicy:'strict-origin-when-cross-origin'});
        if(!response.ok)throw new Error('Serviço cartográfico indisponível.');const text=await response.text();if(text.length>8000000)throw new Error('Consulta cartográfica muito extensa.');
        const result=JSON.parse(text);if(controller.signal.aborted)throw new DOMException('Canceled','AbortError');if(result.remark||!Array.isArray(result.elements)||result.elements.length>800)throw new Error('Resposta cartográfica incompleta.');
        const value={elements:result.elements,provider:endpoint.name,retrievedAt:new Date().toISOString()};cache.set(key,value);while(cache.size>24)cache.delete(cache.keys().next().value);return value;
      }catch(error){if(signal?.aborted)throw new DOMException('Canceled','AbortError');}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
    }
    throw new Error('O serviço de ruas está temporariamente indisponível. Tente novamente em alguns instantes.');
  },clear:()=>cache.clear()};
};
