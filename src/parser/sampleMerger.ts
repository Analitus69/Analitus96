import type {
  CellMeasGsmRecord,
  CellMeasLteRecord,
  CellMeasNrRecord,
  CellMeasUmtsRecord,
  CiRecord,
  CqiRecord,
  DrateRecord,
  GenericStage2Record,
  GpsRecord,
  MergedSample,
  RlcRateRecord,
} from '../model/types';

interface Timestamped {
  timestampMs: number;
}

/**
 * Pencarian biner (O(log N)) untuk menemukan record terdekat dalam toleransi waktu (ms).
 */
export function findNearestByTime<T extends Timestamped>(
  sortedRecords: T[],
  targetMs: number,
  toleranceMs: number
): T | undefined {
  const len = sortedRecords.length;
  if (len === 0) return undefined;

  let lo = 0;
  let hi = len - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sortedRecords[mid].timestampMs < targetMs) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  let best: T | undefined;
  let bestDiff = Infinity;

  const candidates = [lo, lo - 1, lo + 1];
  for (const idx of candidates) {
    if (idx >= 0 && idx < len) {
      const diff = Math.abs(sortedRecords[idx].timestampMs - targetMs);
      if (diff <= toleranceMs && diff < bestDiff) {
        bestDiff = diff;
        best = sortedRecords[idx];
      }
    }
  }
  return best;
}

export interface MergeInput {
  logfileId: string;
  logfileName: string;
  gpsRecords: GpsRecord[];
  cellmeasLte: CellMeasLteRecord[];
  cellmeasUmts: CellMeasUmtsRecord[];
  cellmeasGsm: CellMeasGsmRecord[];
  cellmeasNr: CellMeasNrRecord[];
  ciRecords: CiRecord[];
  cqiRecords: CqiRecord[];
  drateRecords: DrateRecord[];
  rlcrateRecords: RlcRateRecord[];
  tadRecords: GenericStage2Record[];
  toleranceMs: number;
}

/**
 * Menggabungkan seluruh timeseries record RF ke tabel sampel utama berbasis GPS
 * menggunakan nearest-time join dengan toleransi default 1000 ms (1 detik).
 * Sampel tanpa GPS valid (0/kosong) tetap disimpan di LogGrid dengan hasValidGps = false.
 */
export function mergeNmfTimeseries(input: MergeInput): MergedSample[] {
  const {
    logfileId,
    logfileName,
    gpsRecords,
    cellmeasLte,
    cellmeasUmts,
    cellmeasGsm,
    cellmeasNr,
    ciRecords,
    cqiRecords,
    drateRecords,
    rlcrateRecords,
    tadRecords,
    toleranceMs,
  } = input;

  // Pastikan seluruh array terurut secara kronologis untuk binary search
  const lteSorted = [...cellmeasLte].sort((a, b) => a.timestampMs - b.timestampMs);
  const umtsSorted = [...cellmeasUmts].sort((a, b) => a.timestampMs - b.timestampMs);
  const gsmSorted = [...cellmeasGsm].sort((a, b) => a.timestampMs - b.timestampMs);
  const nrSorted = [...cellmeasNr].sort((a, b) => a.timestampMs - b.timestampMs);
  const ciSorted = [...ciRecords].sort((a, b) => a.timestampMs - b.timestampMs);
  const cqiSorted = [...cqiRecords].sort((a, b) => a.timestampMs - b.timestampMs);
  const drateSorted = [...drateRecords].sort((a, b) => a.timestampMs - b.timestampMs);
  const rlcSorted = [...rlcrateRecords].sort((a, b) => a.timestampMs - b.timestampMs);
  const tadSorted = [...tadRecords].sort((a, b) => a.timestampMs - b.timestampMs);

  // Jika file tidak memiliki record GPS sama sekali (mis. indoor walk-test 5G/4G),
  // gunakan timestamp CELLMEAS (LTE / NR / UMTS / GSM) dan DRATE tak terpasang agar LogGrid tetap terbaca penuh
  let anchors: GpsRecord[];
  if (gpsRecords.length > 0) {
    anchors = gpsRecords;
  } else {
    const primaryCellMeas =
      lteSorted.length > 0
        ? lteSorted
        : nrSorted.length > 0
          ? nrSorted
          : umtsSorted.length > 0
            ? umtsSorted
            : gsmSorted;

    const baseAnchors: GpsRecord[] = primaryCellMeas.map((c) => ({
      timestampMs: c.timestampMs,
      timeStr: c.timeStr,
      dateStr: '',
      lon: 0,
      lat: 0,
      hasValidGps: false,
      rawLineIndex: c.rawLineIndex,
    }));

    // Tambahkan anchor dari NR yang jauh dari LTE (jika ada) serta DRATE yang tidak dekat dengan CELLMEAS manapun
    const extraAnchors: GpsRecord[] = [];
    if (lteSorted.length > 0 && nrSorted.length > 0) {
      for (const n of nrSorted) {
        if (!findNearestByTime(baseAnchors, n.timestampMs, toleranceMs)) {
          extraAnchors.push({
            timestampMs: n.timestampMs,
            timeStr: n.timeStr,
            dateStr: '',
            lon: 0,
            lat: 0,
            hasValidGps: false,
            rawLineIndex: n.rawLineIndex,
          });
        }
      }
    }

    const combinedCellAnchors =
      extraAnchors.length > 0
        ? [...baseAnchors, ...extraAnchors].sort((a, b) => a.timestampMs - b.timestampMs)
        : baseAnchors;

    const drateExtraAnchors: GpsRecord[] = [];
    for (const d of drateSorted) {
      if (!findNearestByTime(combinedCellAnchors, d.timestampMs, toleranceMs)) {
        drateExtraAnchors.push({
          timestampMs: d.timestampMs,
          timeStr: d.timeStr,
          dateStr: '',
          lon: 0,
          lat: 0,
          hasValidGps: false,
          rawLineIndex: d.rawLineIndex,
        });
      }
    }

    anchors =
      drateExtraAnchors.length > 0
        ? [...combinedCellAnchors, ...drateExtraAnchors].sort(
            (a, b) => a.timestampMs - b.timestampMs
          )
        : combinedCellAnchors;
  }

  return anchors.map((gps, idx) => {
    const t = gps.timestampMs;
    const lte = findNearestByTime(lteSorted, t, toleranceMs);
    const umts = findNearestByTime(umtsSorted, t, toleranceMs);
    const gsm = findNearestByTime(gsmSorted, t, toleranceMs);
    const nr = findNearestByTime(nrSorted, t, toleranceMs);
    const ci = findNearestByTime(ciSorted, t, toleranceMs);
    const cqi = findNearestByTime(cqiSorted, t, toleranceMs);
    const drate = findNearestByTime(drateSorted, t, toleranceMs);
    const rlc = findNearestByTime(rlcSorted, t, toleranceMs);
    const tad = findNearestByTime(tadSorted, t, toleranceMs);

    const taVal =
      typeof tad?.parsedSummary?.timingAdvance === 'number'
        ? tad.parsedSummary.timingAdvance
        : undefined;

    return {
      index: idx + 1,
      id: `${logfileId}-s-${idx + 1}`,
      logfileId,
      logfileName,
      timestampMs: t,
      timestampIso: new Date(t).toISOString(),
      timeStr: gps.timeStr,
      dateStr: gps.dateStr,
      lon: gps.lon,
      lat: gps.lat,
      altitude: gps.altitude,
      hasValidGps: gps.hasValidGps,

      earfcn: lte?.earfcn,
      servingBand: lte?.band,
      pci: lte?.pci,
      rssi: lte?.rssi,
      rsrp: lte?.rsrp,
      rsrq: lte?.rsrq,
      sinr: ci?.sinr,
      phyThroughputDlMbps: cqi?.phyThroughputDlMbps,
      appThroughputDlMbps: drate?.appThroughputDlMbps,
      cqi: cqi?.cqi,
      ta: taVal,
      neighbors: lte?.neighbors ?? [],

      uarfcn: umts?.uarfcn,
      sc: umts?.sc,
      rscp: umts?.rscp,
      ecno: umts?.ecno,
      thpDl3gMbps: rlc?.throughputDlMbps,

      arfcn: gsm?.arfcn,
      bsic: gsm?.bsic,
      rxlev: gsm?.rxlev,

      nrBand: nr?.band,
      nrArfcn: nr?.nrarfcn,
      nrPci: nr?.pci,
      nrRsrp: nr?.ssRsrpServingBeam,
      nrRsrpNthBest: nr?.ssRsrpNthBest,
      nrRsrpSs: nr?.ssRsrp,
      nrRsrq: nr?.ssRsrq,
      nrSinr: nr?.ssSinr,
      nrRssi: nr?.rssi,
      nrAppThroughputDlMbps: drate?.appThroughputDlMbps,
      nrBlocks: nr?.blocks,
    };
  });
}
