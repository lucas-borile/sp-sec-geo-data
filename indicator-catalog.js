/* Definitions shared by computation, ranking and metadata exports. */
window.SPIndicatorCatalog = (() => {
  'use strict';
  const index = Object.freeze({
    version: '1',
    lethal: Object.freeze(['homicideVictims', 'robberyDeath']),
    property: Object.freeze(['robberyOther', 'robberyVehicle', 'theftOther', 'theftVehicle']),
    defaultLethalWeight: 0.5,
    cohort: 'Municípios com todos os indicadores e denominadores completos no período.',
    method: 'Média dos percentis por indicador em cada eixo; combinação ponderada dos eixos.'
  });
  const municipalUnits = Object.freeze({
    homicideCases: 'casos de homicídio doloso',
    homicideVictims: 'vítimas de homicídio doloso',
    robberyDeath: 'casos de latrocínio',
    robberyOther: 'casos de roubo sem veículos',
    robberyVehicle: 'casos de roubo de veículos',
    theftOther: 'casos de furto sem veículos',
    theftVehicle: 'casos de furto de veículos',
    rapeCases: 'casos de estupro'
  });

  function matchesPopulation(population, filter) {
    if (!Number.isFinite(population)) return false;
    if (filter === 'small') return population < 20000;
    if (filter === 'medium') return population >= 20000 && population < 100000;
    if (filter === 'large') return population >= 100000 && population < 500000;
    if (filter === 'metro') return population >= 500000;
    return population >= Number(filter);
  }

  return {index, municipalUnits, matchesPopulation};
})();
