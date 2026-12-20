/* Descriptive spatial statistics, computed from complete regional cell counts. */
window.SPSpatialStudy=function(){
  function concentration(values){
    const sorted=values.filter(n=>n>0).sort((a,b)=>b-a),total=sorted.reduce((a,b)=>a+b,0),occupied=sorted.length;
    if(!occupied)return {total:0,occupied:0,target:0,selected:0,cutoff:null,share:null,fraction:null,allTied:false};
    const target=Math.max(1,Math.ceil(occupied*.1)),cutoff=sorted[target-1],top=sorted.filter(n=>n>=cutoff);
    return {total,occupied,target,selected:top.length,cutoff,share:top.reduce((a,b)=>a+b,0)/total,fraction:top.length/occupied,allTied:sorted[0]===sorted.at(-1)};
  }
  function summarize(cells,months,categoryCount){
    const overall=concentration(cells.map(c=>c.count)),byCategory=Array.from({length:categoryCount},(_,c)=>concentration(cells.map(cell=>cell.categories[c])));
    const monthly=months.map((month,index)=>{
      const metric=concentration(cells.map(c=>c.months[index]));
      const eligible=metric.total>=30&&metric.occupied>=10&&!metric.allTied;
      return {month,...metric,eligible,reason:eligible?null:metric.total<30?'Menos de 30 BOs':metric.occupied<10?'Menos de 10 células ocupadas':'Todas as células empatadas'};
    });
    const eligibleMonths=monthly.filter(m=>m.eligible).length,recurring=[];
    for(const cell of cells){let active=0,hot=0;for(let i=0;i<months.length;i++){if(cell.months[i]>0)active++;if(monthly[i].eligible&&cell.months[i]>=monthly[i].cutoff)hot++;}
      if(eligibleMonths>=3&&hot>=3&&hot/eligibleMonths>=.5)recurring.push({x:cell.x,y:cell.y,count:cell.count,categories:Array.from(cell.categories),months:Array.from(cell.months),active,hot,fraction:hot/eligibleMonths});
    }
    recurring.sort((a,b)=>b.hot-a.hot||b.count-a.count||a.x-b.x||a.y-b.y);
    return {total:overall.total,overall,byCategory,monthly,eligibleMonths,recurringCount:recurring.length,recurringBOs:recurring.reduce((a,c)=>a+c.count,0),recurring:recurring.slice(0,20),topCells:[...cells].sort((a,b)=>b.count-a.count||a.x-b.x||a.y-b.y).slice(0,5).map(c=>({x:c.x,y:c.y,count:c.count,categories:Array.from(c.categories)}))};
  }
  return {concentration,summarize};
};
