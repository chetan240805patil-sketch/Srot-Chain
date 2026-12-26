import { state } from '../state.js';
import { api } from '../services/api.js';
import { getDevicePosition } from '../utils/location.js';
import { esc } from '../utils/format.js';
import { loadLeaflet } from '../utils/libraries.js';

const pingAge = (at) => {
  const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(at)) / 1000));
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m`;
};

export function liveLocationPanel(batchId) {
  return `<section class="live-location-panel" data-live-map data-batch-id="${esc(batchId)}">
    <div class="live-location-heading"><h3>Latest live location</h3><span data-live-map-updated>Checking for a shared location…</span></div>
    <div class="live-location-map" data-live-map-canvas aria-label="Latest shipment location map"></div>
    <small class="mono" data-live-map-coords></small>
  </section>`;
}

function renderPing(container, ping) {
  const map = state.liveMapInstances.get(container);
  const updated = container.querySelector('[data-live-map-updated]');
  const coords = container.querySelector('[data-live-map-coords]');
  if (!ping?.gps || !Number.isFinite(Number(ping.gps.lat)) || !Number.isFinite(Number(ping.gps.lng))) {
    if (updated) updated.textContent = 'No live location shared yet.';
    if (coords) coords.textContent = '';
    map?.marker?.remove();
    return;
  }
  const point = [Number(ping.gps.lat), Number(ping.gps.lng)];
  if (map?.leafletMap && map.leaflet) {
    if (map.marker) map.marker.setLatLng(point);
    else {
      map.marker = map.leaflet
        .marker(point, {
          icon: map.leaflet.divIcon({
            className: 'live-pulse-marker',
            html: '<span></span>',
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          }),
        })
        .addTo(map.leafletMap);
    }
    map.leafletMap.setView(point, map.hasPing ? map.leafletMap.getZoom() || 13 : 13);
    map.hasPing = true;
  }
  if (updated) updated.textContent = `Last updated ${pingAge(ping.at)} ago`;
  if (coords) {
    const accuracy = ping.gps.accuracy ? ` · ±${Math.round(ping.gps.accuracy)} m` : '';
    coords.textContent = `${point[0].toFixed(5)}, ${point[1].toFixed(5)}${accuracy}`;
  }
}

async function refreshMap(container) {
  if (!container.isConnected) return;
  try {
    const status = await api.produceBatches.status(container.dataset.batchId);
    if (container.isConnected) renderPing(container, status.latestPing);
  } catch (error) {
    const updated = container.querySelector('[data-live-map-updated]');
    if (updated)
      updated.textContent = error instanceof Error ? error.message : 'Could not refresh live location.';
  }
}

export async function mountLiveLocationMaps(root = document) {
  const containers = [...root.querySelectorAll('[data-live-map]')];
  if (!containers.length) return;
  const leaflet = await loadLeaflet();
  for (const container of containers) {
    if (state.liveMapInstances.has(container)) continue;
    const canvas = container.querySelector('[data-live-map-canvas]');
    const batchId = container.dataset.batchId;
    if (!canvas || !batchId) continue;
    const mapEntry = { leaflet, leafletMap: null, marker: null, hasPing: false };
    if (leaflet) {
      mapEntry.leafletMap = leaflet.map(canvas, {
        zoomControl: true,
        attributionControl: false,
        scrollWheelZoom: false,
      });
      mapEntry.leafletMap.setView([18.52, 73.85], 5);
      leaflet
        .tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap contributors',
        })
        .addTo(mapEntry.leafletMap);
      mapEntry.leafletMap.getContainer().setAttribute('aria-label', `Local map for batch ${batchId}`);
    }
    state.liveMapInstances.set(container, mapEntry);
    void refreshMap(container);
  }
  if (state.liveMapInstances.size && !state.liveMapTimer) {
    state.liveMapTimer = window.setInterval(() => {
      for (const container of state.liveMapInstances.keys()) void refreshMap(container);
    }, 20_000);
  }
}

export function destroyLive() {
  if (state.liveMapTimer) window.clearInterval(state.liveMapTimer);
  state.liveMapTimer = null;
  for (const { leafletMap } of state.liveMapInstances.values()) leafletMap?.remove();
  state.liveMapInstances.clear();
}

export function stopLiveSharing() {
  if (state.liveWatchId !== null && navigator.geolocation)
    navigator.geolocation.clearWatch(state.liveWatchId);
  if (state.livePingTimer) window.clearInterval(state.livePingTimer);
  state.liveWatchId = null;
  state.livePingTimer = null;
  state.liveBatchId = null;
  state.liveBatchType = null;
  state.liveGpsFix = null;
}

export async function startLiveSharing(batchId, batchType, onError = () => {}) {
  stopLiveSharing();
  if (!navigator.geolocation) throw new Error('Live location is unavailable in this browser.');
  let watchFailed = false;
  state.liveBatchId = batchId;
  state.liveBatchType = batchType;
  state.liveGpsFix = null;
  state.liveWatchId = navigator.geolocation.watchPosition(
    (position) => {
      state.liveGpsFix = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
      };
    },
    (error) => {
      watchFailed = true;
      stopLiveSharing();
      const message =
        error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied; live sharing has stopped.'
          : 'Live location became unavailable; sharing has stopped.';
      onError(new Error(message));
    },
    { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
  );
  state.livePingTimer = window.setInterval(async () => {
    if (state.liveBatchId !== batchId || !state.liveGpsFix) return;
    try {
      await api.checkpoints.ping(batchId, state.liveGpsFix);
    } catch (error) {
      onError(error);
    }
  }, 30_000);
  try {
    state.liveGpsFix = await getDevicePosition();
  } catch (error) {
    stopLiveSharing();
    if (watchFailed) return;
    throw error;
  }
}
