import React from 'react';
import { bandShortFrequency } from '../model/bandUtils';
import { getColorForNumericValue } from '../model/colorSets';
import type {
  BtsMatchResult,
  ColorSetConfig,
  MergedSample,
  NeighborWithBts,
  PlotParamKey,
} from '../model/types';

interface ServingInfoPanelProps {
  sample: MergedSample | null;
  servingMatch?: BtsMatchResult;
  nrServingMatch?: BtsMatchResult;
  neighborsWithBts: NeighborWithBts[];
  nrNeighborsWithBts?: NeighborWithBts[];
  isPciUnmatched: boolean;
  isNrPciUnmatched?: boolean;
  hasBtsLoaded: boolean;
  colorSets: Record<PlotParamKey, ColorSetConfig>;
  activeParam: PlotParamKey | null;
}

function getContrastText(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#0F172A';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.58 ? '#0F172A' : '#FFFFFF';
}

export const ServingInfoPanel: React.FC<ServingInfoPanelProps> = ({
  sample,
  servingMatch,
  nrServingMatch,
  neighborsWithBts,
  isPciUnmatched,
  isNrPciUnmatched = false,
  hasBtsLoaded,
  colorSets,
  activeParam,
}) => {
  if (!sample) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-4 text-center bg-light-surface-container-lowest">
        <span className="material-symbols-outlined text-headline-md text-light-outline mb-1.5" aria-hidden="true">
          cell_tower
        </span>
        <div className="font-label text-label-md text-light-on-surface">
          Info Serving Cell 5G & 4G
        </div>
        <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5 max-w-xs">
          Pilih titik di peta atau baris LogGrid untuk melihat detail Serving Cell 5G, 4G, dan tabel RSRP detected set.
        </p>
      </div>
    );
  }

  // Warna 5G NR
  const nrRsrpColor = getColorForNumericValue(sample.nrRsrp, colorSets.nr_rsrp);
  const nrSinrColor = getColorForNumericValue(sample.nrSinr, colorSets.nr_sinr);
  const nrAppThpVal = sample.nrAppThroughputDlMbps ?? sample.appThroughputDlMbps;
  const nrThpColor = getColorForNumericValue(nrAppThpVal, colorSets.nr_thp_dl_app);

  // Warna 4G LTE
  const rsrpColor = getColorForNumericValue(sample.rsrp, colorSets.rsrp);
  const sinrColor = getColorForNumericValue(sample.sinr, colorSets.sinr);
  const usePhy = activeParam === 'thp_dl_phy';
  const primaryThpVal = usePhy ? sample.phyThroughputDlMbps : sample.appThroughputDlMbps;
  const secondaryThpVal = usePhy ? sample.appThroughputDlMbps : sample.phyThroughputDlMbps;
  const thpColor = getColorForNumericValue(
    primaryThpVal,
    usePhy ? colorSets.thp_dl_phy : colorSets.thp_dl_app
  );

  return (
    <div className="sidebar-scroll h-full overflow-y-scroll bg-light-surface-container-lowest flex flex-col divide-y divide-light-outline-variant text-body-sm">
      {/* Header Sampel Aktif */}
      <div className="px-3 py-2 bg-light-surface-container-low/70 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="font-label text-label-md font-semibold text-light-on-surface truncate">
            Detail Sampel · Trek #{sample.index}
          </div>
          <div className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
            {sample.dateStr} {sample.timeStr}
            {sample.hasValidGps
              ? ` · ${sample.lat.toFixed(5)}, ${sample.lon.toFixed(5)}`
              : ' · Tanpa GPS valid'}
          </div>
        </div>
        {(isNrPciUnmatched || isPciUnmatched) && (
          <span
            title="PCI serving tidak ditemukan pada database BTS yang dimuat"
            className="font-label text-label-sm font-semibold text-light-error whitespace-nowrap shrink-0"
          >
            PCI belum di BTS
          </span>
        )}
      </div>

      {/* ================================================================= */}
      {/* BAGIAN ATAS: SERVING DATA 5G NR (Garis Serving Ungu)              */}
      {/* ================================================================= */}
      <div className="shrink-0 flex flex-col divide-y divide-light-outline-variant border-l-[3px] border-l-[#9333EA]">
        {/* 5G-1. RSRP serving cell primary (SS-RSRP Serving Beam) */}
        <div>
          <div className="px-3 py-1 bg-light-surface-container flex items-center justify-center gap-2 font-label text-label-sm font-semibold text-light-on-surface-variant">
            <span
              className="inline-block w-3 h-1 rounded-full shrink-0"
              style={{ backgroundColor: '#9333EA' }}
              aria-hidden="true"
            />
            <span>5G NR — SS-RSRP Serving Beam</span>
          </div>
          <div className="grid grid-cols-3 border-t border-light-outline-variant text-center font-mono text-mono-sm tabular-nums">
            <div className="border-r border-light-outline-variant">
              <div className="px-1.5 py-0.5 bg-light-surface-container-low text-label-sm font-label text-light-on-surface-variant">
                NR Band
              </div>
              <div className="px-1.5 py-1.5 font-semibold text-light-on-surface">
                {sample.nrBand ?? '—'}
              </div>
            </div>
            <div className="border-r border-light-outline-variant">
              <div className="px-1.5 py-0.5 bg-light-surface-container-low text-label-sm font-label text-light-on-surface-variant">
                PCI
              </div>
              <div className="px-1.5 py-1.5 font-semibold text-light-on-surface">
                {sample.nrPci ?? '—'}
              </div>
            </div>
            <div>
              <div className="px-1.5 py-0.5 bg-light-surface-container-low text-label-sm font-label text-light-on-surface-variant">
                SS-RSRP
              </div>
              <div
                className="px-1.5 py-1.5 font-semibold"
                style={{
                  backgroundColor: sample.nrRsrp !== undefined ? nrRsrpColor : 'transparent',
                  color: sample.nrRsrp !== undefined ? getContrastText(nrRsrpColor) : undefined,
                }}
              >
                {sample.nrRsrp !== undefined ? `${sample.nrRsrp.toFixed(1)} dBm` : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* 5G-2. SS-SINR */}
        <div>
          <div className="px-3 py-1 bg-light-surface-container text-center font-label text-label-sm font-semibold text-light-on-surface-variant">
            SS-SINR (5G)
          </div>
          <div
            className="px-3 py-1.5 text-center font-mono text-mono-sm font-semibold tabular-nums border-t border-light-outline-variant"
            style={{
              backgroundColor: sample.nrSinr !== undefined ? nrSinrColor : 'transparent',
              color: sample.nrSinr !== undefined ? getContrastText(nrSinrColor) : undefined,
            }}
          >
            {sample.nrSinr !== undefined ? `${sample.nrSinr.toFixed(1)} dB` : '—'}
          </div>
        </div>

        {/* 5G-3. Application throughput downlink (DRATE) */}
        <div>
          <div className="px-3 py-1 bg-light-surface-container text-center font-label text-label-sm font-semibold text-light-on-surface-variant">
            Application throughput downlink 5G (DRATE)
          </div>
          <div
            className="px-3 py-1.5 text-center font-mono text-mono-sm font-semibold tabular-nums border-t border-light-outline-variant"
            style={{
              backgroundColor: nrAppThpVal !== undefined ? nrThpColor : 'transparent',
              color: nrAppThpVal !== undefined ? getContrastText(nrThpColor) : undefined,
            }}
          >
            {nrAppThpVal !== undefined ? `${nrAppThpVal.toFixed(2)} Mbps` : '—'}
          </div>
          <div className="px-3 py-1 bg-light-surface-container-low/50 text-center font-mono text-label-sm text-light-on-surface-variant tabular-nums border-t border-light-outline-variant">
            NR-ARFCN: {sample.nrArfcn ?? '—'}
            {sample.nrRsrq !== undefined ? ` · SS-RSRQ: ${sample.nrRsrq.toFixed(1)} dB` : ''}
          </div>
        </div>

        {/* 5G-4. Cell Name, Site/Cell ID, & Distance to BTS (5G) */}
        <div className="px-3 py-2 flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-label text-label-sm text-light-on-surface-variant shrink-0">
              Cell name 5G (BTS ref.)
            </span>
            <span className="font-mono text-mono-sm text-light-on-surface text-right break-all font-medium">
              {nrServingMatch
                ? nrServingMatch.cell.cellName
                : hasBtsLoaded
                  ? sample.nrPci !== undefined
                    ? 'Tidak ditemukan di BTS ref.'
                    : '—'
                  : 'Belum ada file BTS'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-light-outline-variant/60 font-mono text-label-sm tabular-nums">
            <div>
              <div className="font-label text-light-on-surface-variant">Site / Cell ID</div>
              <div className="text-light-on-surface font-medium truncate">
                {nrServingMatch ? `${nrServingMatch.cell.siteId} · ${nrServingMatch.cell.cellId}` : '—'}
              </div>
            </div>
            <div>
              <div className="font-label text-light-on-surface-variant">Jarak ke BTS</div>
              <div className="font-semibold" style={{ color: '#7E22CE' }}>
                {nrServingMatch ? `${Math.round(nrServingMatch.distanceMeters)} m` : '—'}
              </div>
            </div>
            <div>
              <div className="font-label text-light-on-surface-variant">TAC / Lobe</div>
              <div className="text-light-on-surface truncate">
                {nrServingMatch
                  ? `${nrServingMatch.cell.tac ?? '—'} · ${nrServingMatch.isBackLobe ? 'Back' : 'Main'} (${Math.round(nrServingMatch.azimuthDelta)}°)`
                  : '—'}
              </div>
            </div>
          </div>

          {nrServingMatch && nrServingMatch.collisionCount > 1 && (
            <div className="text-label-sm text-warning font-body">
              Terdeteksi {nrServingMatch.collisionCount} kandidat PCI sama — dipilih terdekat & azimuth paling sesuai.
            </div>
          )}
        </div>
      </div>

      {/* ================================================================= */}
      {/* BAGIAN BAWAH: SERVING DATA 4G LTE (Garis Serving Biru Langit)     */}
      {/* ================================================================= */}
      <div className="shrink-0 flex flex-col divide-y divide-light-outline-variant border-l-[3px] border-l-[#00B8D4]">
        {/* 4G-1. RSRP serving cell primary */}
        <div>
          <div className="px-3 py-1 bg-light-surface-container flex items-center justify-center gap-2 font-label text-label-sm font-semibold text-light-on-surface-variant">
            <span
              className="inline-block w-3 h-1 rounded-full shrink-0"
              style={{ backgroundColor: '#00E5FF' }}
              aria-hidden="true"
            />
            <span>RSRP serving cell primary (4G)</span>
          </div>
          <div className="grid grid-cols-3 border-t border-light-outline-variant text-center font-mono text-mono-sm tabular-nums">
            <div className="border-r border-light-outline-variant">
              <div className="px-1.5 py-0.5 bg-light-surface-container-low text-label-sm font-label text-light-on-surface-variant">
                Downlink Band
              </div>
              <div className="px-1.5 py-1.5 font-semibold text-light-on-surface">
                {bandShortFrequency(sample.servingBand)}
              </div>
            </div>
            <div className="border-r border-light-outline-variant">
              <div className="px-1.5 py-0.5 bg-light-surface-container-low text-label-sm font-label text-light-on-surface-variant">
                PCI
              </div>
              <div className="px-1.5 py-1.5 font-semibold text-light-on-surface">
                {sample.pci ?? '—'}
              </div>
            </div>
            <div>
              <div className="px-1.5 py-0.5 bg-light-surface-container-low text-label-sm font-label text-light-on-surface-variant">
                RSRP
              </div>
              <div
                className="px-1.5 py-1.5 font-semibold"
                style={{
                  backgroundColor: sample.rsrp !== undefined ? rsrpColor : 'transparent',
                  color: sample.rsrp !== undefined ? getContrastText(rsrpColor) : undefined,
                }}
              >
                {sample.rsrp !== undefined ? `${sample.rsrp.toFixed(1)} dBm` : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* 4G-2. RS SNR */}
        <div>
          <div className="px-3 py-1 bg-light-surface-container text-center font-label text-label-sm font-semibold text-light-on-surface-variant">
            RS SNR
          </div>
          <div
            className="px-3 py-1.5 text-center font-mono text-mono-sm font-semibold tabular-nums border-t border-light-outline-variant"
            style={{
              backgroundColor: sample.sinr !== undefined ? sinrColor : 'transparent',
              color: sample.sinr !== undefined ? getContrastText(sinrColor) : undefined,
            }}
          >
            {sample.sinr !== undefined ? `${sample.sinr.toFixed(1)} dB` : '—'}
          </div>
        </div>

        {/* 4G-3. Throughput Downlink (App / PHY) */}
        <div>
          <div className="px-3 py-1 bg-light-surface-container text-center font-label text-label-sm font-semibold text-light-on-surface-variant">
            {usePhy
              ? 'PDSCH / PHY throughput downlink (CQI)'
              : 'Application throughput downlink (DRATE)'}
          </div>
          <div
            className="px-3 py-1.5 text-center font-mono text-mono-sm font-semibold tabular-nums border-t border-light-outline-variant"
            style={{
              backgroundColor: primaryThpVal !== undefined ? thpColor : 'transparent',
              color: primaryThpVal !== undefined ? getContrastText(thpColor) : undefined,
            }}
          >
            {primaryThpVal !== undefined ? `${primaryThpVal.toFixed(2)} Mbps` : '—'}
          </div>
          <div className="px-3 py-1 bg-light-surface-container-low/50 text-center font-mono text-label-sm text-light-on-surface-variant tabular-nums border-t border-light-outline-variant">
            {usePhy ? 'App. rate DL (DRATE)' : 'PDSCH/PHY DL (CQI)'}:{' '}
            {secondaryThpVal !== undefined ? `${secondaryThpVal.toFixed(2)} Mbps` : '—'}
            {sample.rsrq !== undefined ? ` · RSRQ: ${sample.rsrq.toFixed(1)} dB` : ''}
          </div>
        </div>

        {/* 4G-4. Cell Name, Cell ID, & Distance to BTS */}
        <div className="px-3 py-2 flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-label text-label-sm text-light-on-surface-variant shrink-0">
              Cell name (BTS ref.)
            </span>
            <span className="font-mono text-mono-sm text-light-on-surface text-right break-all font-medium">
              {servingMatch
                ? servingMatch.cell.cellName
                : hasBtsLoaded
                  ? 'Tidak ditemukan di BTS ref.'
                  : 'Belum ada file BTS'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-light-outline-variant/60 font-mono text-label-sm tabular-nums">
            <div>
              <div className="font-label text-light-on-surface-variant">Site / Cell ID</div>
              <div className="text-light-on-surface font-medium truncate">
                {servingMatch ? `${servingMatch.cell.siteId} · ${servingMatch.cell.cellId}` : '—'}
              </div>
            </div>
            <div>
              <div className="font-label text-light-on-surface-variant">Jarak ke BTS</div>
              <div className="text-light-primary font-semibold">
                {servingMatch ? `${Math.round(servingMatch.distanceMeters)} m` : '—'}
              </div>
            </div>
            <div>
              <div className="font-label text-light-on-surface-variant">TAC / Lobe</div>
              <div className="text-light-on-surface truncate">
                {servingMatch
                  ? `${servingMatch.cell.tac ?? '—'} · ${servingMatch.isBackLobe ? 'Back' : 'Main'} (${Math.round(servingMatch.azimuthDelta)}°)`
                  : '—'}
              </div>
            </div>
          </div>

          {servingMatch && servingMatch.collisionCount > 1 && (
            <div className="text-label-sm text-warning font-body">
              Terdeteksi {servingMatch.collisionCount} kandidat PCI sama — dipilih terdekat & azimuth paling sesuai.
            </div>
          )}
        </div>

        {/* 4G-5. RSRP detected set with BTS ref. information */}
        <div className="flex flex-col pb-4">
          <div className="px-3 py-1 bg-light-surface-container text-center font-label text-label-sm font-semibold text-light-on-surface-variant">
            RSRP detected set with BTS ref. information ({neighborsWithBts.length})
          </div>

          {neighborsWithBts.length === 0 ? (
            <div className="px-3 py-4 text-center text-body-sm text-light-on-surface-variant">
              Tidak ada neighbor terdeteksi pada sampel ini.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse font-mono text-label-sm tabular-nums">
                  <thead>
                    <tr className="bg-light-surface-container-low border-y border-light-outline-variant text-light-on-surface-variant font-label">
                      <th className="px-2 py-1 text-left font-medium">PCI</th>
                      <th className="px-2 py-1 text-right font-medium">RSRP</th>
                      <th className="px-2 py-1 text-right font-medium">RSRQ</th>
                      <th className="px-2 py-1 text-left font-medium">Site name</th>
                      <th className="px-2 py-1 text-left font-medium">Cell ID</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant/60">
                    {neighborsWithBts.map((nb, idx) => {
                      const nbColor = getColorForNumericValue(nb.rsrp, colorSets.rsrp);
                      return (
                        <tr key={`${nb.pci}-${idx}`} className="hover:bg-light-surface-container-low/60">
                          <td className="px-2 py-1 font-medium text-light-on-surface">{nb.pci}</td>
                          <td
                            className="px-2 py-1 text-right font-medium"
                            style={{
                              backgroundColor: nb.rsrp !== undefined ? nbColor : 'transparent',
                              color: nb.rsrp !== undefined ? getContrastText(nbColor) : undefined,
                            }}
                          >
                            {nb.rsrp !== undefined ? `${nb.rsrp.toFixed(1)}` : '—'}
                          </td>
                          <td className="px-2 py-1 text-right text-light-on-surface">
                            {nb.rsrq !== undefined ? `${nb.rsrq.toFixed(1)}` : '—'}
                          </td>
                          <td className="px-2 py-1 text-light-on-surface truncate max-w-[78px]">
                            {nb.matchedBts ? nb.matchedBts.cell.siteId : '—'}
                          </td>
                          <td className="px-2 py-1 text-light-on-surface-variant truncate max-w-[82px]">
                            {nb.matchedBts ? nb.matchedBts.cell.cellId : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {neighborsWithBts.some((n) => n.matchedBts) && (
                <div className="border-t border-light-outline-variant bg-light-surface-container-low/40 px-3 py-1.5">
                  <div className="font-label text-label-sm text-light-on-surface-variant mb-1">
                    Cell name (Detected Set)
                  </div>
                  <div className="flex flex-col gap-0.5 font-mono text-[11px] text-light-on-surface">
                    {neighborsWithBts
                      .filter((n) => n.matchedBts)
                      .map((n, idx) => (
                        <div key={`cn-${n.pci}-${idx}`} className="truncate">
                          PCI {n.pci}: {n.matchedBts!.cell.cellName} ({Math.round(n.matchedBts!.distanceMeters)} m)
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
