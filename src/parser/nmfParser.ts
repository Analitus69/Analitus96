import { earfcnToBand, nrBandFromCodeAndArfcn } from '../model/bandUtils';
import type {
  CellMeasGsmRecord,
  CellMeasLteRecord,
  CellMeasNrRecord,
  CellMeasUmtsRecord,
  CiRecord,
  CqiRecord,
  DebugRecordSample,
  DrateRecord,
  GenericStage2Record,
  GpsRecord,
  NeighborCellMeas,
  NrCellMeasBlock,
  NrRsrpCategory,
  ParsedNmfResult,
  ParsedNmfStats,
  RlcRateRecord,
} from '../model/types';
import { DEFAULT_NMF_FIELD_MAP, type NmfFieldMap } from './fieldMap';
import { mergeNmfTimeseries } from './sampleMerger';

const STAGE2_CODES = new Set([
  'TAD',
  'HOI',
  'HOS',
  'HOA',
  'CHI',
  'MIMOMEAS',
  'PHRATE',
  'DEVI',
  'RRCSM',
]);

const MAX_DEBUG_PER_CODE = 8;

function parseOptionalNumber(raw?: string): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === '-') return undefined;
  const val = Number(trimmed);
  return Number.isFinite(val) ? val : undefined;
}

function parseTimeOfDayMs(timeStr: string): number | null {
  const m = timeStr.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  const ss = Number(m[3]);
  const ms = m[4] ? Number(m[4].padEnd(3, '0')) : 0;
  if (hh > 23 || mm > 59 || ss > 59) return null;
  return ((hh * 3600 + mm * 60 + ss) * 1000) + ms;
}

function parseStartDate(rawDate: string): { year: number; month: number; day: number; formatted: string } | null {
  const cleaned = rawDate.replace(/"/g, '').trim();
  // Format umum Nemo: dd.mm.yyyy atau dd/mm/yyyy atau yyyy-mm-dd
  let m = cleaned.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (m) {
    return {
      day: Number(m[1]),
      month: Number(m[2]),
      year: Number(m[3]),
      formatted: `${m[1]}.${m[2]}.${m[3]}`,
    };
  }
  m = cleaned.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) {
    return {
      day: Number(m[1]),
      month: Number(m[2]),
      year: Number(m[3]),
      formatted: `${m[1]}.${m[2]}.${m[3]}`,
    };
  }
  m = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    return {
      year: Number(m[1]),
      month: Number(m[2]),
      day: Number(m[3]),
      formatted: `${m[3]}.${m[2]}.${m[1]}`,
    };
  }
  return null;
}

function formatDateFromUtcMs(ms: number): string {
  const d = new Date(ms);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function isSmallInt(raw?: string): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!/^\d{1,2}$/.test(trimmed)) return false;
  const n = Number(trimmed);
  return n >= 0 && n <= 15;
}

function isStrictInt(raw?: string): boolean {
  if (!raw) return false;
  return /^\d+$/.test(raw.trim());
}

/**
 * Parser LTE CELLMEAS berbasis pola dinamis (tanpa offset blok tetap).
 * Mendukung panjang blok neighbor 9 field, 11 field, maupun ekstra field kosong setelah serving.
 * Pola tiap blok: [integer kecil opsional][carrier 5 digit berawalan 7][EARFCN numerik][PCI 0..503][RSSI][RSRP][RSRQ]
 */
export function parseCellMeasLteLine(
  cols: string[],
  timestampMs: number,
  timeStr: string,
  rawLineIndex: number,
  fieldMap: NmfFieldMap
): CellMeasLteRecord {
  const cfg = fieldMap.cellmeasLte;
  const carrierRegex = new RegExp(`^${cfg.carrierPrefix}\\d{${cfg.carrierDigits - cfg.carrierPrefix.length}}$`);
  const off = cfg.offsetsFromCarrier;

  const headerCellCount = parseOptionalNumber(cols[cfg.headerCellCountIdx]);
  const blocks: NeighborCellMeas[] = [];

  let i = 4;
  while (i < cols.length - 2) {
    const token = cols[i]?.trim() ?? '';
    if (carrierRegex.test(token)) {
      const earfcnStr = cols[i + off.earfcn]?.trim();
      const pciStr = cols[i + off.pci]?.trim();
      if (isStrictInt(earfcnStr) && isStrictInt(pciStr)) {
        const earfcn = Number(earfcnStr);
        const pci = Number(pciStr);
        if (earfcn >= 0 && earfcn <= 262143 && pci >= 0 && pci <= 503) {
          const prevToken = i > 4 ? cols[i - 1]?.trim() : undefined;
          const hasLeadingType = isSmallInt(prevToken);
          const cellType = hasLeadingType
            ? Number(prevToken)
            : blocks.length === 0
              ? 0
              : 1;

          const rssi = parseOptionalNumber(cols[i + off.rssi]);
          const rsrp = parseOptionalNumber(cols[i + off.rsrp]);
          const rsrq = parseOptionalNumber(cols[i + off.rsrq]);

          blocks.push({
            cellType,
            carrier: Number(token),
            earfcn,
            band: earfcnToBand(earfcn),
            pci,
            rssi,
            rsrp,
            rsrq,
          });

          // Lompat melewati 6 field blok yang baru dibaca agar nilai RSSI/RSRP/RSRQ tidak salah cocok
          i += Math.max(6, off.rsrq + 1);
          continue;
        }
      }
    }
    i++;
  }

  // Pisahkan serving cell (blok pertama atau cellType === 0) dan neighbor (detected set)
  let servingBlock: NeighborCellMeas | undefined;
  const neighbors: NeighborCellMeas[] = [];

  for (let b = 0; b < blocks.length; b++) {
    const blk = blocks[b];
    if (!servingBlock && (blk.cellType === 0 || b === 0)) {
      servingBlock = blk;
    } else {
      neighbors.push(blk);
    }
  }

  return {
    timestampMs,
    timeStr,
    system: 7,
    carrier: servingBlock?.carrier,
    earfcn: servingBlock?.earfcn,
    band: servingBlock?.band,
    pci: servingBlock?.pci,
    rssi: servingBlock?.rssi,
    rsrp: servingBlock?.rsrp,
    rsrq: servingBlock?.rsrq,
    neighbors,
    headerCellCount,
    parsedCellCount: blocks.length,
    rawLineIndex,
  };
}

/**
 * Parser 5G NR CELLMEAS (sys=9) berbasis jumlah blok & panjang field per blok dinamis.
 * Mencari blok Serving Beam berdasarkan field SS-SINR (+9) yang terisi (atau flag serving beam +12 = 1)
 * tanpa bergantung pada indeks blok tetap.
 * Kategori RSRP 5G:
 * - SS-RSRP Serving Beam (nilai utama RSRP 5G + sumber SS-SINR)
 * - SS-RSRP Nth Best (blok serving cellType=199 non-serving beam)
 * - SS-RSRP (blok neighbor/detected cell lain, mis. cellType=1000)
 */
export function parseCellMeasNrLine(
  cols: string[],
  timestampMs: number,
  timeStr: string,
  rawLineIndex: number,
  fieldMap: NmfFieldMap
): CellMeasNrRecord {
  const cfg = fieldMap.cellmeasNr;
  const off = cfg.offsets;
  const headerBlockCount = parseOptionalNumber(cols[cfg.blockCountIdx]);
  const rawFieldsPerBlock = parseOptionalNumber(cols[cfg.fieldsPerBlockIdx]);
  const fieldsPerBlock =
    rawFieldsPerBlock !== undefined && rawFieldsPerBlock >= 8
      ? Math.floor(rawFieldsPerBlock)
      : cfg.defaultFieldsPerBlock;

  const blocks: NrCellMeasBlock[] = [];
  const totalAvailableCols = Math.max(0, cols.length - cfg.blocksStartIdx);
  const inferredBlocks =
    fieldsPerBlock > 0 ? Math.ceil(totalAvailableCols / fieldsPerBlock) : 0;
  const blockCount =
    headerBlockCount !== undefined && headerBlockCount >= 0
      ? Math.floor(headerBlockCount)
      : inferredBlocks;

  for (let b = 0; b < blockCount; b++) {
    const base = cfg.blocksStartIdx + b * fieldsPerBlock;
    if (base >= cols.length) break;

    const cellType = parseOptionalNumber(cols[base + off.cellType]);
    const bandCode = parseOptionalNumber(cols[base + off.bandCode]);
    const nrarfcn = parseOptionalNumber(cols[base + off.nrarfcn]);
    const pci = parseOptionalNumber(cols[base + off.pci]);
    const beamSubtype = parseOptionalNumber(cols[base + off.beamSubtype]);
    const ssRsrp = parseOptionalNumber(cols[base + off.ssRsrp]);
    const ssRsrq = parseOptionalNumber(cols[base + off.ssRsrq]);
    const ssSinr = parseOptionalNumber(cols[base + off.ssSinr]);
    const rssi = parseOptionalNumber(cols[base + off.rssi]);
    const servingBeamFlag = parseOptionalNumber(cols[base + off.servingBeamFlag]);

    if (pci === undefined && ssRsrp === undefined && ssSinr === undefined) {
      continue;
    }

    const isServingBeam = ssSinr !== undefined || servingBeamFlag === 1;
    let category: NrRsrpCategory;
    if (isServingBeam) {
      category = 'SS-RSRP Serving Beam';
    } else if (cellType === cfg.servingCellType) {
      category = 'SS-RSRP Nth Best';
    } else {
      category = 'SS-RSRP';
    }

    blocks.push({
      cellType,
      bandCode,
      band: nrBandFromCodeAndArfcn(bandCode, nrarfcn),
      nrarfcn,
      pci,
      beamSubtype,
      ssRsrp,
      ssRsrq,
      ssSinr,
      rssi,
      isServingBeam,
      category,
    });
  }

  // Pilih blok Serving Beam utama (prioritaskan blok dengan SS-SINR terisi)
  const servingBlock =
    blocks.find((blk) => blk.ssSinr !== undefined) ??
    blocks.find((blk) => blk.isServingBeam);

  // SS-RSRP Nth Best (terbaik dari kategori Nth Best)
  let ssRsrpNthBest: number | undefined;
  // SS-RSRP (terbaik dari kategori SS-RSRP neighbor/detected)
  let ssRsrpOtherBest: number | undefined;

  for (const blk of blocks) {
    if (blk.category === 'SS-RSRP Nth Best' && blk.ssRsrp !== undefined) {
      if (ssRsrpNthBest === undefined || blk.ssRsrp > ssRsrpNthBest) {
        ssRsrpNthBest = blk.ssRsrp;
      }
    } else if (blk.category === 'SS-RSRP' && blk.ssRsrp !== undefined) {
      if (ssRsrpOtherBest === undefined || blk.ssRsrp > ssRsrpOtherBest) {
        ssRsrpOtherBest = blk.ssRsrp;
      }
    }
  }

  const fallbackMeta = servingBlock ?? blocks[0];

  return {
    timestampMs,
    timeStr,
    system: 9,
    band: fallbackMeta?.band,
    nrarfcn: fallbackMeta?.nrarfcn,
    pci: servingBlock?.pci ?? fallbackMeta?.pci,
    ssRsrpServingBeam: servingBlock?.ssRsrp,
    ssRsrpNthBest,
    ssRsrp: ssRsrpOtherBest,
    ssRsrq: servingBlock?.ssRsrq,
    ssSinr: servingBlock?.ssSinr,
    rssi: servingBlock?.rssi,
    blocks,
    headerBlockCount,
    fieldsPerBlock,
    rawLineIndex,
  };
}

export class NmfStreamParser {
  private readonly fileName: string;
  private readonly fileSize: number;
  private readonly fieldMap: NmfFieldMap;
  private readonly startPerfMs: number;

  private lineNumber = 0;
  private baseDateUtcMs = Date.UTC(2026, 0, 1);
  private startDateStr = '01.01.2026';
  private startTimeStr = '';
  private endTimeStr = '';
  private dayOffset = 0;
  private lastTimeOfDayMs: number | null = null;
  private midnightRollovers = 0;

  private recordCounts: Record<string, number> = {};
  private stage2Counts: Record<string, number> = {};
  private debugPerCodeCount: Record<string, number> = {};

  public gpsRecords: GpsRecord[] = [];
  public cellmeasLte: CellMeasLteRecord[] = [];
  public cellmeasUmts: CellMeasUmtsRecord[] = [];
  public cellmeasGsm: CellMeasGsmRecord[] = [];
  public cellmeasNr: CellMeasNrRecord[] = [];
  public ciRecords: CiRecord[] = [];
  public cqiRecords: CqiRecord[] = [];
  public drateRecords: DrateRecord[] = [];
  public rlcrateRecords: RlcRateRecord[] = [];
  public stage2Records: GenericStage2Record[] = [];
  public debugSamples: DebugRecordSample[] = [];

  private minLon: number | null = null;
  private maxLon: number | null = null;
  private minLat: number | null = null;
  private maxLat: number | null = null;
  private validGpsCount = 0;

  constructor(
    fileName: string,
    fileSize = 0,
    fieldMap: NmfFieldMap = DEFAULT_NMF_FIELD_MAP
  ) {
    this.fileName = fileName;
    this.fileSize = fileSize;
    this.fieldMap = fieldMap;
    this.startPerfMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  private pushDebug(code: string, rawLine: string, parsed: Record<string, unknown>) {
    const count = this.debugPerCodeCount[code] ?? 0;
    if (count < MAX_DEBUG_PER_CODE) {
      this.debugPerCodeCount[code] = count + 1;
      this.debugSamples.push({
        lineNumber: this.lineNumber,
        code,
        rawLine,
        parsed,
      });
    }
  }

  private resolveTimestamp(timeStr: string): { timestampMs: number; dateStr: string } | null {
    const todMs = parseTimeOfDayMs(timeStr);
    if (todMs === null) return null;

    // Tangani lewat tengah malam: jika waktu mundur lebih dari 1 jam, berarti hari + 1
    if (this.lastTimeOfDayMs !== null && todMs < this.lastTimeOfDayMs - 3_600_000) {
      this.dayOffset += 1;
      this.midnightRollovers += 1;
    }
    this.lastTimeOfDayMs = todMs;

    const timestampMs = this.baseDateUtcMs + this.dayOffset * 86_400_000 + todMs;
    const dateStr = formatDateFromUtcMs(timestampMs);

    if (!this.startTimeStr) this.startTimeStr = timeStr;
    this.endTimeStr = timeStr;

    return { timestampMs, dateStr };
  }

  public processLine(rawLine: string): void {
    this.lineNumber++;
    const line = rawLine.trim();
    if (!line) return;

    const cols = line.split(',');
    const code = cols[this.fieldMap.common.recordCode]?.trim() ?? '';
    if (!code) return;

    // Header records berawalan "#"
    if (code.startsWith('#')) {
      if (code === this.fieldMap.startHeader.code) {
        const dateToken = cols[this.fieldMap.startHeader.date] ?? cols[cols.length - 1] ?? '';
        const parsedDate = parseStartDate(dateToken);
        if (parsedDate) {
          this.baseDateUtcMs = Date.UTC(parsedDate.year, parsedDate.month - 1, parsedDate.day);
          this.startDateStr = parsedDate.formatted;
        }
        const startT = cols[this.fieldMap.startHeader.time]?.trim();
        if (startT) {
          const tod = parseTimeOfDayMs(startT);
          if (tod !== null) {
            this.lastTimeOfDayMs = tod;
            this.startTimeStr = startT;
          }
        }
        this.pushDebug('#START', line, {
          startDate: this.startDateStr,
          startTime: startT,
        });
      }
      return;
    }

    this.recordCounts[code] = (this.recordCounts[code] ?? 0) + 1;

    const timeStr = cols[this.fieldMap.common.time]?.trim() ?? '';
    const resolved = this.resolveTimestamp(timeStr);
    if (!resolved) return;

    const { timestampMs, dateStr } = resolved;
    const sysCode = parseOptionalNumber(cols[this.fieldMap.common.system]);

    // 1. GPS record
    if (code === 'GPS') {
      const lon = parseOptionalNumber(cols[this.fieldMap.gps.longitude]);
      const lat = parseOptionalNumber(cols[this.fieldMap.gps.latitude]);
      const altitude = parseOptionalNumber(cols[this.fieldMap.gps.altitude]);

      const hasValidGps =
        lon !== undefined &&
        lat !== undefined &&
        !(lon === 0 && lat === 0) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lon) <= 180;

      if (hasValidGps) {
        this.validGpsCount++;
        if (this.minLon === null || lon < this.minLon) this.minLon = lon;
        if (this.maxLon === null || lon > this.maxLon) this.maxLon = lon;
        if (this.minLat === null || lat < this.minLat) this.minLat = lat;
        if (this.maxLat === null || lat > this.maxLat) this.maxLat = lat;
      }

      const rec: GpsRecord = {
        timestampMs,
        timeStr,
        dateStr,
        lon: lon ?? 0,
        lat: lat ?? 0,
        altitude,
        hasValidGps,
        rawLineIndex: this.lineNumber,
      };
      this.gpsRecords.push(rec);
      this.pushDebug('GPS', line, {
        time: timeStr,
        date: dateStr,
        longitude: lon,
        latitude: lat,
        altitude,
        hasValidGps,
      });
      return;
    }

    // 2. CELLMEAS record (LTE=7, UMTS=5, GSM=1, NR=8)
    if (code === 'CELLMEAS') {
      if (sysCode === this.fieldMap.systemCodes.lte) {
        const rec = parseCellMeasLteLine(
          cols,
          timestampMs,
          timeStr,
          this.lineNumber,
          this.fieldMap
        );
        this.cellmeasLte.push(rec);
        this.pushDebug('CELLMEAS (LTE)', line, {
          time: timeStr,
          earfcn: rec.earfcn,
          band: rec.band,
          pci: rec.pci,
          rssi: rec.rssi,
          rsrp: rec.rsrp,
          rsrq: rec.rsrq,
          neighborCount: rec.neighbors.length,
          headerCellCount: rec.headerCellCount,
          parsedCellCount: rec.parsedCellCount,
        });
      } else if (sysCode === this.fieldMap.systemCodes.umts) {
        const u = this.fieldMap.cellmeasUmts;
        const rec: CellMeasUmtsRecord = {
          timestampMs,
          timeStr,
          system: 5,
          uarfcn: parseOptionalNumber(cols[u.uarfcn]),
          sc: parseOptionalNumber(cols[u.sc]),
          rscp: parseOptionalNumber(cols[u.rscp]),
          ecno: parseOptionalNumber(cols[u.ecno]),
          rawLineIndex: this.lineNumber,
        };
        this.cellmeasUmts.push(rec);
        this.pushDebug('CELLMEAS (3G)', line, { ...rec });
      } else if (sysCode === this.fieldMap.systemCodes.gsm) {
        const g = this.fieldMap.cellmeasGsm;
        const rec: CellMeasGsmRecord = {
          timestampMs,
          timeStr,
          system: 1,
          arfcn: parseOptionalNumber(cols[g.arfcn]),
          bsic: cols[g.bsic]?.trim() || undefined,
          rxlev: parseOptionalNumber(cols[g.rxlev]),
          rawLineIndex: this.lineNumber,
        };
        this.cellmeasGsm.push(rec);
        this.pushDebug('CELLMEAS (2G)', line, { ...rec });
      } else if (sysCode === this.fieldMap.systemCodes.nr) {
        const rec = parseCellMeasNrLine(
          cols,
          timestampMs,
          timeStr,
          this.lineNumber,
          this.fieldMap
        );
        this.cellmeasNr.push(rec);
        this.pushDebug('CELLMEAS (5G NR)', line, {
          time: timeStr,
          band: rec.band,
          nrarfcn: rec.nrarfcn,
          pci: rec.pci,
          ssRsrpServingBeam: rec.ssRsrpServingBeam,
          ssRsrpNthBest: rec.ssRsrpNthBest,
          ssRsrp: rec.ssRsrp,
          ssRsrq: rec.ssRsrq,
          ssSinr: rec.ssSinr,
          blockCount: rec.blocks.length,
        });
      }
      return;
    }

    // 3. CI record (4G SINR)
    if (code === 'CI' && sysCode === this.fieldMap.systemCodes.lte) {
      const sinr = parseOptionalNumber(cols[this.fieldMap.ci.sinr]);
      const carrierIndex = parseOptionalNumber(cols[this.fieldMap.ci.carrierOrAntennaIdx]);
      const antennaSinrs: number[] = [];
      for (let k = this.fieldMap.ci.extraAntennaStartIdx; k < cols.length; k++) {
        const v = parseOptionalNumber(cols[k]);
        if (v !== undefined) antennaSinrs.push(v);
      }
      const rec: CiRecord = {
        timestampMs,
        timeStr,
        system: 7,
        carrierIndex,
        sinr,
        antennaSinrs: antennaSinrs.length > 0 ? antennaSinrs : undefined,
        rawLineIndex: this.lineNumber,
      };
      this.ciRecords.push(rec);
      this.pushDebug('CI (LTE SINR)', line, {
        time: timeStr,
        carrierOrAnt: carrierIndex,
        sinr,
        extraAntennas: antennaSinrs,
      });
      return;
    }

    // 4. CQI record (4G PHY / PDSCH DL Throughput)
    if (code === 'CQI' && sysCode === this.fieldMap.systemCodes.lte) {
      const bps = parseOptionalNumber(cols[this.fieldMap.cqi.phyThroughputDlBps]);
      const mbps = bps !== undefined ? bps / 1_000_000 : undefined;
      const cqi = parseOptionalNumber(cols[this.fieldMap.cqi.cqiValue]);
      const rec: CqiRecord = {
        timestampMs,
        timeStr,
        system: 7,
        phyThroughputDlBps: bps,
        phyThroughputDlMbps: mbps,
        cqi,
        rawLineIndex: this.lineNumber,
      };
      this.cqiRecords.push(rec);
      this.pushDebug('CQI (PHY THP)', line, {
        time: timeStr,
        cqi,
        phyThroughputDlBps: bps,
        phyThroughputDlMbps: mbps !== undefined ? Number(mbps.toFixed(3)) : undefined,
      });
      return;
    }

    // 5. DRATE record (App. rate DL)
    if (code === 'DRATE') {
      const bps = parseOptionalNumber(cols[this.fieldMap.drate.appThroughputDlBps]);
      const mbps = bps !== undefined ? bps / 1_000_000 : undefined;
      const rec: DrateRecord = {
        timestampMs,
        timeStr,
        system: sysCode,
        appThroughputDlBps: bps,
        appThroughputDlMbps: mbps,
        rawLineIndex: this.lineNumber,
      };
      this.drateRecords.push(rec);
      this.pushDebug('DRATE (App THP)', line, {
        time: timeStr,
        system: sysCode,
        appThroughputDlBps: bps,
        appThroughputDlMbps: mbps !== undefined ? Number(mbps.toFixed(3)) : undefined,
      });
      return;
    }

    // 6. RLCRATE record (3G UMTS DL Throughput)
    if (code === 'RLCRATE' && sysCode === this.fieldMap.systemCodes.umts) {
      const bps = parseOptionalNumber(cols[this.fieldMap.rlcrate.throughputDlBps]);
      const mbps = bps !== undefined ? bps / 1_000_000 : undefined;
      const rec: RlcRateRecord = {
        timestampMs,
        timeStr,
        system: 5,
        throughputDlBps: bps,
        throughputDlMbps: mbps,
        rawLineIndex: this.lineNumber,
      };
      this.rlcrateRecords.push(rec);
      this.pushDebug('RLCRATE (3G THP)', line, {
        time: timeStr,
        throughputDlMbps: mbps,
      });
      return;
    }

    // 7. Record tahap 2: TAD, HOI, HOS, HOA, CHI, MIMOMEAS, PHRATE, DEVI, RRCSM
    if (STAGE2_CODES.has(code)) {
      this.stage2Counts[code] = (this.stage2Counts[code] ?? 0) + 1;
      const parsedSummary: Record<string, string | number | undefined> = {
        system: sysCode,
      };
      if (code === 'TAD') {
        parsedSummary.timingAdvance = parseOptionalNumber(cols[this.fieldMap.tad.timingAdvance]);
      } else if (code === 'PHRATE') {
        const bps = parseOptionalNumber(cols[this.fieldMap.phrate.phyRateDlBps]);
        parsedSummary.phyRateDlBps = bps;
        parsedSummary.phyRateDlMbps = bps !== undefined ? Number((bps / 1_000_000).toFixed(3)) : undefined;
      } else if (code === 'HOI' || code === 'HOS' || code === 'HOA') {
        parsedSummary.hoType = cols[4]?.trim() || undefined;
        parsedSummary.targetPci = parseOptionalNumber(cols[5]);
      } else if (code === 'RRCSM') {
        parsedSummary.messageName = cols[5]?.trim() || cols[4]?.trim() || undefined;
      } else if (code === 'CHI') {
        parsedSummary.channel = parseOptionalNumber(cols[4]);
        parsedSummary.bandwidth = cols[5]?.trim() || undefined;
      }

      // Simpan record TAD penuh untuk join TA; untuk record tahap 2 lain simpan ringan agar hemat memori di file 100+ MB
      if (code === 'TAD' || this.stage2Records.length < 25000) {
        this.stage2Records.push({
          code: code as GenericStage2Record['code'],
          timestampMs,
          timeStr,
          system: sysCode,
          fields: cols.slice(3, 12),
          parsedSummary,
          rawLineIndex: this.lineNumber,
        });
      }

      this.pushDebug(code, line, {
        time: timeStr,
        ...parsedSummary,
      });
    }
  }

  public finalize(logfileId: string): ParsedNmfResult {
    const endPerfMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const samples = mergeNmfTimeseries({
      logfileId,
      logfileName: this.fileName,
      gpsRecords: this.gpsRecords,
      cellmeasLte: this.cellmeasLte,
      cellmeasUmts: this.cellmeasUmts,
      cellmeasGsm: this.cellmeasGsm,
      cellmeasNr: this.cellmeasNr,
      ciRecords: this.ciRecords,
      cqiRecords: this.cqiRecords,
      drateRecords: this.drateRecords,
      rlcrateRecords: this.rlcrateRecords,
      tadRecords: this.stage2Records.filter((r) => r.code === 'TAD'),
      toleranceMs: this.fieldMap.joinToleranceMs,
    });

    const stats: ParsedNmfStats = {
      totalLines: this.lineNumber,
      startDate: this.startDateStr,
      startTime: this.startTimeStr || '00:00:00.000',
      endTime: this.endTimeStr || '00:00:00.000',
      gpsCount: this.gpsRecords.length,
      validGpsCount: this.validGpsCount,
      minLon: this.minLon,
      maxLon: this.maxLon,
      minLat: this.minLat,
      maxLat: this.maxLat,
      recordCounts: { ...this.recordCounts },
      cellmeasLteCount: this.cellmeasLte.length,
      cellmeasUmtsCount: this.cellmeasUmts.length,
      cellmeasGsmCount: this.cellmeasGsm.length,
      cellmeasNrCount: this.cellmeasNr.length,
      cqiCount: this.cqiRecords.length,
      phrateCount: this.stage2Counts['PHRATE'] ?? 0,
      drateCount: this.drateRecords.length,
      ciCount: this.ciRecords.length,
      midnightRollovers: this.midnightRollovers,
      parseDurationMs: Math.round(endPerfMs - this.startPerfMs),
    };

    return {
      fileName: this.fileName,
      fileSize: this.fileSize,
      stats,
      samples,
      debugSamples: this.debugSamples,
      stage2RecordCounts: { ...this.stage2Counts },
    };
  }
}

/**
 * Helper sinkron untuk mem-parse teks .nmf (dipakai oleh unit test & file kecil).
 */
export function parseNmfText(
  content: string,
  fileName = 'sample.nmf',
  fieldMap: NmfFieldMap = DEFAULT_NMF_FIELD_MAP,
  logfileId = 'lf-sync'
): ParsedNmfResult {
  const parser = new NmfStreamParser(fileName, content.length, fieldMap);
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    parser.processLine(lines[i]);
  }
  return parser.finalize(logfileId);
}
