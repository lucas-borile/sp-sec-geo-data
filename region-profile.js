/* Descriptive comparisons. No inference of individual risk or statistical significance. */
window.SPRegionProfile = (() => {
  function previousYear(months, available) {
    if (!months.length || months.length > 12) return {months: [], reason: 'Selecione até 12 meses para comparar com os mesmos meses do ano anterior.'};
    const previous = months.map(month => (Number(month.slice(0,4))-1)+month.slice(4));
    if (previous.some(month => !available.includes(month))) return {months: [], reason: 'Os mesmos meses do ano anterior não estão disponíveis na base.'};
    return {months: previous, reason: null};
  }
  function share(count,total) { return total>0?count/total:null; }
  function concentration(count,total,referenceCount,referenceTotal) {
    const local=share(count,total),reference=share(referenceCount,referenceTotal);
    return local===null||reference===null||reference===0?null:local/reference;
  }
  function dailyChange(current,currentDays,previous,previousDays) {
    if (!(currentDays>0)||!(previousDays>0)) return null;
    const now=current/currentDays,before=previous/previousDays;
    return {current:now,previous:before,delta:current-previous,percent:before>0?(now-before)/before*100:current===0?0:null,status:before===0&&now>0?'new':now>before?'up':now<before?'down':'stable'};
  }
  function natureRanking(counts,labels,total,reference,referenceTotal) {
    return counts.map((count,index)=>({index,name:labels[index],count,share:share(count,total),referenceCount:reference?.[index]??null,referenceShare:reference?share(reference[index],referenceTotal):null,ratio:reference?concentration(count,total,reference[index],referenceTotal):null}))
      .filter(row=>row.name&&row.count>0).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'pt-BR'));
  }
  return {previousYear,share,concentration,dailyChange,natureRanking};
})();
