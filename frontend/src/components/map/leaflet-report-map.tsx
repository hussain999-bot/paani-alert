"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import { STATUS_COLOR, TYPE_LABEL } from "@/lib/format";
import type { Report } from "@/lib/types";
import { createBaseLayer, observeMapSize } from "./leaflet";
import type { ReportMapProps } from "./types";

const KARACHI_CENTER: [number, number] = [24.8607, 67.0011];

function pinIcon(report: Report, selected: boolean): L.DivIcon {
  const color = STATUS_COLOR[report.status] ?? "#0e7f78";
  const pulse = report.status === "new" || report.urgency_score === 5;
  const html = `<div class="map-pin ${selected ? "map-pin--selected" : ""} ${pulse ? "map-pin--pulse" : ""}" style="--pin-color:${color}"><span class="map-pin-inner"></span></div>`;
  return L.divIcon({
    className: "paani-marker",
    html,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    tooltipAnchor: [0, -16],
  });
}

/** Tooltip DOM built with textContent so user-supplied addresses are never parsed as HTML. */
function tooltipElement(report: Report): HTMLElement {
  const span = document.createElement("span");
  const address = report.address
    ? ` · ${report.address.length > 34 ? `${report.address.slice(0, 34)}…` : report.address}`
    : "";
  span.textContent = `${TYPE_LABEL[report.type]}${address}`;
  return span;
}

function reportSignature(report: Report, selected: boolean): string {
  return [report.status, report.type, report.address ?? "", report.lat, report.lng, selected ? 1 : 0].join("|");
}

interface MarkerEntry {
  marker: L.Marker;
  report: Report;
  signature: string;
}

/**
 * Leaflet map of reports, driven imperatively from React effects.
 *
 * Every effect here is safe to run more than once: React (and Next.js route
 * <Activity>) runs effect cleanups when a page is hidden and re-runs setup when it
 * becomes visible again, so the map is created in an effect and fully removed in its
 * cleanup instead of relying on a library-owned map lifecycle.
 */
export default function LeafletReportMap({
  reports,
  selectedId = null,
  onSelect,
  interactive = true,
  compact = false,
}: ReportMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<number, MarkerEntry>>(new Map());
  const onSelectRef = useRef(onSelect);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Create the map (and tear it down on hide/unmount).
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, {
      center: KARACHI_CENTER,
      zoom: compact ? 11 : 12,
      minZoom: 10,
      maxZoom: 18,
      zoomControl: interactive,
      scrollWheelZoom: interactive,
      dragging: interactive,
      doubleClickZoom: interactive,
      touchZoom: interactive,
      keyboard: interactive,
      boxZoom: interactive,
      attributionControl: true,
    });
    mapRef.current = map;
    const markers = new Map<number, MarkerEntry>();
    markersRef.current = markers;

    createBaseLayer().addTo(map);
    const stopObserving = observeMapSize(map, container);

    return () => {
      stopObserving();
      markers.clear();
      if (mapRef.current === map) mapRef.current = null;
      map.remove();
    };
  }, [compact, interactive]);

  // Add, update and remove pins without recreating the map.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const entries = markersRef.current;
    const activeIds = new Set<number>();

    for (const report of reports) {
      activeIds.add(report.id);
      const selected = report.id === selectedId;
      const signature = reportSignature(report, selected);
      const existing = entries.get(report.id);

      if (!existing) {
        const marker = L.marker([report.lat, report.lng], {
          icon: pinIcon(report, selected),
          zIndexOffset: selected ? 1000 : 0,
        });
        marker.bindTooltip(tooltipElement(report), {
          className: "paani-tooltip",
          direction: "top",
          offset: [0, -4],
          opacity: 1,
        });
        const entry: MarkerEntry = { marker, report, signature };
        marker.on("click", () => {
          onSelectRef.current?.(entry.report);
        });
        marker.addTo(map);
        entries.set(report.id, entry);
        continue;
      }

      existing.report = report;
      if (existing.signature !== signature) {
        existing.signature = signature;
        existing.marker.setLatLng([report.lat, report.lng]);
        existing.marker.setIcon(pinIcon(report, selected));
        existing.marker.setZIndexOffset(selected ? 1000 : 0);
        existing.marker.setTooltipContent(tooltipElement(report));
      }
    }

    for (const [id, entry] of entries) {
      if (!activeIds.has(id)) {
        entry.marker.remove();
        entries.delete(id);
      }
    }
  }, [reports, selectedId, compact, interactive]);

  // Fly to the selected report when the selection changes.
  const selected = reports.find((report) => report.id === selectedId) ?? null;
  const selectedLat = selected?.lat ?? null;
  const selectedLng = selected?.lng ?? null;

  useEffect(() => {
    const map = mapRef.current;
    if (!map || selectedLat == null || selectedLng == null) return;
    map.flyTo([selectedLat, selectedLng], Math.max(map.getZoom(), 14), { duration: 0.65 });
  }, [selectedLat, selectedLng]);

  return <div ref={containerRef} className="h-full w-full" />;
}
