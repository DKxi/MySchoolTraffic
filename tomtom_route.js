// Helper to build a TomTom routing URL for a simple route between two points
export function buildTomTomRouteUrl(startLon, startLat, endLon, endLat, apiKey) {
  const start = `${startLat},${startLon}`;
  const end = `${endLat},${endLon}`;
  return `https://api.tomtom.com/routing/1/calculateRoute/${start}:${end}/json?key=${apiKey}&instructionType=text&routeType=fastest&traffic=false`;
}
