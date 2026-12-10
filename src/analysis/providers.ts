import type { ElevationProfileData, OssKpiData } from './types';

/**
 * Interface provider KPI OSS (TA, PRB, Payload, Availability, NI, CQI).
 * Tahap 2 dapat mengganti implementasi mock ini dengan koneksi database/API OSS.
 */
export interface KpiProvider {
  getCellKpi(cellId: string, dateRange?: { start: string; end: string }): Promise<OssKpiData | null>;
}

/**
 * Interface provider data elevasi medan / DEM untuk analisis profil elevasi dan LOS.
 */
export interface ElevationProvider {
  getElevationProfile(
    fromLat: number,
    fromLng: number,
    toLat: number,
    toLng: number,
    txHeightMeters?: number,
    rxHeightMeters?: number
  ): Promise<ElevationProfileData | null>;
}

/**
 * Implementasi stub/mock sementara (Tahap 1 — belum melakukan komputasi aktual).
 */
export class MockKpiProvider implements KpiProvider {
  async getCellKpi(_cellId: string): Promise<OssKpiData | null> {
    return null;
  }
}

export class MockElevationProvider implements ElevationProvider {
  async getElevationProfile(
    _fromLat: number,
    _fromLng: number,
    _toLat: number,
    _toLng: number
  ): Promise<ElevationProfileData | null> {
    return null;
  }
}
