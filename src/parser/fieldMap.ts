/**
 * Konfigurasi pemetaan kolom berbasis 0-based index untuk setiap record Nemo (.nmf).
 * Ubah indeks di file ini apabila versi Nemo menghasilkan urutan kolom berbeda,
 * tanpa perlu mengubah logika parser utama.
 */

export interface NmfFieldMap {
  joinToleranceMs: number;
  systemCodes: {
    gsm: number;
    umts: number;
    lte: number;
    nr: number;
  };
  common: {
    recordCode: number;
    time: number;
    system: number;
  };
  startHeader: {
    code: string;
    time: number;
    date: number;
  };
  gps: {
    longitude: number;
    latitude: number;
    altitude: number;
  };
  cellmeasLte: {
    /** Indeks opsional di header yang menyimpan jumlah cell/neighbor untuk validasi */
    headerCellCountIdx: number;
    /** Pola carrier 5-digit berawalan 7 (mis. 70001) untuk mendeteksi awal blok dinamis */
    carrierPrefix: string;
    carrierDigits: number;
    /** Offset relatif dari posisi kolom carrier pada tiap blok */
    offsetsFromCarrier: {
      earfcn: number;
      pci: number;
      rssi: number;
      rsrp: number;
      rsrq: number;
    };
  };
  cellmeasUmts: {
    uarfcn: number;
    sc: number;
    rscp: number;
    ecno: number;
  };
  cellmeasGsm: {
    arfcn: number;
    bsic: number;
    rxlev: number;
  };
  cellmeasNr: {
    blockCountIdx: number;
    fieldsPerBlockIdx: number;
    blocksStartIdx: number;
    defaultFieldsPerBlock: number;
    servingCellType: number;
    offsets: {
      cellType: number;
      bandCode: number;
      nrarfcn: number;
      pci: number;
      beamSubtype: number;
      ssRsrp: number;
      ssRsrq: number;
      ssSinr: number;
      rssi: number;
      servingBeamFlag: number;
    };
  };
  ci: {
    carrierOrAntennaIdx: number;
    sinr: number;
    extraAntennaStartIdx: number;
  };
  cqi: {
    cqiValue: number;
    phyThroughputDlBps: number;
  };
  drate: {
    appThroughputDlBps: number;
  };
  rlcrate: {
    throughputDlBps: number;
  };
  tad: {
    timingAdvance: number;
  };
  phrate: {
    phyRateDlBps: number;
  };
}

export const DEFAULT_NMF_FIELD_MAP: NmfFieldMap = {
  joinToleranceMs: 1000,
  systemCodes: {
    gsm: 1,
    umts: 5,
    lte: 7,
    nr: 9,
  },
  common: {
    recordCode: 0,
    time: 1,
    system: 3,
  },
  startHeader: {
    code: '#START',
    time: 1,
    date: 4,
  },
  gps: {
    longitude: 3, // Urutan di Nemo .nmf: longitude dulu, lalu latitude
    latitude: 4,
    altitude: 5,
  },
  cellmeasLte: {
    headerCellCountIdx: 5,
    carrierPrefix: '7',
    carrierDigits: 5,
    offsetsFromCarrier: {
      earfcn: 1,
      pci: 2,
      rssi: 3,
      rsrp: 4,
      rsrq: 5,
    },
  },
  cellmeasUmts: {
    uarfcn: 7,
    sc: 8,
    rscp: 10,
    ecno: 11,
  },
  cellmeasGsm: {
    arfcn: 7,
    bsic: 8,
    rxlev: 9,
  },
  cellmeasNr: {
    blockCountIdx: 6,
    fieldsPerBlockIdx: 7,
    blocksStartIdx: 8,
    defaultFieldsPerBlock: 14,
    servingCellType: 199,
    offsets: {
      cellType: 0,
      bandCode: 2,
      nrarfcn: 3,
      pci: 4,
      beamSubtype: 5,
      ssRsrp: 7,
      ssRsrq: 8,
      ssSinr: 9,
      rssi: 10,
      servingBeamFlag: 12,
    },
  },
  ci: {
    carrierOrAntennaIdx: 4,
    sinr: 5,
    extraAntennaStartIdx: 6,
  },
  cqi: {
    cqiValue: 5,
    phyThroughputDlBps: 6,
  },
  drate: {
    appThroughputDlBps: 6,
  },
  rlcrate: {
    throughputDlBps: 6,
  },
  tad: {
    timingAdvance: 4,
  },
  phrate: {
    phyRateDlBps: 6,
  },
};
