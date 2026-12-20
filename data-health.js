window.SPDataHealth = (() => {
  'use strict';
  function source(metadata) {
    const statistics = metadata.statistics;
    const rawRows = statistics.rows;
    return {
      rawRows,
      missingLocationRows: statistics.missingLocation,
      missingLocationShare: rawRows > 0 ? statistics.missingLocation / rawRows : null,
      outsideBoundsRows: statistics.outsideBounds,
      conflictingBOs: statistics.conflictingBOs,
      points: statistics.points,
      scope: 'all imported archives; row counts and unique BOs are distinct units'
    };
  }
  return {source};
})();
