import type { GeoPoint } from '../types.ts';
export interface LocationPreset {
  state: 'Andhra Pradesh' | 'Telangana';
  district: string;
  villages: Array<{ name: string; lat: number; lng: number }>;
}

export const LOCATION_PRESETS: LocationPreset[] = [
  {
    state: 'Andhra Pradesh',
    district: 'Guntur',
    villages: [
      { name: 'Tenali', lat: 16.2428, lng: 80.64 },
      { name: 'Mangalagiri', lat: 16.4307, lng: 80.5681 },
      { name: 'Prathipadu', lat: 16.2082, lng: 80.3358 },
      { name: 'Ponnur', lat: 16.0715, lng: 80.5519 },
    ],
  },
  {
    state: 'Andhra Pradesh',
    district: 'NTR (Vijayawada)',
    villages: [
      { name: 'Ibrahimpatnam', lat: 16.5829, lng: 80.5257 },
      { name: 'Mylavaram', lat: 16.7623, lng: 80.6442 },
      { name: 'Nandigama', lat: 16.7745, lng: 80.2896 },
    ],
  },
  {
    state: 'Andhra Pradesh',
    district: 'Kurnool',
    villages: [
      { name: 'Adoni', lat: 15.6279, lng: 77.2749 },
      { name: 'Kodumur', lat: 15.6914, lng: 77.771 },
      { name: 'Yemmiganur', lat: 15.7742, lng: 77.4844 },
    ],
  },
  {
    state: 'Andhra Pradesh',
    district: 'East Godavari',
    villages: [
      { name: 'Kovvur', lat: 17.0185, lng: 81.7279 },
      { name: 'Mandapeta', lat: 16.8669, lng: 81.9292 },
      { name: 'Korukonda', lat: 17.1636, lng: 81.7875 },
    ],
  },
  {
    state: 'Telangana',
    district: 'Warangal',
    villages: [
      { name: 'Parkal', lat: 18.1982, lng: 79.701 },
      { name: 'Narsampet', lat: 17.928, lng: 79.895 },
      { name: 'Geesugonda', lat: 17.9599, lng: 79.6694 },
    ],
  },
  {
    state: 'Telangana',
    district: 'Khammam',
    villages: [
      { name: 'Madhira', lat: 16.9242, lng: 80.3698 },
      { name: 'Wyra', lat: 17.2007, lng: 80.3496 },
      { name: 'Kusumanchi', lat: 17.2206, lng: 79.9616 },
    ],
  },
  {
    state: 'Telangana',
    district: 'Nizamabad',
    villages: [
      { name: 'Armoor', lat: 18.7897, lng: 78.289 },
      { name: 'Bodhan', lat: 18.6621, lng: 77.8998 },
      { name: 'Balkonda', lat: 18.8869, lng: 78.3484 },
    ],
  },
  {
    state: 'Telangana',
    district: 'Adilabad',
    villages: [
      { name: 'Utnoor', lat: 19.3738, lng: 78.7796 },
      { name: 'Boath', lat: 19.3492, lng: 78.3168 },
      { name: 'Tamsi', lat: 19.7263, lng: 78.4193 },
    ],
  },
];

export function calculateDistanceKm(from: GeoPoint, to: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371; // Earth radius km
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(from.lat)) *
      Math.cos(toRad(to.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // Multiply by 1.22 road-curvature factor so distances approximate rural road travel
  return Math.round(R * c * 1.22 * 10) / 10;
}

export function resolveLocationCoordinates(
  state?: string,
  district?: string,
  village?: string,
  explicit?: Partial<GeoPoint>
): GeoPoint {
  if (
    explicit &&
    typeof explicit.lat === 'number' &&
    typeof explicit.lng === 'number' &&
    Number.isFinite(explicit.lat) &&
    Number.isFinite(explicit.lng) &&
    explicit.lat >= -90 &&
    explicit.lat <= 90 &&
    explicit.lng >= -180 &&
    explicit.lng <= 180
  ) {
    return { lat: explicit.lat, lng: explicit.lng };
  }

  const preset = LOCATION_PRESETS.find(
    (p) =>
      (!state || p.state.toLowerCase() === state.toLowerCase()) &&
      (!district || p.district.toLowerCase().includes(district.toLowerCase()))
  );
  if (preset) {
    const foundVillage = preset.villages.find(
      (v) => village && v.name.toLowerCase() === village.toLowerCase()
    );
    return foundVillage
      ? { lat: foundVillage.lat, lng: foundVillage.lng }
      : { lat: preset.villages[0].lat, lng: preset.villages[0].lng };
  }
  // Default central point: Tenali / Guntur agricultural belt
  return { lat: 16.2428, lng: 80.64 };
}
