import { normalizeBandLabel } from '../model/bandUtils';
import type {
  BtsCell,
  BtsMatchResult,
  MergedSample,
  NeighborWithBts,
} from '../model/types';

const EARTH_RADIUS_M = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Jarak Haversine antar dua titik koordinat (dalam meter).
 */
export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/**
 * Bearing dari titik 1 (BTS) ke titik 2 (sampel), 0..360 derajat (0 = Utara).
 */
export function computeBearingDegrees(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.cos(toRad(lng2 - lng1));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Selisih sudut terkecil antara dua sudut (0..180 derajat).
 */
export function angularDifference(a: number, b: number): number {
  const diff = Math.abs(((a - b) % 360 + 540) % 360 - 180);
  return diff;
}

/**
 * Menghitung titik tujuan pada jarak (meter) dan bearing (derajat) dari titik asal.
 * Dipakai untuk menggambar juring (wedge) sektor BTS di Leaflet.
 */
export function destinationPoint(
  lat: number,
  lng: number,
  distanceMeters: number,
  bearingDeg: number
): [number, number] {
  const angDist = distanceMeters / EARTH_RADIUS_M;
  const brng = toRad(bearingDeg);
  const lat1 = toRad(lat);
  const lng1 = toRad(lng);

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angDist) +
      Math.cos(lat1) * Math.sin(angDist) * Math.cos(brng)
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(angDist) * Math.cos(lat1),
      Math.cos(angDist) - Math.sin(lat1) * Math.sin(lat2)
    );

  return [toDeg(lat2), toDeg(lng2)];
}

/**
 * Menghasilkan daftar koordinat poligon juring (wedge) sektor BTS.
 */
export function buildSectorWedgePoints(
  cell: BtsCell,
  radiusMeters = 85,
  steps = 8
): [number, number][] {
  const halfBw = Math.max(10, Math.min(180, cell.beamWidth || 65)) / 2;
  const startAngle = cell.azimuth - halfBw;
  const endAngle = cell.azimuth + halfBw;
  const points: [number, number][] = [[cell.lat, cell.lng]];

  for (let i = 0; i <= steps; i++) {
    const angle = startAngle + ((endAngle - startAngle) * i) / steps;
    points.push(destinationPoint(cell.lat, cell.lng, radiusMeters, angle));
  }
  points.push([cell.lat, cell.lng]);
  return points;
}

/**
 * Mencocokkan PCI + EARFCN/Band terhadap database BTS.
 * Bila terdapat beberapa kandidat (PCI collision), pilih yang paling dekat secara jarak
 * dan azimuth-nya paling mengarah ke sampel.
 */
export function matchBtsCell(
  sampleLat: number,
  sampleLng: number,
  pci: number | undefined,
  earfcn: number | undefined,
  band: string | undefined,
  btsCells: BtsCell[],
  prefer5g = false
): BtsMatchResult | undefined {
  if (pci === undefined || pci === null || btsCells.length === 0) return undefined;

  const targetBand = normalizeBandLabel(band, earfcn);
  const is5gCell = (c: BtsCell) =>
    c.tech === '5G' ||
    /^(N\d+|NR|5G)/i.test(c.band) ||
    (c.earfcn !== undefined && c.earfcn >= 100000);

  // Tahap 1: cocokkan PCI + EARFCN/NR-ARFCN persis
  let candidates = btsCells.filter(
    (c) => c.pci === pci && earfcn !== undefined && c.earfcn === earfcn
  );

  // Tahap 2: cocokkan PCI + Band
  if (candidates.length === 0 && targetBand !== 'Unknown') {
    candidates = btsCells.filter(
      (c) => c.pci === pci && c.band.toUpperCase() === targetBand.toUpperCase()
    );
  }

  // Tahap 2b: bila mencocokkan 5G NR, prioritaskan sektor BTS bertipe 5G dengan PCI sama
  if (candidates.length === 0 && prefer5g) {
    candidates = btsCells.filter((c) => c.pci === pci && is5gCell(c));
  }

  // Tahap 3: fallback cocokkan PCI saja
  if (candidates.length === 0) {
    candidates = btsCells.filter((c) => c.pci === pci);
  }

  if (candidates.length === 0) return undefined;

  const collisionCount = candidates.length;
  let best: BtsMatchResult | undefined;

  for (const cell of candidates) {
    const distanceMeters = haversineDistanceMeters(
      cell.lat,
      cell.lng,
      sampleLat,
      sampleLng
    );
    const bearingFromBts = computeBearingDegrees(
      cell.lat,
      cell.lng,
      sampleLat,
      sampleLng
    );
    const azimuthDelta = angularDifference(cell.azimuth, bearingFromBts);
    const isBackLobe = azimuthDelta > 90;

    // Skor gabungan: jarak (meter) + penalti deviasi azimuth (setara 12 meter per derajat deviasi di luar half-beamwidth)
    const halfBw = (cell.beamWidth || 65) / 2;
    const outOfBeamDeg = Math.max(0, azimuthDelta - halfBw);
    const score = distanceMeters + outOfBeamDeg * 12;

    if (!best || score < best.score) {
      best = {
        cell,
        distanceMeters,
        bearingFromBts,
        azimuthDelta,
        isBackLobe,
        score,
        collisionCount,
      };
    }
  }

  return best;
}

export function matchSampleServingAndNeighbors(
  sample: MergedSample,
  btsCells: BtsCell[]
): {
  servingMatch?: BtsMatchResult;
  nrServingMatch?: BtsMatchResult;
  neighborsWithBts: NeighborWithBts[];
  nrNeighborsWithBts: NeighborWithBts[];
  isPciUnmatched: boolean;
  isNrPciUnmatched: boolean;
} {
  const servingMatch = sample.hasValidGps
    ? matchBtsCell(
        sample.lat,
        sample.lon,
        sample.pci,
        sample.earfcn,
        sample.servingBand,
        btsCells,
        false
      )
    : undefined;

  const nrServingMatch = sample.hasValidGps
    ? matchBtsCell(
        sample.lat,
        sample.lon,
        sample.nrPci,
        sample.nrArfcn,
        sample.nrBand,
        btsCells,
        true
      )
    : undefined;

  const neighborsWithBts: NeighborWithBts[] = sample.neighbors.map((n) => ({
    ...n,
    matchedBts: sample.hasValidGps
      ? matchBtsCell(sample.lat, sample.lon, n.pci, n.earfcn, n.band, btsCells, false)
      : undefined,
  }));

  const nrNeighborsWithBts: NeighborWithBts[] = (sample.nrBlocks ?? [])
    .filter((b) => !b.isServingBeam && b.pci !== undefined && b.pci !== sample.nrPci)
    .map((b) => ({
      cellType: b.cellType ?? 2,
      earfcn: b.nrarfcn,
      band: b.band,
      pci: b.pci!,
      rsrp: b.ssRsrp,
      rsrq: b.ssRsrq,
      matchedBts: sample.hasValidGps
        ? matchBtsCell(sample.lat, sample.lon, b.pci, b.nrarfcn, b.band, btsCells, true)
        : undefined,
    }));

  const isPciUnmatched =
    btsCells.length > 0 &&
    sample.pci !== undefined &&
    sample.hasValidGps &&
    !servingMatch;

  const isNrPciUnmatched =
    btsCells.length > 0 &&
    sample.nrPci !== undefined &&
    sample.hasValidGps &&
    !nrServingMatch;

  return {
    servingMatch,
    nrServingMatch,
    neighborsWithBts,
    nrNeighborsWithBts,
    isPciUnmatched,
    isNrPciUnmatched,
  };
}
