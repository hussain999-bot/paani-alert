"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import { KARACHI_CENTER } from "@/lib/geo";
import { createBaseLayer, observeMapSize } from "./leaflet";
import type { LatLng, LocationMapProps } from "./location-types";

const pickerIcon = L.divIcon({
  className: "paani-marker",
  html: '<div class="picker-pin"><span class="picker-pin-dot"></span></div>',
  iconSize: [42, 42],
  iconAnchor: [21, 21],
  tooltipAnchor: [0, -18],
});

/**
 * Draggable pin picker, driven imperatively from React effects.
 *
 * Safe under React Strict Mode and Next.js route <Activity>: the map is created in an
 * effect, fully destroyed in its cleanup, and recreated whenever the page is shown again.
 */
export default function LeafletLocationMap({ value, onChange, height = 260 }: LocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const latestValueRef = useRef<LatLng | null>(value);

  // Keep the latest props available to Leaflet event handlers and map re-creation.
  useEffect(() => {
    onChangeRef.current = onChange;
    latestValueRef.current = value;
  });

  // Create the map (and tear it down on hide/unmount).
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initial = latestValueRef.current;
    const map = L.map(container, {
      center: initial ? [initial.lat, initial.lng] : KARACHI_CENTER,
      zoom: initial ? 14 : 11,
      scrollWheelZoom: false,
      minZoom: 10,
      maxZoom: 18,
      attributionControl: true,
    });
    mapRef.current = map;
    markerRef.current = null;

    createBaseLayer().addTo(map);

    map.on("click", (event: L.LeafletMouseEvent) => {
      onChangeRef.current({ lat: event.latlng.lat, lng: event.latlng.lng });
    });

    const stopObserving = observeMapSize(map, container);
    return () => {
      stopObserving();
      markerRef.current = null;
      if (mapRef.current === map) mapRef.current = null;
      map.remove();
    };
  }, []);

  const lat = value?.lat ?? null;
  const lng = value?.lng ?? null;

  // Show, move or hide the draggable pin.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (lat == null || lng == null) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      return;
    }

    const marker = L.marker([lat, lng], { icon: pickerIcon, draggable: true });
    marker.bindTooltip("Drag pin or tap map to adjust", {
      className: "paani-tooltip",
      direction: "top",
      opacity: 1,
    });
    marker.on("dragend", () => {
      const position = marker.getLatLng();
      onChangeRef.current({ lat: position.lat, lng: position.lng });
    });
    marker.addTo(map);
    markerRef.current = marker;
  }, [lat, lng]);

  // Recenter when the pin value changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || lat == null || lng == null) return;
    map.flyTo([lat, lng], Math.max(map.getZoom(), 14), { duration: 0.55 });
  }, [lat, lng]);

  return (
    <div style={{ height }} className="relative isolate z-0 overflow-hidden rounded-2xl border border-line">
      <div ref={containerRef} className="h-full w-full" />
      {!value && (
        <div className="pointer-events-none absolute inset-x-0 bottom-7 z-[500] flex justify-center px-3">
          <span className="rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-ink shadow-md">
            Tap anywhere on the map to drop the pin
          </span>
        </div>
      )}
    </div>
  );
}
