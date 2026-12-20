/* Exploratory municipal indicators. No missing-value imputation. */
window.SPAnalysis = (() => {
  'use strict';
  const lethal = SPIndicatorCatalog.index.lethal;
  const property = SPIndicatorCatalog.index.property;
  const allKeys = [...lethal,...property];
  const valid = value => typeof value === 'number' && Number.isFinite(value);
  function change(before,after) {
    if(!valid(before)||!valid(after))return {percent:null,delta:null,status:'missing'};
    const delta=after-before;
    if(before===0)return {percent:after===0?0:null,delta,status:after===0?'stable':'new'};
    const percent=delta/before*100;
    return {percent,delta,status:percent>5?'up':percent< -5?'down':'stable'};
  }
  function percentile(value,reference) {
    const values=reference.filter(valid);
    if(!valid(value)||!values.length)return null;
    if(values.length===1)return 50;
    let lower=0,equal=0;
    for(const item of values){if(item<value)lower++;else if(item===value)equal++;}
    return Math.max(0,Math.min(100,(lower+Math.max(0,equal-1)/2)/(values.length-1)*100));
  }
  function classify(score) { return !valid(score)?'Dados insuficientes':score>=66?'Menor incidência relativa':score>=33?'Incidência intermediária':'Maior incidência relativa'; }
  function rows(demography,security,year,lethalWeight=.5) {
    if(!valid(lethalWeight)||lethalWeight<0||lethalWeight>1)throw new Error('Peso inválido.');
    const years=Array.isArray(year)?[...new Set(year.map(Number))]:[Number(year)];
    if(!years.length||years.some(y=>!Number.isInteger(y)))throw new Error('Ano inválido.');
    const result=demography.municipalities.map(city=>{
      const sources=years.map(y=>security.municipalities[city.id]?.[y]);
      const personYears=sources.every(s=>valid(s?.population)&&s.population>0)?sources.reduce((sum,s)=>sum+s.population,0):null;
      const population=personYears===null?null:personYears/years.length,counts={},rates={};
      for(const definition of security.indicators){
        const observations=sources.map(s=>s?.indicators[definition.key]);
        const count=observations.every(o=>o?.publishedMonths===12&&valid(o.count))?observations.reduce((sum,o)=>sum+o.count,0):null;
        counts[definition.key]=valid(count)?count:null;
        rates[definition.key]=valid(count)&&personYears>0?count/personYears*100000:null;
      }
      return {id:city.id,name:city.name,population,personYears,years,density2022:city.density,area2022:city.area,year:years.length===1?years[0]:years.join('-'),counts,rates,score:null,lethalScore:null,propertyScore:null,lowPopulation:population!==null&&population<20000,rank:null};
    });
    const complete=result.filter(row=>allKeys.every(key=>valid(row.rates[key])));
    const references=Object.fromEntries(allKeys.map(key=>[key,complete.map(row=>row.rates[key])]));
    for(const row of complete){
      const lethalRisk=lethal.reduce((sum,key)=>sum+percentile(row.rates[key],references[key]),0)/lethal.length;
      const propertyRisk=property.reduce((sum,key)=>sum+percentile(row.rates[key],references[key]),0)/property.length;
      row.lethalScore=100-lethalRisk;row.propertyScore=100-propertyRisk;
      row.score=100-(lethalWeight*lethalRisk+(1-lethalWeight)*propertyRisk);
    }
    const ordered=[...complete].sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'pt-BR'));
    let previous=null,rank=0;
    ordered.forEach((row,index)=>{if(previous===null||Math.abs(previous-row.score)>1e-9)rank=index+1;row.rank=rank;previous=row.score;});
    result.forEach(row=>{row.classification=classify(row.score);row.referenceCount=complete.length;});
    return result;
  }
  function pearson(pairs) {
    const values=pairs.filter(pair=>valid(pair[0])&&valid(pair[1]));
    if(values.length<3)return null;
    const x=values.reduce((sum,p)=>sum+p[0],0)/values.length,y=values.reduce((sum,p)=>sum+p[1],0)/values.length;
    let xx=0,yy=0,xy=0;
    values.forEach(p=>{xx+=(p[0]-x)**2;yy+=(p[1]-y)**2;xy+=(p[0]-x)*(p[1]-y);});
    return xx>0&&yy>0?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):null;
  }
  function ranks(values) {
    const ordered=values.map((value,index)=>({value,index})).sort((a,b)=>a.value-b.value),result=[];
    for(let i=0;i<ordered.length;){let j=i+1;while(j<ordered.length&&ordered[j].value===ordered[i].value)j++;const rank=(i+j-1)/2+1;for(let k=i;k<j;k++)result[ordered[k].index]=rank;i=j;}
    return result;
  }
  function spearman(pairs) {
    const clean=pairs.filter(pair=>valid(pair[0])&&valid(pair[1]));
    const x=ranks(clean.map(p=>p[0])),y=ranks(clean.map(p=>p[1]));
    return pearson(x.map((value,index)=>[value,y[index]]));
  }
  return {lethal,property,allKeys,valid,change,percentile,classify,rows,pearson,spearman,ranks};
})();
