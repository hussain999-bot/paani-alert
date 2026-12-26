import L from "leaflet";

export const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** Shared OpenStreetMap base layer for every map in the app. */
export function createBaseLayer(): L.TileLayer {
  return L.tileLayer(OSM_TILE_URL, { attribution: OSM_ATTRIBUTION, maxZoom: 19 });
}

/**
 * Keeps Leaflet's cached container size in sync while the map is visible.
 *
 * Next.js (with `cacheComponents`) hides routes with React's <Activity> instead of
 * unmounting them. A hidden route becomes `display: none` and re-appears without a
 * window resize, so the map has to re-measure itself through a ResizeObserver.
 * Returns a cleanup function that cancels pending measurements.
 */
export function observeMapSize(map: L.Map, container: HTMLElement): () => void {
  let frame = 0;
  const refresh = () => {
    window.cancelAnimationFrame(frame);
    frame = window.requestAnimationFrame(() => {
      frame = 0;
      if (map.getContainer().isConnected) map.invalidateSize({ animate: false });
    });
  };

  refresh();
  window.addEventListener("resize", refresh);

  let observer: ResizeObserver | null = null;
  if (typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(refresh);
    observer.observe(container);
  }

  return () => {
    window.cancelAnimationFrame(frame);
    window.removeEventListener("resize", refresh);
    observer?.disconnect();
  };
}
