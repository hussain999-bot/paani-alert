export const KARACHI_CENTER: [number, number] = [24.8607, 67.0011];

export const KARACHI_BOUNDS = {
  minLat: 24.6,
  maxLat: 25.4,
  minLng: 66.6,
  maxLng: 67.6,
};

export function isInKarachi(lat: number, lng: number): boolean {
  return (
    lat >= KARACHI_BOUNDS.minLat &&
    lat <= KARACHI_BOUNDS.maxLat &&
    lng >= KARACHI_BOUNDS.minLng &&
    lng <= KARACHI_BOUNDS.maxLng
  );
}

export function getBrowserPosition(): Promise<{ lat: number; lng: number; accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      reject(new Error("Location is not supported by this browser. Tap the map to drop the pin instead."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        }),
      (error) => {
        const messages: Record<number, string> = {
          1: "Location permission was denied. You can still tap the map to place the pin.",
          2: "Your location is unavailable right now. Tap the map to place the pin instead.",
          3: "Finding your location took too long. Try again or tap the map to place the pin.",
        };
        reject(new Error(messages[error.code] ?? "Could not get your location. Tap the map to place the pin."));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  });
}

/** Free OpenStreetMap reverse geocoding. Best-effort: returns null when unavailable. */
export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      { headers: { Accept: "application/json" }, signal: controller.signal },
    );
    clearTimeout(timer);
    if (!response.ok) return null;
    const data = await response.json();
    const address = data?.address ?? {};
    const parts = [
      address.road || address.pedestrian || address.neighbourhood,
      address.suburb || address.neighbourhood || address.residential,
      address.city_district || address.city || address.town,
    ].filter(Boolean);
    const unique = Array.from(new Set(parts.map((part: string) => String(part).trim())));
    if (unique.length) return unique.join(", ");
    if (typeof data?.display_name === "string") return String(data.display_name).split(",").slice(0, 3).join(", ").trim();
    return null;
  } catch {
    return null;
  }
}
