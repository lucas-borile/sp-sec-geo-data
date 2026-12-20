/* Available years and coverage come from the published dataset, not the UI. */
window.SPDatasetConfig = (() => {
  'use strict';
  const municipalYears = [...new Set(SP_SECURITY.years.map(Number))].sort((a,b)=>a-b);
  const months = SP_INCIDENTS.metadata.chunks.map(chunk=>chunk.month).sort();
  const incidentYears = [...new Set(months.map(month=>month.slice(0,4)))];
  const completeYears = incidentYears.filter(year=>Array.from({length:12},(_,i)=>`${year}-${String(i+1).padStart(2,'0')}`).every(month=>months.includes(month)));
  if (!municipalYears.length || !months.length) throw new Error('Base sem períodos disponíveis.');
  const latestYear = municipalYears.at(-1);
  const trendBaseYear = municipalYears.includes(latestYear-1)?latestYear-1:null;
  const defaultPeriodYear = completeYears.at(-1)||incidentYears.at(-1);
  const latestIncidentYear = incidentYears.at(-1);
  const latestPartial = !completeYears.includes(latestIncidentYear);
  const monthLabel = month=>new Date(month+'-01T12:00:00Z').toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});
  const coverageLabel = `${monthLabel(months[0])} a ${monthLabel(months.at(-1))}${latestPartial?'; último ano parcial':''}`;
  function options(id,combined=false) {
    const element=document.getElementById(id);
    const entries=[...municipalYears].reverse().map(year=>[String(year),String(year)]);
    if(combined&&trendBaseYear!==null)entries.push([`${trendBaseYear}-${latestYear}`,`${trendBaseYear}–${latestYear}`]);
    element.replaceChildren(...entries.map(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;return option;}));
  }
  options('year-select');options('comparison-year');options('ranking-year',true);
  const trendOption=document.querySelector('#view-select option[value="trend"]');
  trendOption.textContent=trendBaseYear===null?'Variação indisponível':`Variação ${latestYear} / ${trendBaseYear}`;
  trendOption.disabled=trendBaseYear===null;
  document.getElementById('incident-coverage-note').textContent=`BOs SSP-SP: ${coverageLabel}. Pontos sem coordenadas válidas não são exibidos. Os pontos não equivalem aos totais oficiais municipais.`;
  document.getElementById('municipal-coverage-note').textContent=`Taxas municipais: SSP ${municipalYears.join(' e ')}, anos completos, por 100 mil habitantes, com população IBGE do mesmo ano. Densidade e área: Censo 2022.`;
  document.getElementById('incident-coverage-end').textContent=`Até ${monthLabel(months.at(-1))}${latestPartial?' · parcial':''}`;
  return Object.freeze({municipalYears,latestYear,trendBaseYear,defaultPeriodYear,latestIncidentYear,latestPartial,coverageLabel,incidentYears});
})();
