import React, { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatParamValue, getSampleParamValue } from '../model/colorSets';
import { getParamDefinition } from '../model/paramCatalog';
import type { MergedSample, PlotParamKey } from '../model/types';

interface ParameterChartProps {
  samples: MergedSample[];
  activeParam: PlotParamKey | null;
  selectedSampleIndex: number | null;
  onSelectSampleIndex: (sampleIndex: number) => void;
  onSwitchParam: (paramKey: PlotParamKey) => void;
}

interface ChartPoint {
  index: number;
  timeStr: string;
  value: number | null;
  rawLabel: string;
  pci?: number;
  band?: string;
}

const BAND_NUMERIC_MAP: Record<string, number> = {
  L700: 700,
  L850: 850,
  L900: 900,
  L1800: 1800,
  L2100: 2100,
  L2300: 2300,
  L2600: 2600,
};

export const ParameterChart: React.FC<ParameterChartProps> = ({
  samples,
  activeParam,
  selectedSampleIndex,
  onSelectSampleIndex,
  onSwitchParam,
}) => {
  const paramDef = activeParam ? getParamDefinition(activeParam) : null;

  // Downsample ringan jika sampel > 1500 agar Recharts tetap responsif
  const chartData = useMemo<ChartPoint[]>(() => {
    if (!activeParam || samples.length === 0) return [];
    const maxPoints = 1200;
    const step = samples.length > maxPoints ? Math.ceil(samples.length / maxPoints) : 1;

    const out: ChartPoint[] = [];
    for (let i = 0; i < samples.length; i += step) {
      const s = samples[i];
      const raw = getSampleParamValue(s, activeParam);
      let numericVal: number | null = null;
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        numericVal = Number(raw.toFixed(2));
      } else if (typeof raw === 'string' && activeParam === 'serving_band') {
        numericVal = BAND_NUMERIC_MAP[raw.toUpperCase()] ?? null;
      }

      out.push({
        index: s.index,
        timeStr: s.timeStr.slice(0, 8),
        value: numericVal,
        rawLabel: formatParamValue(raw, activeParam),
        pci: s.pci,
        band: s.servingBand,
      });
    }
    return out;
  }, [samples, activeParam]);

  const isThroughputParam = activeParam === 'thp_dl_app' || activeParam === 'thp_dl_phy';

  if (!activeParam || !paramDef || samples.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-4 text-center bg-light-surface-container-lowest">
        <span className="material-symbols-outlined text-headline-md text-light-outline mb-1.5" aria-hidden="true">
          show_chart
        </span>
        <div className="font-label text-label-md text-light-on-surface">
          Grafik Profil Parameter
        </div>
        <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5 max-w-xs">
          Pilih logfile dan parameter pada sidebar kiri untuk melihat profil waktu & klik grafik untuk sinkronisasi ke peta.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-light-surface-container-lowest">
      <div className="px-3 py-2 border-b border-light-outline-variant bg-light-surface-container-low/60 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-label text-label-md font-semibold text-light-on-surface truncate">
            Profil {paramDef.label} {paramDef.unit ? `(${paramDef.unit})` : ''}
          </div>
          <div className="font-mono text-label-sm text-light-on-surface-variant truncate">
            Sumber: {paramDef.sourceHint} · Klik grafik untuk pindah marker peta
          </div>
        </div>

        {isThroughputParam && (
          <div
            role="group"
            aria-label="Sumber Throughput DL"
            className="inline-flex items-center p-0.5 rounded bg-light-surface-container border border-light-outline-variant gap-0.5 shrink-0"
          >
            <button
              type="button"
              onClick={() => onSwitchParam('thp_dl_app')}
              className={`px-2 py-0.5 rounded-sm font-label text-label-sm whitespace-nowrap transition-colors ${
                activeParam === 'thp_dl_app'
                  ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant/60'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              App (DRATE)
            </button>
            <button
              type="button"
              onClick={() => onSwitchParam('thp_dl_phy')}
              className={`px-2 py-0.5 rounded-sm font-label text-label-sm whitespace-nowrap transition-colors ${
                activeParam === 'thp_dl_phy'
                  ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant/60'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              PHY (CQI)
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-[190px] p-2">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 8, right: 14, left: -12, bottom: 4 }}
            onClick={(state) => {
              const payload = (state as { activePayload?: Array<{ payload?: ChartPoint }> })
                ?.activePayload?.[0]?.payload;
              if (payload && typeof payload.index === 'number') {
                onSelectSampleIndex(payload.index);
              }
            }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis
              dataKey="index"
              tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'Reddit Mono, monospace' }}
              tickFormatter={(idx) => {
                const pt = chartData.find((d) => d.index === idx);
                return pt ? pt.timeStr : `#${idx}`;
              }}
              minTickGap={34}
            />
            <YAxis
              tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'Reddit Mono, monospace' }}
              domain={['auto', 'auto']}
              width={52}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const pt = payload[0].payload as ChartPoint;
                return (
                  <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded px-2.5 py-1.5 shadow-elev-2 font-mono text-mono-sm">
                    <div className="font-semibold text-light-on-surface">
                      Trek #{pt.index} · {pt.timeStr}
                    </div>
                    <div className="text-light-primary">
                      {paramDef.shortLabel}: {pt.rawLabel}
                    </div>
                    <div className="text-light-on-surface-variant text-label-sm">
                      PCI: {pt.pci ?? '—'} · Band: {pt.band ?? '—'}
                    </div>
                  </div>
                );
              }}
            />
            {selectedSampleIndex !== null && (
              <ReferenceLine
                x={selectedSampleIndex}
                stroke="#00E5FF"
                strokeWidth={2}
                strokeDasharray="3 2"
              />
            )}
            <Line
              type={paramDef.dataType === 'categorical' ? 'stepAfter' : 'monotone'}
              dataKey="value"
              stroke="#005048"
              strokeWidth={1.8}
              dot={false}
              activeDot={{
                r: 5,
                fill: '#00E5FF',
                stroke: '#0F172A',
                strokeWidth: 1.5,
              }}
              connectNulls
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
