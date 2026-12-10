import { formatParamValue, getSampleParamValue } from '../model/colorSets';
import type { MergedSample, PlotParamKey } from '../model/types';

export type MapToolId =
  | 'select'
  | 'pan'
  | 'zoom-in'
  | 'zoom-out'
  | 'center'
  | 'distance'
  | 'polygon';

export type LatLngTuple = [number, number];

const EARTH_RADIUS_M = 6378137;
const DEG_TO_RAD = Math.PI / 180;

export function haversineDistanceMeters(a: LatLngTuple, b: LatLngTuple): number {
  const dLat = (b[0] - a[0]) * DEG_TO_RAD;
  const dLng = (b[1] - a[1]) * DEG_TO_RAD;
  const lat1 = a[0] * DEG_TO_RAD;
  const lat2 = b[0] * DEG_TO_RAD;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function computePolylineDistanceMeters(points: LatLngTuple[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistanceMeters(points[i - 1], points[i]);
  }
  return total;
}

export function computePolygonPerimeterMeters(points: LatLngTuple[]): number {
  if (points.length < 2) return 0;
  let total = computePolylineDistanceMeters(points);
  if (points.length >= 3) {
    total += haversineDistanceMeters(points[points.length - 1], points[0]);
  }
  return total;
}

/**
 * Luas poligon geodesik (m²) menggunakan rumus spherical excess (Chamberlain & Duquette).
 */
export function computePolygonAreaSqMeters(points: LatLngTuple[]): number {
  const n = points.length;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const lon1 = p1[1] * DEG_TO_RAD;
    const lon3 = p3[1] * DEG_TO_RAD;
    const lat2 = p2[0] * DEG_TO_RAD;
    sum += (lon3 - lon1) * Math.sin(lat2);
  }
  return Math.abs((sum * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

export function computePolygonCentroid(points: LatLngTuple[]): LatLngTuple {
  if (points.length === 0) return [0, 0];
  let latSum = 0;
  let lngSum = 0;
  for (const [lat, lng] of points) {
    latSum += lat;
    lngSum += lng;
  }
  return [latSum / points.length, lngSum / points.length];
}

export function isPointInPolygon(
  lat: number,
  lng: number,
  polygon: LatLngTuple[]
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const yi = polygon[i][0];
    const xi = polygon[i][1];
    const yj = polygon[j][0];
    const xj = polygon[j][1];

    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters < 1000) {
    return meters < 10 ? `${meters.toFixed(1)} m` : `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatArea(sqMeters: number): string {
  if (!Number.isFinite(sqMeters) || sqMeters < 0) return '0 m²';
  if (sqMeters < 10_000) {
    return `${Math.round(sqMeters).toLocaleString('id-ID')} m²`;
  }
  if (sqMeters < 1_000_000) {
    return `${(sqMeters / 10_000).toFixed(2)} ha`;
  }
  return `${(sqMeters / 1_000_000).toFixed(3)} km²`;
}

export interface PolygonRfStats {
  sampleCount: number;
  avgRsrp: number | null;
  avgSinr: number | null;
  activeParamAvgLabel: string | null;
}

export function computePolygonRfStats(
  polygon: LatLngTuple[],
  samples: MergedSample[],
  activeParam: PlotParamKey | null
): PolygonRfStats {
  let count = 0;
  let rsrpSum = 0;
  let rsrpN = 0;
  let sinrSum = 0;
  let sinrN = 0;
  let activeSum = 0;
  let activeN = 0;

  for (const s of samples) {
    if (!s.hasValidGps) continue;
    if (!isPointInPolygon(s.lat, s.lon, polygon)) continue;
    count++;
    if (s.rsrp !== undefined) {
      rsrpSum += s.rsrp;
      rsrpN++;
    }
    if (s.sinr !== undefined) {
      sinrSum += s.sinr;
      sinrN++;
    }
    if (activeParam) {
      const val = getSampleParamValue(s, activeParam);
      if (typeof val === 'number' && Number.isFinite(val)) {
        activeSum += val;
        activeN++;
      }
    }
  }

  return {
    sampleCount: count,
    avgRsrp: rsrpN > 0 ? rsrpSum / rsrpN : null,
    avgSinr: sinrN > 0 ? sinrSum / sinrN : null,
    activeParamAvgLabel:
      activeParam && activeN > 0 ? formatParamValue(activeSum / activeN, activeParam) : null,
  };
}
