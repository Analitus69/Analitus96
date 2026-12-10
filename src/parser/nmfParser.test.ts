import { describe, expect, it } from 'vitest';
import { matchBtsCell } from '../bts/btsMatcher';
import { buildBtsCellsFromTable, parseBtsText } from '../bts/btsParser';
import { DEFAULT_NMF_FIELD_MAP } from './fieldMap';
import { parseNmfText } from './nmfParser';
import {
  generateHalfMarathonFixtureNmf,
  SAMPLE_GORONTALO_BTS_CSV,
} from './sampleNmfGenerator';

describe('Nemo .nmf Parser & Merger', () => {
  it('mem-parse DT_HALF_MARATHON_BEFORE_26Dec04_101106_1.nmf dengan statistik persis sesuai spesifikasi', () => {
    const content = generateHalfMarathonFixtureNmf();
    const res = parseNmfText(content, 'DT_HALF_MARATHON_BEFORE_26Dec04_101106_1.nmf');

    expect(res.stats.startDate).toBe('04.12.2026');
    expect(res.stats.startTime.startsWith('10:11:06')).toBe(true);
    expect(res.stats.endTime.startsWith('10:13:38')).toBe(true);

    expect(res.stats.gpsCount).toBe(151);
    expect(res.stats.validGpsCount).toBe(151);
    expect(res.samples).toHaveLength(151);

    expect(res.stats.minLon).toBeCloseTo(123.0578, 4);
    expect(res.stats.maxLon).toBeCloseTo(123.0596, 4);
    expect(res.stats.minLat).toBeCloseTo(0.5282, 4);
    expect(res.stats.maxLat).toBeCloseTo(0.5308, 4);

    expect(res.stats.cellmeasLteCount).toBe(302);
    expect(res.stats.cqiCount).toBe(604);
    expect(res.stats.phrateCount).toBe(604);

    // Pastikan join RF terisi pada sampel pertama
    const first = res.samples[0];
    expect(first.pci).toBe(103);
    expect(first.servingBand).toBe('L1800');
    expect(first.rsrp).toBeLessThan(-40);
    expect(first.sinr).toBeDefined();
    expect(first.appThroughputDlMbps).toBeGreaterThan(0);
    expect(first.phyThroughputDlMbps).toBeGreaterThan(0);
    expect(first.neighbors.length).toBeGreaterThanOrEqual(5);
  });

  it('menangani panjang blok neighbor CELLMEAS LTE berbeda (9 field vs 11 field & ekstra kosong)', () => {
    const nmf = [
      '#START,12:00:00.000,,"04.12.2026"',
      'GPS,12:00:01.000,,123.0585,0.5295,15.0',
      // 9-field neighbor blocks
      'CELLMEAS,12:00:01.100,,7,3,3,0,70001,1850,103,-65.0,-93.5,-11.2,,,1,70001,1850,172,-68.0,-92.1,-18.8,,2,70001,500,207,-72.0,-97.3,-21.9,,',
      'GPS,12:00:02.000,,123.0586,0.5296,15.0',
      // 11-field neighbor blocks + extra empty columns after serving
      'CELLMEAS,12:00:02.100,,7,3,3,0,70001,3650,91,-60.0,-88.4,-10.5,,,,,,1,70001,1850,192,-75.0,-109.2,-20.3,,,,,2,70001,38750,346,-77.0,-109.5,-22.4,,,,',
    ].join('\r\n');

    const res = parseNmfText(nmf, 'variable_blocks.nmf');
    expect(res.samples).toHaveLength(2);

    expect(res.samples[0].pci).toBe(103);
    expect(res.samples[0].rsrp).toBe(-93.5);
    expect(res.samples[0].neighbors).toHaveLength(2);
    expect(res.samples[0].neighbors[0].pci).toBe(172);
    expect(res.samples[0].neighbors[0].rsrp).toBe(-92.1);
    expect(res.samples[0].neighbors[1].pci).toBe(207);
    expect(res.samples[0].neighbors[1].band).toBe('L2100');

    expect(res.samples[1].pci).toBe(91);
    expect(res.samples[1].servingBand).toBe('L900');
    expect(res.samples[1].neighbors).toHaveLength(2);
    expect(res.samples[1].neighbors[1].pci).toBe(346);
    expect(res.samples[1].neighbors[1].band).toBe('L2300');
  });

  it('menangani pergantian hari lewat tengah malam (midnight rollover)', () => {
    const nmf = [
      '#START,23:59:58.000,,"04.12.2026"',
      'GPS,23:59:59.000,,123.0580,0.5290,10.0',
      'GPS,00:00:01.000,,123.0581,0.5291,10.0',
    ].join('\r\n');

    const res = parseNmfText(nmf, 'midnight.nmf');
    expect(res.stats.midnightRollovers).toBe(1);
    expect(res.samples[0].dateStr).toBe('04.12.2026');
    expect(res.samples[1].dateStr).toBe('05.12.2026');
    expect(res.samples[1].timestampMs - res.samples[0].timestampMs).toBe(2000);
  });

  it('menjaga sampel GPS tidak valid (0/kosong) di LogGrid sambil menandai hasValidGps = false', () => {
    const nmf = [
      '#START,10:00:00.000,,"04.12.2026"',
      'GPS,10:00:01.000,,0,0,0',
      'CELLMEAS,10:00:01.100,,7,3,1,0,70001,1850,103,-65,-90,-10',
      'GPS,10:00:02.000,,123.0585,0.5295,12',
      'CELLMEAS,10:00:02.100,,7,3,1,0,70001,1850,103,-65,-88,-9',
    ].join('\r\n');

    const res = parseNmfText(nmf, 'invalid_gps.nmf');
    expect(res.samples).toHaveLength(2);
    expect(res.samples[0].hasValidGps).toBe(false);
    expect(res.samples[0].rsrp).toBe(-90);
    expect(res.samples[1].hasValidGps).toBe(true);
    expect(res.stats.validGpsCount).toBe(1);
  });

  it('menerapkan field-map kustom & memilih BTS terdekat saat terjadi PCI collision', () => {
    const customMap = {
      ...DEFAULT_NMF_FIELD_MAP,
      ci: { ...DEFAULT_NMF_FIELD_MAP.ci, sinr: 6 },
    };
    const nmf = [
      '#START,10:00:00.000,,"04.12.2026"',
      'GPS,10:00:01.000,,123.0578,0.5295,12',
      'CI,10:00:01.100,,7,1,99.9,14.4',
    ].join('\r\n');

    const res = parseNmfText(nmf, 'custom_map.nmf', customMap);
    expect(res.samples[0].sinr).toBe(14.4);

    // Uji PCI collision: PCI 103 L1800 ada di GTO082 (dekat, az 135) dan GTO010 (lebih jauh)
    const rawTable = parseBtsText(SAMPLE_GORONTALO_BTS_CSV, 'bts.csv');
    const cells = buildBtsCellsFromTable(rawTable, rawTable.detectedMapping);
    const match = matchBtsCell(0.5296, 123.0578, 103, 1850, 'L1800', cells);
    expect(match).toBeDefined();
    expect(match?.collisionCount).toBe(2);
    expect(match?.cell.siteId).toBe('GTO082');
  });

  it('mem-parse parameter 5G NR CELLMEAS (sys=9) dan DRATE sesuai kategori RSRP, SS-SINR, dan APP THP', () => {
    const nmf = [
      '#START,16:59:32.000,,"09.12.2026"',
      'CELLMEAS,16:59:33.186,,9,1,0,4,14,1000,1,90040,464930,370,1,,-87.4,-12.0,,,,0,2630,199,1,90040,464930,396,0,,-71.3,-10.3,,,,0,2630,199,1,90040,464930,396,3,,-71.6,-10.3,22.3,-40.5,,1,2630,1000,1,90040,464930,439,1,,-94.4,-18.3,,,,0,2630',
      'DRATE,17:00:09.955,1,2,3,,68624478,,343632980',
    ].join('\r\n');

    const res = parseNmfText(nmf, 'sample_5g.nmf');
    expect(res.stats.cellmeasNrCount).toBe(1);
    expect(res.stats.drateCount).toBe(1);
    expect(res.samples).toHaveLength(2);

    // Baris 1: 16:59:33.186 (CELLMEAS 5G NR saja, DRATE jauh -> undefined bukan 0)
    const s0 = res.samples[0];
    expect(s0.timeStr).toBe('16:59:33.186');
    expect(s0.nrBand).toBe('n40');
    expect(s0.nrArfcn).toBe(464930);
    expect(s0.nrPci).toBe(396);
    expect(s0.nrRsrp).toBe(-71.6); // SS-RSRP Serving Beam (utama)
    expect(s0.nrRsrpNthBest).toBe(-71.3); // SS-RSRP Nth Best
    expect(s0.nrRsrpSs).toBe(-87.4); // SS-RSRP (terbaik dari neighbor)
    expect(s0.nrSinr).toBe(22.3); // SS-SINR
    expect(s0.nrAppThroughputDlMbps).toBeUndefined();
    expect(s0.nrBlocks).toHaveLength(4);
    expect(s0.nrBlocks?.map((b) => b.category)).toEqual([
      'SS-RSRP',
      'SS-RSRP Nth Best',
      'SS-RSRP Serving Beam',
      'SS-RSRP',
    ]);

    // Baris 2: 17:00:09.955 (DRATE saja -> APP THP 68.62 Mbps, NR RSRP/SINR undefined bukan 0)
    const s1 = res.samples[1];
    expect(s1.timeStr).toBe('17:00:09.955');
    expect(s1.nrRsrp).toBeUndefined();
    expect(s1.nrSinr).toBeUndefined();
    expect(s1.nrAppThroughputDlMbps).toBeCloseTo(68.624478, 5);
    expect(s1.appThroughputDlMbps).toBeCloseTo(68.624478, 5);
  });

  it('mendeteksi blok Serving Beam 5G NR secara dinamis meskipun posisi blok berubah', () => {
    const nmf = [
      '#START,17:00:00.000,,"09.12.2026"',
      'GPS,17:00:01.000,,124.8421,1.4748,12.0',
      // Serving Beam ada di blok ke-1 (bukan blok ke-3), total hanya 2 blok
      'CELLMEAS,17:00:01.100,,9,1,0,2,14,199,1,90040,464930,401,3,,-69.5,-9.8,25.1,-39.0,,1,2630,199,1,90040,464930,401,0,,-70.2,-10.1,,,,0,2630',
      'DRATE,17:00:01.200,1,2,3,,125500000,,500000000',
    ].join('\r\n');

    const res = parseNmfText(nmf, 'dynamic_5g_serving.nmf');
    expect(res.samples).toHaveLength(1);
    const s = res.samples[0];
    expect(s.hasValidGps).toBe(true);
    expect(s.nrPci).toBe(401);
    expect(s.nrRsrp).toBe(-69.5);
    expect(s.nrRsrpNthBest).toBe(-70.2);
    expect(s.nrRsrpSs).toBeUndefined();
    expect(s.nrSinr).toBe(25.1);
    expect(s.nrAppThroughputDlMbps).toBeCloseTo(125.5, 4);
  });
});
