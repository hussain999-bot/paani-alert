export interface LatLng {
  lat: number;
  lng: number;
}

export interface LocationMapProps {
  value: LatLng | null;
  onChange: (value: LatLng) => void;
  height?: number;
}
