/* Calendar exposure: compare frequencies per eligible calendar day, not unequal totals. */
window.SPTemporal = (() => {
  'use strict';
  function exposure(months) {
    const result = {weekday:Array(7).fill(0), day:Array(31).fill(0), month:Array(12).fill(0)};
    for (const month of new Set(months)) {
      const [year, number] = month.split('-').map(Number);
      const days = new Date(Date.UTC(year, number, 0)).getUTCDate();
      for (let day = 1; day <= days; day++) {
        const date = new Date(Date.UTC(year, number - 1, day));
        result.weekday[date.getUTCDay()]++;
        result.day[day - 1]++;
        result.month[number - 1]++;
      }
    }
    return result;
  }

  function distribution(counts, days) {
    return counts.map((count, bucket) => ({bucket, count, days:days[bucket], rate:days[bucket] > 0 ? count / days[bucket] : null}));
  }
  return {exposure, distribution};
})();
