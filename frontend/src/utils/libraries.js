let leafletPromise;
let chartPromise;

export function loadLeaflet() {
  leafletPromise ||= Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]).then(([module]) => {
    const leaflet = module.default;
    window.L = leaflet;
    return leaflet;
  });
  return leafletPromise;
}

export function loadChart() {
  chartPromise ||= import('chart.js/auto').then((module) => {
    window.Chart = module.default;
    return module.default;
  });
  return chartPromise;
}
