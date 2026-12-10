import * as XLSX from 'xlsx';
import { normalizeBandLabel } from '../model/bandUtils';
import type { BtsCell, TechGroup } from '../model/types';

export type BtsFieldKey =
  | 'siteId'
  | 'cellName'
  | 'lat'
  | 'lng'
  | 'azimuth'
  | 'beamWidth'
  | 'antennaHeight'
  | 'tilt'
  | 'pci'
  | 'earfcn'
  | 'band'
  | 'tac'
  | 'enbId'
  | 'cellId';

export type BtsColumnMapping = Partial<Record<BtsFieldKey, string>>;

export interface BtsFieldSpec {
  key: BtsFieldKey;
  label: string;
  required: boolean;
  aliases: string[];
}

export const BTS_FIELD_SPECS: BtsFieldSpec[] = [
  {
    key: 'siteId',
    label: 'Site ID / Site Name',
    required: true,
    aliases: ['siteid', 'site_id', 'site', 'sitename', 'site_name', 'sitecode', 'nodeb', 'enodeb_name'],
  },
  {
    key: 'cellName',
    label: 'Cell Name',
    required: false,
    aliases: ['cellname', 'cell_name', 'cell', 'sector_name', 'sectorname', 'name'],
  },
  {
    key: 'lat',
    label: 'Latitude',
    required: true,
    aliases: ['lat', 'latitude', 'y', 'site_lat', 'bts_lat', 'lat_deg'],
  },
  {
    key: 'lng',
    label: 'Longitude',
    required: true,
    aliases: ['lon', 'lng', 'long', 'longitude', 'x', 'site_lon', 'site_lng', 'bts_lon', 'lon_deg'],
  },
  {
    key: 'azimuth',
    label: 'Azimuth (°)',
    required: false,
    aliases: ['azimuth', 'dir', 'direction', 'ant_dir', 'bearing', 'orientation', 'az'],
  },
  {
    key: 'beamWidth',
    label: 'Beam Width (°)',
    required: false,
    aliases: ['beamwidth', 'beam_width', 'hbw', 'bw', 'antenna_bw', 'beam'],
  },
  {
    key: 'antennaHeight',
    label: 'Tinggi Antena (m)',
    required: false,
    aliases: ['height', 'antenna_height', 'ant_height', 'tinggi', 'tinggi_antena', 'antheight', 'agl'],
  },
  {
    key: 'tilt',
    label: 'Tilt (°)',
    required: false,
    aliases: ['tilt', 'mtilt', 'etilt', 'total_tilt', 'downtilt', 'mech_tilt'],
  },
  {
    key: 'pci',
    label: 'PCI / SC',
    required: true,
    aliases: ['pci', 'phycellid', 'phy_cell_id', 'physical_cell_id', 'psc', 'sc', 'bsic'],
  },
  {
    key: 'earfcn',
    label: 'EARFCN / NR-ARFCN / Channel',
    required: false,
    aliases: ['earfcn', 'dl_earfcn', 'dlearfcn', 'nrarfcn', 'nr_arfcn', 'ssb_arfcn', 'channel', 'ch', 'uarfcn', 'arfcn', 'freq'],
  },
  {
    key: 'band',
    label: 'Band',
    required: false,
    aliases: ['band', 'lte_band', 'nr_band', '5g_band', 'freq_band', 'frequency_band', 'dl_band', 'layer', 'system_band'],
  },
  {
    key: 'tac',
    label: 'TAC / LAC',
    required: false,
    aliases: ['tac', 'lac', 'tracking_area_code'],
  },
  {
    key: 'enbId',
    label: 'eNB ID',
    required: false,
    aliases: ['enbid', 'enb_id', 'enodeb_id', 'enodebid', 'nodebid'],
  },
  {
    key: 'cellId',
    label: 'Cell ID / CI',
    required: false,
    aliases: ['cellid', 'cell_id', 'ci', 'eci', 'ecgi', 'local_cell_id', 'lcid'],
  },
];

export interface RawBtsTable {
  fileName: string;
  headers: string[];
  rows: Record<string, string>[];
  detectedMapping: BtsColumnMapping;
  missingRequired: BtsFieldKey[];
}

function normalizeHeaderName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function autoDetectBtsMapping(headers: string[]): {
  mapping: BtsColumnMapping;
  missingRequired: BtsFieldKey[];
} {
  const mapping: BtsColumnMapping = {};
  const normalizedHeaders = headers.map((h) => ({
    original: h,
    norm: normalizeHeaderName(h),
  }));

  for (const spec of BTS_FIELD_SPECS) {
    // 1. Exact alias match
    let found = normalizedHeaders.find((h) =>
      spec.aliases.some((alias) => normalizeHeaderName(alias) === h.norm)
    );
    // 2. Partial contains match
    if (!found) {
      found = normalizedHeaders.find((h) =>
        spec.aliases.some(
          (alias) =>
            alias.length >= 3 && h.norm.includes(normalizeHeaderName(alias))
        )
      );
    }
    if (found) {
      mapping[spec.key] = found.original;
    }
  }

  const missingRequired = BTS_FIELD_SPECS.filter(
    (s) => s.required && !mapping[s.key]
  ).map((s) => s.key);

  return { mapping, missingRequired };
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function detectDelimiter(headerLine: string): string {
  const tabCount = (headerLine.match(/\t/g) || []).length;
  const semiCount = (headerLine.match(/;/g) || []).length;
  const commaCount = (headerLine.match(/,/g) || []).length;
  if (tabCount >= commaCount && tabCount >= semiCount && tabCount > 0) return '\t';
  if (semiCount > commaCount) return ';';
  return ',';
}

/**
 * Parse text-based CSV, TSV, or Nemo .nbf BTS files.
 * Nemo .nbf files are tab-delimited text files with header sections or direct tabular rows.
 */
export function parseBtsText(text: string, fileName: string): RawBtsTable {
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('//'));

  if (rawLines.length === 0) {
    return {
      fileName,
      headers: [],
      rows: [],
      detectedMapping: {},
      missingRequired: ['siteId', 'lat', 'lng', 'pci'],
    };
  }

  // For Nemo .nbf files, sometimes the first line is a metadata banner (e.g. "SITE" or "NEMO BTS")
  // Find the first line that has at least 4 columns and looks like a header.
  let headerIdx = 0;
  for (let i = 0; i < Math.min(rawLines.length, 15); i++) {
    const delim = detectDelimiter(rawLines[i]);
    const cols = splitDelimitedLine(rawLines[i], delim);
    if (cols.length >= 4) {
      const lower = cols.join(' ').toLowerCase();
      if (
        lower.includes('lat') ||
        lower.includes('lon') ||
        lower.includes('site') ||
        lower.includes('cell') ||
        lower.includes('pci')
      ) {
        headerIdx = i;
        break;
      }
    }
  }

  const delimiter = detectDelimiter(rawLines[headerIdx]);
  const headers = splitDelimitedLine(rawLines[headerIdx], delimiter).map(
    (h, idx) => h || `Kolom_${idx + 1}`
  );

  const rows: Record<string, string>[] = [];
  for (let i = headerIdx + 1; i < rawLines.length; i++) {
    const line = rawLines[i];
    if (!line || line.startsWith('[')) continue;
    const cols = splitDelimitedLine(line, delimiter);
    if (cols.length < 3) continue;
    const rowObj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      rowObj[headers[c]] = cols[c] ?? '';
    }
    rows.push(rowObj);
  }

  const { mapping, missingRequired } = autoDetectBtsMapping(headers);
  return {
    fileName,
    headers,
    rows,
    detectedMapping: mapping,
    missingRequired,
  };
}

export async function parseBtsFile(file: File): Promise<RawBtsTable> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[firstSheetName];
    const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: '',
    });

    if (jsonRows.length === 0) {
      return {
        fileName: file.name,
        headers: [],
        rows: [],
        detectedMapping: {},
        missingRequired: ['siteId', 'lat', 'lng', 'pci'],
      };
    }

    const headers = Object.keys(jsonRows[0]);
    const rows = jsonRows.map((r) => {
      const out: Record<string, string> = {};
      for (const h of headers) {
        out[h] = String(r[h] ?? '').trim();
      }
      return out;
    });
    const { mapping, missingRequired } = autoDetectBtsMapping(headers);
    return {
      fileName: file.name,
      headers,
      rows,
      detectedMapping: mapping,
      missingRequired,
    };
  }

  const text = await file.text();
  return parseBtsText(text, file.name);
}

function toNumber(raw?: string): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(',', '.').trim();
  if (cleaned === '') return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

export function buildBtsCellsFromTable(
  table: RawBtsTable,
  mapping: BtsColumnMapping
): BtsCell[] {
  const cells: BtsCell[] = [];

  for (let i = 0; i < table.rows.length; i++) {
    const row = table.rows[i];
    const siteId = (mapping.siteId ? row[mapping.siteId] : '')?.trim();
    const lat = toNumber(mapping.lat ? row[mapping.lat] : undefined);
    const lng = toNumber(mapping.lng ? row[mapping.lng] : undefined);
    const pci = toNumber(mapping.pci ? row[mapping.pci] : undefined);

    if (!siteId || lat === undefined || lng === undefined || pci === undefined) {
      continue;
    }
    if (lat === 0 && lng === 0) continue;

    const earfcn = toNumber(mapping.earfcn ? row[mapping.earfcn] : undefined);
    const rawBand = mapping.band ? row[mapping.band] : undefined;
    const band = normalizeBandLabel(rawBand, earfcn);

    const azimuth = toNumber(mapping.azimuth ? row[mapping.azimuth] : undefined) ?? 0;
    const beamWidth = toNumber(mapping.beamWidth ? row[mapping.beamWidth] : undefined) ?? 65;
    const antennaHeight = toNumber(mapping.antennaHeight ? row[mapping.antennaHeight] : undefined);
    const tilt = toNumber(mapping.tilt ? row[mapping.tilt] : undefined);

    const enbId = (mapping.enbId ? row[mapping.enbId] : '')?.trim() || undefined;
    const rawCellId = (mapping.cellId ? row[mapping.cellId] : '')?.trim();
    const cellId =
      rawCellId || (enbId ? `${enbId}/${(i % 3) + 1}` : `${siteId}-${pci}`);
    const cellName =
      (mapping.cellName ? row[mapping.cellName] : '')?.trim() ||
      `E_${siteId}_${band}_P${pci}`;
    const tac = (mapping.tac ? row[mapping.tac] : '')?.trim() || undefined;

    const upperBand = band.toUpperCase();
    const isNrCell =
      /^N\d+/.test(upperBand) ||
      upperBand.startsWith('NR') ||
      upperBand.includes('5G') ||
      (earfcn !== undefined && earfcn >= 100000);
    const tech: TechGroup = isNrCell
      ? '5G'
      : upperBand.startsWith('U')
        ? '3G'
        : upperBand.startsWith('G')
          ? '2G'
          : '4G';

    cells.push({
      id: `bts-${i}-${siteId}-${pci}-${earfcn ?? band}`,
      siteId,
      cellName,
      lat,
      lng,
      azimuth: ((azimuth % 360) + 360) % 360,
      beamWidth: beamWidth > 0 && beamWidth <= 360 ? beamWidth : 65,
      antennaHeight,
      tilt,
      pci: Math.round(pci),
      earfcn,
      band,
      tac,
      enbId,
      cellId,
      tech,
    });
  }

  return cells;
}
