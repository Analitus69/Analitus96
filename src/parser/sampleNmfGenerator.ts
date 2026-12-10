/**
 * Generator fixture Nemo .nmf deterministik yang sesuai spesifikasi pengujian
 * DT_HALF_MARATHON_BEFORE_26Dec04_101106_1.nmf:
 * - Tanggal: 04.12.2026
 * - Rentang waktu: 10:11:06 sampai 10:13:38
 * - 151 sampel GPS (lon 123.0578..123.0596, lat 0.5282..0.5308 — rute Gorontalo)
 * - 302 record CELLMEAS LTE (menguji variasi blok neighbor 9-field & 11-field + ekstra kosong)
 * - 604 record CQI & 604 record PHRATE
 * - Plus CI, DRATE, TAD, HOI, HOS, CHI, MIMOMEAS, DEVI, RRCSM
 */

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function formatTime(baseSec: number, ms: number): string {
  const hh = Math.floor(baseSec / 3600) % 24;
  const mm = Math.floor((baseSec % 3600) / 60);
  const ss = baseSec % 60;
  return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}.${pad3(ms)}`;
}

export function generateHalfMarathonFixtureNmf(): string {
  const lines: string[] = [];
  lines.push('#FF,2.50');
  lines.push('#START,10:11:06.000,,"04.12.2026"');
  lines.push('#ID,Nemo Handy-A 4.10');
  lines.push('#PRODUCT,DT_HALF_MARATHON_BEFORE_26Dec04_101106_1');
  lines.push('DEVI,10:11:06.010,,7,Samsung SM-S918B,Qualcomm X70');

  const startSec = 10 * 3600 + 11 * 60 + 6; // 10:11:06
  const totalGps = 151; // 10:11:06 .. 10:13:38 (152s span, 151 GPS samples)

  // Rute loop Gorontalo (Jalan Ahmad Yani -> Jalan 23 Januari -> Siendeng -> Jl Kalengkongan)
  // Memastikan minLon=123.0578, maxLon=123.0596, minLat=0.5282, maxLat=0.5308
  const servingProfiles = [
    { earfcn: 1850, pci: 103, rsrpBase: -92.5, rsrqBase: -12.4, sinrBase: 6.2, appMbps: 8.4, phyMbps: 34.5 },
    { earfcn: 1850, pci: 103, rsrpBase: -95.2, rsrqBase: -15.8, sinrBase: -3.2, appMbps: 1.15, phyMbps: 12.6 },
    { earfcn: 500, pci: 172, rsrpBase: -84.0, rsrqBase: -9.8, sinrBase: 14.5, appMbps: 24.8, phyMbps: 58.2 },
    { earfcn: 3650, pci: 91, rsrpBase: -88.5, rsrqBase: -11.2, sinrBase: 11.4, appMbps: 16.3, phyMbps: 41.2 },
    { earfcn: 38750, pci: 207, rsrpBase: -101.8, rsrqBase: -16.4, sinrBase: -1.8, appMbps: 2.35, phyMbps: 14.9 },
    { earfcn: 1850, pci: 312, rsrpBase: -108.4, rsrqBase: -18.2, sinrBase: -4.1, appMbps: 0.92, phyMbps: 6.4 }, // PCI 312 sengaja tidak ada di BTS ref untuk uji flag PCI unknown
  ];

  const neighborPool = [
    { earfcn: 1850, pci: 172, rsrp: -92.1, rsrq: -18.8 },
    { earfcn: 1850, pci: 91, rsrp: -94.7, rsrq: -22.1 },
    { earfcn: 500, pci: 207, rsrp: -97.3, rsrq: -21.9 },
    { earfcn: 1850, pci: 192, rsrp: -109.2, rsrq: -20.3 },
    { earfcn: 1850, pci: 193, rsrp: -109.2, rsrq: -22.1 },
    { earfcn: 3650, pci: 346, rsrp: -109.5, rsrq: -22.4 },
    { earfcn: 500, pci: 208, rsrp: -111.1, rsrq: -21.6 },
  ];

  for (let i = 0; i < totalGps; i++) {
    // Sebar 151 sampel dari detik 0 (10:11:06) hingga detik 152 (10:13:38)
    const secOffset = i === totalGps - 1 ? 152 : i;
    const curSec = startSec + secOffset;

    // Bentuk lintasan persegi membulat di rentang lon [123.0578, 123.0596], lat [0.5282, 0.5308]
    const frac = i / (totalGps - 1);
    let lon: number;
    let lat: number;
    if (frac < 0.25) {
      const p = frac / 0.25;
      lon = 123.0578 + p * (123.0596 - 123.0578);
      lat = 0.5308 - Math.sin(p * Math.PI) * 0.00015;
    } else if (frac < 0.5) {
      const p = (frac - 0.25) / 0.25;
      lon = 123.0596;
      lat = 0.5308 - p * (0.5308 - 0.5282);
    } else if (frac < 0.75) {
      const p = (frac - 0.5) / 0.25;
      lon = 123.0596 - p * (123.0596 - 123.0578);
      lat = 0.5282 + Math.sin(p * Math.PI) * 0.00015;
    } else {
      const p = (frac - 0.75) / 0.25;
      lon = 123.0578;
      lat = 0.5282 + p * (0.5308 - 0.5282);
    }

    const lonStr = lon.toFixed(6);
    const latStr = lat.toFixed(6);
    const altStr = (14.2 + (i % 5) * 0.3).toFixed(1);

    // 1 GPS per iterasi -> total 151 GPS
    lines.push(`GPS,${formatTime(curSec, 100)},,${lonStr},${latStr},${altStr},12,1.1`);

    const segIdx = Math.min(servingProfiles.length - 1, Math.floor((i / totalGps) * servingProfiles.length));
    const prof = servingProfiles[segIdx];
    const wave = Math.sin(i * 0.35) * 3.8;

    // 2 CELLMEAS LTE per iterasi -> total 302 CELLMEAS LTE
    for (let cm = 0; cm < 2; cm++) {
      const rsrp = (prof.rsrpBase + wave + (cm === 1 ? -0.6 : 0)).toFixed(1);
      const rsrq = (prof.rsrqBase + Math.cos(i * 0.2) * 1.6).toFixed(1);
      const rssi = (Number(rsrp) + 27.5).toFixed(1);
      const tCm = formatTime(curSec, cm === 0 ? 180 : 680);

      // Uji variasi panjang blok: genap pakai 11-field + ekstra kosong setelah serving, ganjil pakai 9-field
      const use11Field = (i + cm) % 2 === 0;
      const nbList = neighborPool.filter((n) => n.pci !== prof.pci).slice(0, 5);
      const totalCells = 1 + nbList.length;

      const servingTail = use11Field ? ',,,,,' : ',,,';
      const neighborTail = use11Field ? ',,,,' : ',,';

      const nbText = nbList
        .map((n, nbIdx) => {
          const nType = nbIdx < 2 ? 1 : 2;
          const nRsrp = (n.rsrp + Math.sin((i + nbIdx) * 0.25) * 2.1).toFixed(1);
          const nRsrq = (n.rsrq + Math.cos((i + nbIdx) * 0.2) * 1.1).toFixed(1);
          const nRssi = (Number(nRsrp) + 26.0).toFixed(1);
          return `${nType},70001,${n.earfcn},${n.pci},${nRssi},${nRsrp},${nRsrq}${neighborTail}`;
        })
        .join(',');

      lines.push(
        `CELLMEAS,${tCm},,7,3,${totalCells},0,70001,${prof.earfcn},${prof.pci},${rssi},${rsrp},${rsrq}${servingTail},${nbText}`
      );
    }

    // 1 CI per iterasi (SINR LTE di kolom [5])
    const sinr = (prof.sinrBase + Math.cos(i * 0.3) * 4.2).toFixed(1);
    lines.push(`CI,${formatTime(curSec, 220)},,7,2,${sinr},${(Number(sinr) - 1.1).toFixed(1)}`);

    // 1 DRATE per iterasi (App. rate DL di kolom [6], satuan bps)
    const appBps = Math.max(180_000, Math.round((prof.appMbps + Math.sin(i * 0.4) * 1.8) * 1_000_000));
    lines.push(`DRATE,${formatTime(curSec, 320)},,7,1,0,${appBps},1200000`);

    // 4 CQI & 4 PHRATE per iterasi -> 604 CQI dan 604 PHRATE
    for (let q = 0; q < 4; q++) {
      const qMs = 150 + q * 220;
      const phyBps = Math.max(800_000, Math.round((prof.phyMbps + Math.sin((i + q) * 0.3) * 6.5) * 1_000_000));
      const cqiVal = Math.max(2, Math.min(15, Math.round(9 + prof.sinrBase * 0.25)));
      lines.push(`CQI,${formatTime(curSec, qMs)},,7,1,${cqiVal},${phyBps},12`);
      lines.push(`PHRATE,${formatTime(curSec, qMs + 20)},,7,1,0,${phyBps},4200000`);
    }

    // Record tahap 2 periodik
    if (i % 5 === 0) {
      lines.push(`TAD,${formatTime(curSec, 410)},,7,${4 + (i % 7)}`);
      lines.push(`CHI,${formatTime(curSec, 430)},,7,${prof.earfcn},15MHz`);
      lines.push(`MIMOMEAS,${formatTime(curSec, 450)},,7,2,1.82`);
    }
    if (i > 0 && i % 30 === 0) {
      lines.push(`HOI,${formatTime(curSec, 500)},,7,Intra-LTE,${prof.pci}`);
      lines.push(`HOS,${formatTime(curSec, 560)},,7,Intra-LTE,${prof.pci}`);
      lines.push(`RRCSM,${formatTime(curSec, 580)},,7,DL-DCCH,RRCConnectionReconfiguration`);
    }
  }

  lines.push('#STOP,10:13:38.900,,"04.12.2026"');
  return lines.join('\r\n') + '\r\n';
}

export const SAMPLE_GORONTALO_BTS_CSV = `Site ID,Cell Name,Latitude,Longitude,Azimuth,Beam width,Tinggi antena,Tilt,PCI,EARFCN,Band,TAC,eNB ID,Cell ID
GTO082,E_GTO082ML1_GunungAgung-DMT_ML01,0.53055,123.05665,30,65,30,4,101,1850,L1800,9701,383082,383082/11
GTO082,E_GTO082ML1_GunungAgung-DMT_ML02,0.53055,123.05665,135,65,30,5,103,1850,L1800,9701,383082,383082/21
GTO082,E_GTO082ML1_GunungAgung-DMT_ML03,0.53055,123.05665,250,65,30,4,105,1850,L1800,9701,383082,383082/31
ISM077,E_ISM077ML1_RumahBandeng-PTI_ML02,0.52765,123.05680,45,65,28,4,172,500,L2100,9701,382077,382077/21
ISM077,E_ISM077ML1_RumahBandeng-PTI_ML01,0.52765,123.05680,165,65,28,4,171,500,L2100,9701,382077,382077/11
ISM077,E_ISM077ML1_RumahBandeng-PTI_ML03,0.52765,123.05680,285,65,28,4,173,500,L2100,9701,382077,382077/31
GTO004,E_GTO004SL1_Santika_SL21,0.53340,123.05850,180,65,32,6,91,3650,L900,9701,383004,383004/21
GTO004,E_GTO004SL1_Santika_SL11,0.53340,123.05850,60,65,32,5,90,3650,L900,9701,383004,383004/11
GTO004,E_GTO004SL1_Santika_SL31,0.53340,123.05850,300,65,32,5,92,3650,L900,9701,383004,383004/31
GTO186,E_GTO186ML1_Bulide-PTI_ML03,0.52990,123.06160,260,65,26,5,207,38750,L2300,9701,383186,383186/31
GTO186,E_GTO186ML1_Bulide-PTI_ML02,0.52990,123.06160,150,65,26,5,208,500,L2100,9701,383186,383186/23
GTO213,E_GTO213ML1_Kalengkongan_ML01,0.52845,123.06090,310,65,25,5,192,1850,L1800,9701,383213,383213/13
GTO057,E_GTO057ML1_Biawao_ML02,0.53220,123.06120,215,65,30,4,193,1850,L1800,9701,383057,383057/23
GTO229,E_GTO229SL1_BugisSelatan_SL33,0.52690,123.06040,335,65,34,6,346,3650,L900,9701,383229,383229/33
GTO010,E_GTO010ML1_AhmadYani_ML01,0.53255,123.05985,190,65,28,5,103,1850,L1800,9701,383010,383010/11
`;
