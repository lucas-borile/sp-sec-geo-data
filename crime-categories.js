/* Presentation categories only. Original SSP nature labels remain unchanged. */
window.SPCrimeCategories = (() => {
  const colors = [[157,168,184], [255,153,51], [255,57,72], [148,169,190], [149,137,174], [181,163,136]];
  const labels = ['Outras', 'Patrimoniais', 'Letais', 'Lesões e tentativas', 'Drogas', 'Armas'];
  const shortLabels = ['Outras', 'Patrimoniais', 'Letais', 'Lesões/tent.', 'Drogas', 'Armas'];
  const priorities = [0,4,5,3,2,1];
  const order = [2,1,3,4,5,0];
  function category(nature) {
    const name = String(nature).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (/^homicidio(?:\s|$)/.test(name) || name === 'latrocinio' || name === 'lesao corporal seguida de morte') return 2;
    if (/^(furto|roubo|extorsao)(?:\s|$)/.test(name)) return 1;
    if (/^lesao corporal(?:\s|$)/.test(name) || /^tentativa de homicidio(?:\s|$)/.test(name)) return 3;
    if (name.includes('entorpecente')) return 4;
    if (name.includes('arma')) return 5;
    return 0;
  }
  function setCategory(set, natures) { return set.reduce((best,index)=>{const next=category(natures[index]);return priorities[next]>priorities[best]?next:best;},0); }
  function periodDays(first,last) { const [y,m]=first.split('-').map(Number),[ey,em]=last.split('-').map(Number);return (Date.UTC(ey,em,1)-Date.UTC(y,m-1,1))/86400000; }
  return {colors, labels, shortLabels, priorities, order, category, setCategory, periodDays};
})();
