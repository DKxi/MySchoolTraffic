// TomTom map example: draw a 1-mile (1609.344 m) radius circle around a center point
// Replace the placeholder API key with your TomTom API key
const API_KEY = 'YOUR_TOMTOM_API_KEY';

const CENTER_LAT = 40.047801; // degrees N
const CENTER_LON = -75.661884; // degrees W (negative)
const RADIUS_METERS = 1609.344; // 1 mile in meters
const CIRCLE_POINTS = 128; // number of vertices for the circle polygon

const ROUTE_START = { lat: 40.047801, lon: -75.661884, title: 'School Building', description: 'Main School Campus' };
const ROUTE_WAYPOINTS = [
  { lat: 40.047353, lon: -75.659932, title: 'Waypoint 1' },
  { lat: 40.047518, lon: -75.658954, title: 'Waypoint 2' },
  { lat: 40.048358, lon: -75.659234, title: 'Waypoint 3' },
  { lat: 40.048262, lon: -75.659680, title: 'Waypoint 4' },
];
const ROUTE_END = { lat: 40.047875, lon: -75.661871, title: 'Destination Point', description: 'Nearby School Entrance' };

// Haversine / destination formula utilities
function toRadians(deg) { return deg * Math.PI / 180; }
function toDegrees(rad) { return rad * 180 / Math.PI; }

// Given a start lat/lon (degrees), bearing (degrees) and distance (meters),
// return destination coordinate as [lon, lat] in degrees.
function destinationPoint(lat, lon, bearingDeg, distanceMeters) {
  const R = 6371000; // Earth radius in meters
  const bearing = toRadians(bearingDeg);
  const lat1 = toRadians(lat);
  const lon1 = toRadians(lon);
  const dR = distanceMeters / R;

  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(dR) + Math.cos(lat1) * Math.sin(dR) * Math.cos(bearing));
  const lon2 = lon1 + Math.atan2(
    Math.sin(bearing) * Math.sin(dR) * Math.cos(lat1),
    Math.cos(dR) - Math.sin(lat1) * Math.sin(lat2)
  );

  return [toDegrees(lon2), toDegrees(lat2)];
}

function buildCircleCoordinates(centerLat, centerLon, radiusMeters, points) {
  const coords = [];
  for (let i = 0; i < points; i++) {
    const bearing = (i / points) * 360.0;
    coords.push(destinationPoint(centerLat, centerLon, bearing, radiusMeters));
  }
  // Close the polygon by repeating the first point
  coords.push(coords[0]);
  return coords;
}

function computeBoundsFromCoords(coords) {
  let minLon = Number.POSITIVE_INFINITY;
  let minLat = Number.POSITIVE_INFINITY;
  let maxLon = Number.NEGATIVE_INFINITY;
  let maxLat = Number.NEGATIVE_INFINITY;
  coords.forEach(([lon, lat]) => {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  });
  return [[minLon, minLat], [maxLon, maxLat]];
}

function normalizeRoutePoint(point) {
  if (Array.isArray(point) && point.length === 2) {
    return [point[1], point[0]];
  }
  if (point.latitude !== undefined && point.longitude !== undefined) {
    return [point.longitude, point.latitude];
  }
  if (point.lat !== undefined && point.lon !== undefined) {
    return [point.lon, point.lat];
  }
  return null;
}

async function fetchRouteGeoJson(points) {
  const pointPairs = points.map(p => `${p.lat},${p.lon}`);
  const url = `https://api.tomtom.com/routing/1/calculateRoute/${pointPairs.join(':')}/json?key=${API_KEY}&routeType=fastest&traffic=true`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`TomTom routing API error ${response.status}`);
  }
  const data = await response.json();
  const route = data.routes?.[0];
  const legs = route?.legs;
  if (!Array.isArray(legs) || legs.length === 0) {
    throw new Error('No route legs returned from TomTom routing API.');
  }

  const coordinates = [];
  legs.forEach((leg, legIndex) => {
    const pointsGeo = leg?.points;
    if (!Array.isArray(pointsGeo) || pointsGeo.length === 0) {
      throw new Error('No route points returned for one of the route legs.');
    }
    const legCoordinates = pointsGeo.map(normalizeRoutePoint).filter(Boolean);
    if (legIndex === 0) {
      coordinates.push(...legCoordinates);
    } else {
      coordinates.push(...legCoordinates.slice(1));
    }
  });

  return {
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates,
    },
    properties: {},
  };
}

async function fetchTrafficFlowData(lat, lon) {
  const url = `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point=${lat},${lon}&unit=KMPH&key=${API_KEY}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`TomTom traffic flow API error ${response.status}`);
  }
  const data = await response.json();
  return data.flowSegmentData;
}

function buildTrafficSegments(routeFeature) {
  const coords = routeFeature.geometry.coordinates;
  const segments = [];
  for (let i = 0; i < coords.length - 1; i += 1) {
    const [startLon, startLat] = coords[i];
    const [endLon, endLat] = coords[i + 1];
    segments.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [startLon, startLat],
          [endLon, endLat],
        ],
      },
      properties: {
        midpointLat: (startLat + endLat) / 2,
        midpointLon: (startLon + endLon) / 2,
        ratio: 0,
        intensity: 0,
      },
    });
  }
  return segments;
}

async function decorateRouteWithTraffic(segments) {
  const decorated = await Promise.all(segments.map(async (segment) => {
    try {
      const flow = await fetchTrafficFlowData(segment.properties.midpointLat, segment.properties.midpointLon);
      const currentSpeed = Number(flow.currentSpeed || 0);
      const freeFlowSpeed = Number(flow.freeFlowSpeed || 0);
      const ratio = freeFlowSpeed > 0 ? Math.min(1, Math.max(0, currentSpeed / freeFlowSpeed)) : 0;
      const intensity = 1 - ratio;
      return {
        ...segment,
        properties: {
          ...segment.properties,
          currentSpeed,
          freeFlowSpeed,
          ratio,
          intensity,
        },
      };
    } catch (error) {
      console.warn('Traffic flow lookup failed for segment:', error);
      return segment;
    }
  }));
  return {
    type: 'FeatureCollection',
    features: decorated,
  };
}

// Initialize the TomTom map
function initTomTomMap() {
  if (typeof tt === 'undefined') {
    console.error('TomTom SDK not loaded. Check the CDN script include.');
    return;
  }

  const center = [CENTER_LON, CENTER_LAT];

  const map = tt.map({
    key: API_KEY,
    container: 'map',
    center: center,
    zoom: 14,
  });

  map.addControl(new tt.NavigationControl());
  map.addControl(new tt.FullscreenControl());

  map.on('load', async () => {
    // Draw center marker
    new tt.Marker({ color: 'red' }).setLngLat(center).addTo(map);

    // Build circle polygon coordinates (GeoJSON uses [lon, lat])
    const circleCoords = buildCircleCoordinates(CENTER_LAT, CENTER_LON, RADIUS_METERS, CIRCLE_POINTS);
    const polygon = {
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [circleCoords],
      },
      properties: {},
    };

    // Add as a source and two layers (fill + outline)
    if (map.getSource('mile-circle')) {
      map.getSource('mile-circle').setData(polygon);
    } else {
      map.addSource('mile-circle', {
        type: 'geojson',
        data: polygon,
      });

      map.addLayer({
        id: 'mile-circle-fill',
        type: 'fill',
        source: 'mile-circle',
        paint: {
          'fill-color': '#3887be',
          'fill-opacity': 0.2,
        },
      });

      map.addLayer({
        id: 'mile-circle-outline',
        type: 'line',
        source: 'mile-circle',
        paint: {
          'line-color': '#3887be',
          'line-width': 2,
        },
      });
    }

    // Add building footprint layer
    if (!map.getLayer('building-fill')) {
      map.addLayer({
        id: 'building-fill',
        type: 'fill',
        source: 'composite',
        'source-layer': 'building',
        filter: ['==', ['get', 'type'], 'building'],
        paint: {
          'fill-color': '#a0a0a0',
          'fill-opacity': 0.4,
        },
      });
    }

    // Add labeled route start and end markers
    const startMarker = new tt.Marker({ color: 'green' }).setLngLat([ROUTE_START.lon, ROUTE_START.lat]).addTo(map);
    const endMarker = new tt.Marker({ color: 'blue' }).setLngLat([ROUTE_END.lon, ROUTE_END.lat]).addTo(map);

    const startPopup = new tt.Popup({ offset: 25 }).setHTML(`<strong>${ROUTE_START.title}</strong><br/>${ROUTE_START.description}`);
    const endPopup = new tt.Popup({ offset: 25 }).setHTML(`<strong>${ROUTE_END.title}</strong><br/>${ROUTE_END.description}`);
    startMarker.setPopup(startPopup);
    endMarker.setPopup(endPopup);

    let routeGeoJson = null;
    try {
      const routingPoints = [ROUTE_START, ...ROUTE_WAYPOINTS, ROUTE_END];
      routeGeoJson = await fetchRouteGeoJson(routingPoints);
      if (map.getSource('route-line')) {
        map.getSource('route-line').setData(routeGeoJson);
      } else {
        map.addSource('route-line', {
          type: 'geojson',
          data: routeGeoJson,
        });

        map.addLayer({
          id: 'route-line',
          type: 'line',
          source: 'route-line',
          layout: {
            'line-join': 'round',
            'line-cap': 'round',
          },
          paint: {
            'line-color': '#ff7f50',
            'line-width': 6,
            'line-opacity': 0.85,
          },
        });
      }
    } catch (error) {
      console.error('Unable to fetch route:', error);
    }

    // Add waypoint markers along the route
    ROUTE_WAYPOINTS.forEach((pt, index) => {
      const marker = new tt.Marker({ color: 'orange' }).setLngLat([pt.lon, pt.lat]).addTo(map);
      const popup = new tt.Popup({ offset: 25 }).setHTML(`<strong>Waypoint ${index + 1}</strong>`);
      marker.setPopup(popup);
    });

    if (routeGeoJson) {
      const routeSegments = buildTrafficSegments(routeGeoJson);
      const trafficFeatureCollection = await decorateRouteWithTraffic(routeSegments);
      if (map.getSource('traffic-route')) {
        map.getSource('traffic-route').setData(trafficFeatureCollection);
      } else {
        map.addSource('traffic-route', {
          type: 'geojson',
          data: trafficFeatureCollection,
        });

        map.addLayer({
          id: 'traffic-route',
          type: 'line',
          source: 'traffic-route',
          layout: {
            'line-join': 'round',
            'line-cap': 'round',
          },
          paint: {
            'line-color': [
              'interpolate',
              ['linear'],
              ['get', 'intensity'],
              0, '#00c853',
              0.5, '#ffd600',
              1, '#d50000',
            ],
            'line-width': [
              'interpolate',
              ['linear'],
              ['get', 'intensity'],
              0, 4,
              1, 12,
            ],
            'line-opacity': 0.9,
          },
        });
      }
    }

    // Fit map to route and circle combined bounds with padding
    const routeCoords = [
      [ROUTE_START.lon, ROUTE_START.lat],
      ...ROUTE_WAYPOINTS.map(p => [p.lon, p.lat]),
      [ROUTE_END.lon, ROUTE_END.lat],
    ];
    const combinedBounds = computeBoundsFromCoords([...circleCoords, ...routeCoords]);
    map.fitBounds(combinedBounds, { padding: 40 });

    console.log('TomTom map initialized. Center:', CENTER_LAT, CENTER_LON);
  });
}

// Kick off initialization when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initTomTomMap);
} else {
  initTomTomMap();
}
