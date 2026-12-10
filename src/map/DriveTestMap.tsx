import L from 'leaflet';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildSectorWedgePoints } from '../bts/btsMatcher';
import { BAND_COLOR_MAP, getBandColor } from '../model/bandUtils';
import {
  computeLegendBuckets,
  formatParamValue,
  getSampleColor,
  getSampleParamValue,
} from '../model/colorSets';
import { getParamDefinition } from '../model/paramCatalog';
import { loadSavedMapState, saveMapState } from '../model/storage';
import { MapToolsPanel } from './MapToolsPanel';
import {
  computePolygonAreaSqMeters,
  computePolygonCentroid,
  computePolygonPerimeterMeters,
  computePolygonRfStats,
  computePolylineDistanceMeters,
  formatArea,
  formatDistance,
  haversineDistanceMeters,
  type LatLngTuple,
  type MapToolId,
} from './mapToolsUtils';
import type {
  BtsCell,
  BtsMatchResult,
  ColorSetConfig,
  LoadedLogFile,
  MapBasemapOption,
  MergedSample,
  NeighborWithBts,
  PlotParamKey,
} from '../model/types';

interface DriveTestMapProps {
  visibleLogfiles: LoadedLogFile[];
  activeLogfileId: string | null;
  activeParam: PlotParamKey | null;
  colorSets: Record<PlotParamKey, ColorSetConfig>;
  btsCells: BtsCell[];
  activeBasemap: MapBasemapOption;
  selectedSample: MergedSample | null;
  servingMatch?: BtsMatchResult;
  nrServingMatch?: BtsMatchResult;
  neighborsWithBts: NeighborWithBts[];
  nrNeighborsWithBts?: NeighborWithBts[];
  onSelectSample: (logfileId: string, sampleIndex: number) => void;
  onOpenUploadNmf: () => void;
  onLoadDemoDataset: () => void;
  isSessionHydrated: boolean;
  isRestoringSession: boolean;
}

export const DriveTestMap: React.FC<DriveTestMapProps> = ({
  visibleLogfiles,
  activeLogfileId,
  activeParam,
  colorSets,
  btsCells,
  activeBasemap,
  selectedSample,
  servingMatch,
  nrServingMatch,
  neighborsWithBts,
  nrNeighborsWithBts = [],
  onSelectSample,
  onOpenUploadNmf,
  onLoadDemoDataset,
  isSessionHydrated,
  isRestoringSession,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const canvasRendererRef = useRef<L.Canvas | null>(null);

  const trackGroupRef = useRef<L.LayerGroup | null>(null);
  const btsGroupRef = useRef<L.LayerGroup | null>(null);
  const selectionGroupRef = useRef<L.LayerGroup | null>(null);
  const toolsGroupRef = useRef<L.LayerGroup | null>(null);
  const zoomBoxGroupRef = useRef<L.LayerGroup | null>(null);

  const initialMapStateRef = useRef(loadSavedMapState());
  const skipInitialAutoFitRef = useRef<boolean>(
    Boolean(initialMapStateRef.current.center && initialMapStateRef.current.zoom !== undefined)
  );
  const hasHydratedSelectionRef = useRef<boolean>(false);
  const prevSelectedSampleIdRef = useRef<string | null>(null);

  const [btsBandFilter, setBtsBandFilter] = useState<string>(
    () => initialMapStateRef.current.btsBandFilter
  );
  const [showNeighborLines, setShowNeighborLines] = useState<boolean>(
    () => initialMapStateRef.current.showNeighborLines
  );
  const [showLegend, setShowLegend] = useState<boolean>(
    () => initialMapStateRef.current.showLegend
  );

  // State 7 Map Tools (Arrow, Pan, Zoom In, Zoom Out, Center, Distances, Draw Polygon)
  const [activeTool, setActiveTool] = useState<MapToolId>('select');
  const [activeMeasurePoints, setActiveMeasurePoints] = useState<LatLngTuple[]>([]);
  const [completedMeasures, setCompletedMeasures] = useState<LatLngTuple[][]>([]);
  const [activePolygonPoints, setActivePolygonPoints] = useState<LatLngTuple[]>([]);
  const [completedPolygons, setCompletedPolygons] = useState<LatLngTuple[][]>([]);
  const [hoverLatLng, setHoverLatLng] = useState<LatLngTuple | null>(null);

  const activeToolRef = useRef<MapToolId>(activeTool);
  activeToolRef.current = activeTool;
  const activeMeasurePointsRef = useRef<LatLngTuple[]>(activeMeasurePoints);
  activeMeasurePointsRef.current = activeMeasurePoints;
  const activePolygonPointsRef = useRef<LatLngTuple[]>(activePolygonPoints);
  activePolygonPointsRef.current = activePolygonPoints;
  const visibleLogfilesRef = useRef<LoadedLogFile[]>(visibleLogfiles);
  visibleLogfilesRef.current = visibleLogfiles;

  useEffect(() => {
    saveMapState({ btsBandFilter, showNeighborLines, showLegend });
  }, [btsBandFilter, showNeighborLines, showLegend]);

  const onSelectSampleRef = useRef(onSelectSample);
  onSelectSampleRef.current = onSelectSample;

  // Daftar band unik dari database BTS yang terimpor
  const availableBtsBands = useMemo(() => {
    const set = new Set<string>();
    for (const c of btsCells) {
      if (c.band) set.add(c.band.toUpperCase());
    }
    return Array.from(set).sort();
  }, [btsCells]);

  // Semua sampel valid dari logfile yang dicentang untuk legenda
  const plottedValidSamples = useMemo(() => {
    const out: MergedSample[] = [];
    for (const lf of visibleLogfiles) {
      for (const s of lf.samples) {
        if (s.hasValidGps) out.push(s);
      }
    }
    return out;
  }, [visibleLogfiles]);

  const legendBuckets = useMemo(() => {
    if (!activeParam) return [];
    return computeLegendBuckets(plottedValidSamples, activeParam, colorSets);
  }, [plottedValidSamples, activeParam, colorSets]);

  const activeParamDef = activeParam ? getParamDefinition(activeParam) : null;

  // 1. Inisialisasi peta Leaflet sekali
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const canvasRenderer = L.canvas({ padding: 0.5 });
    canvasRendererRef.current = canvasRenderer;

    const initialCenter = initialMapStateRef.current.center ?? [0.5295, 123.0588];
    const initialZoom = initialMapStateRef.current.zoom ?? 15;

    const map = L.map(containerRef.current, {
      center: initialCenter, // Default Gorontalo / Indonesia atau posisi terakhir
      zoom: initialZoom,
      preferCanvas: true,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomleft' }).addTo(map);
    L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map);

    btsGroupRef.current = L.layerGroup().addTo(map);
    trackGroupRef.current = L.layerGroup().addTo(map);
    selectionGroupRef.current = L.layerGroup().addTo(map);
    toolsGroupRef.current = L.layerGroup().addTo(map);
    zoomBoxGroupRef.current = L.layerGroup().addTo(map);

    const persistViewport = () => {
      const c = map.getCenter();
      saveMapState({
        center: [Number(c.lat.toFixed(6)), Number(c.lng.toFixed(6))],
        zoom: map.getZoom(),
      });
    };
    map.on('moveend', persistViewport);
    map.on('zoomend', persistViewport);

    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      map.off('moveend', persistViewport);
      map.off('zoomend', persistViewport);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // 2. Sinkronisasi basemap tile layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    tileLayerRef.current = L.tileLayer(activeBasemap.url, {
      attribution: activeBasemap.attribution,
      maxZoom: activeBasemap.maxZoom,
    }).addTo(map);
  }, [activeBasemap]);

  // 3. Render sektor BTS (juring / wedge + label nama site)
  useEffect(() => {
    const btsGroup = btsGroupRef.current;
    const renderer = canvasRendererRef.current;
    if (!btsGroup || !renderer) return;

    btsGroup.clearLayers();
    if (btsCells.length === 0 || btsBandFilter === 'HIDE') return;

    const filteredCells =
      btsBandFilter === 'ALL'
        ? btsCells
        : btsCells.filter((c) => c.band.toUpperCase() === btsBandFilter);

    const uniqueSites = new Map<string, { lat: number; lng: number }>();

    // Urutkan agar band berfrekuensi rendah (radius sedikit lebih besar) berada di bawah
    const bandRadius = (band: string): number => {
      const b = band.toUpperCase();
      if (b === 'L900' || b === 'L700' || b === 'L850') return 46;
      if (b === 'L1800') return 38;
      if (b === 'L2100') return 31;
      if (b === 'L2300' || b === 'L2600') return 25;
      return 35;
    };

    const sortedCells = [...filteredCells].sort(
      (a, b) => bandRadius(b.band) - bandRadius(a.band)
    );

    for (const cell of sortedCells) {
      const wedgePoints = buildSectorWedgePoints(cell, bandRadius(cell.band), 8);
      const fillColor = getBandColor(cell.band);

      const poly = L.polygon(wedgePoints, {
        renderer,
        color: '#1E293B',
        weight: 0.9,
        fillColor,
        fillOpacity: 0.72,
      });

      poly.bindTooltip(
        `<div style="font-family:'Reddit Mono',monospace;font-size:11px;line-height:1.45;">
          <div style="font-weight:700;color:#0F172A;">${cell.siteId} · ${cell.band}</div>
          <div>${cell.cellName}</div>
          <div>PCI: <b>${cell.pci}</b> · Az: ${cell.azimuth}° · BW: ${cell.beamWidth}°</div>
          <div>CI: ${cell.cellId}${cell.tac ? ` · TAC: ${cell.tac}` : ''}</div>
          ${cell.antennaHeight !== undefined || cell.tilt !== undefined ? `<div>Tinggi: ${cell.antennaHeight ?? '—'} m · Tilt: ${cell.tilt ?? '—'}°</div>` : ''}
        </div>`,
        { sticky: true, direction: 'top' }
      );
      poly.addTo(btsGroup);

      if (!uniqueSites.has(cell.siteId)) {
        uniqueSites.set(cell.siteId, { lat: cell.lat, lng: cell.lng });
      }
    }

    // Label nama site di atas pusat menara (gaya Nemo Analyze gambar referensi 1)
    for (const [siteId, coords] of uniqueSites.entries()) {
      const labelMarker = L.marker([coords.lat, coords.lng], {
        interactive: false,
        icon: L.divIcon({
          className: 'dt-site-label-icon',
          html: `<div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:11px;font-weight:700;color:#0F172A;text-shadow:-1px -1px 0 #fff,1px -1px 0 #fff,-1px 1px 0 #fff,1px 1px 0 #fff;white-space:nowrap;transform:translate(-50%, 10px);pointer-events:none;">${siteId}</div>`,
          iconSize: [0, 0],
        }),
      });
      labelMarker.addTo(btsGroup);
    }
  }, [btsCells, btsBandFilter]);

  // 4. Render titik drive test & polyline di Canvas
  useEffect(() => {
    const trackGroup = trackGroupRef.current;
    const renderer = canvasRendererRef.current;
    if (!trackGroup || !renderer) return;

    trackGroup.clearLayers();
    if (!activeParam || visibleLogfiles.length === 0) return;

    const paramDef = getParamDefinition(activeParam);

    for (const lf of visibleLogfiles) {
      const validSamples = lf.samples.filter((s) => s.hasValidGps);
      if (validSamples.length === 0) continue;

      // Polyline tipis penghubung rute
      const latLngs: [number, number][] = validSamples.map((s) => [s.lat, s.lon]);
      L.polyline(latLngs, {
        renderer,
        color: lf.id === activeLogfileId ? '#334155' : '#64748B',
        weight: 1.5,
        opacity: lf.id === activeLogfileId ? 0.5 : 0.3,
        interactive: false,
      }).addTo(trackGroup);

      // Circle marker berwarna per sampel (Canvas renderer untuk puluhan ribu titik)
      const markerRadius = validSamples.length > 5000 ? 3.5 : 5;
      for (let i = 0; i < validSamples.length; i++) {
        const s = validSamples[i];
        const fillColor = getSampleColor(s, activeParam, colorSets);
        const val = getSampleParamValue(s, activeParam);
        const formattedVal = formatParamValue(val, activeParam);

        const circle = L.circleMarker([s.lat, s.lon], {
          renderer,
          radius: markerRadius,
          fillColor,
          color: '#0F172A',
          weight: 0.6,
          fillOpacity: 0.92,
          opacity: 0.55,
        });

        circle.on('click', (e: L.LeafletMouseEvent) => {
          if (activeToolRef.current === 'select') {
            L.DomEvent.stopPropagation(e);
            onSelectSampleRef.current(lf.id, s.index);
          }
        });

        const pciLabel = paramDef.tech === '5G' ? `NR PCI: ${s.nrPci ?? '—'}` : `PCI: ${s.pci ?? '—'}`;
        const bandLabel = paramDef.tech === '5G' ? `Band: ${s.nrBand ?? '—'}` : `Band: ${s.servingBand ?? '—'}`;
        circle.bindTooltip(
          `<div style="font-family:'Reddit Mono',monospace;font-size:11px;line-height:1.45;">
            <div style="font-weight:700;color:#0F172A;">${s.timeStr} · Trek #${s.index}</div>
            <div>${paramDef.shortLabel}: <b>${formattedVal}</b></div>
            <div>${pciLabel} · ${bandLabel}</div>
            ${visibleLogfiles.length > 1 ? `<div style="color:#475569;font-size:10px;">${lf.name}</div>` : ''}
          </div>`,
          { sticky: true, direction: 'top', offset: [0, -6] }
        );

        circle.addTo(trackGroup);
      }
    }
  }, [visibleLogfiles, activeLogfileId, activeParam, colorSets]);

  // 5. Auto fitBounds saat logfile baru dimuat atau daftar visibleLogfiles berubah
  const fitRouteBounds = () => {
    const map = mapRef.current;
    if (!map) return;
    const pts: [number, number][] = [];
    for (const lf of visibleLogfiles) {
      for (const s of lf.samples) {
        if (s.hasValidGps) pts.push([s.lat, s.lon]);
      }
    }
    if (pts.length === 0 && btsCells.length > 0) {
      for (const c of btsCells) pts.push([c.lat, c.lng]);
    }
    if (pts.length > 0) {
      const bounds = L.latLngBounds(pts);
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 17 });
    }
  };

  const prevFitKeyRef = useRef<string>('');
  useEffect(() => {
    if (!isSessionHydrated) return;
    const fitKey = `${visibleLogfiles.map((l) => l.id).join(',')}|${btsCells.length > 0 ? 'bts' : ''}`;
    if (skipInitialAutoFitRef.current) {
      skipInitialAutoFitRef.current = false;
      prevFitKeyRef.current = fitKey;
      return;
    }
    if (fitKey !== prevFitKeyRef.current && (visibleLogfiles.length > 0 || btsCells.length > 0)) {
      prevFitKeyRef.current = fitKey;
      fitRouteBounds();
    }
  }, [visibleLogfiles, btsCells.length, isSessionHydrated]);

  // 6. Render marker aktif, garis serving 4G (Biru Langit) + 5G (Ungu) bersamaan, & garis detected/neighbor (tetap amber)
  useEffect(() => {
    const selGroup = selectionGroupRef.current;
    const map = mapRef.current;
    if (!selGroup || !map) return;

    selGroup.clearLayers();
    if (!selectedSample || !selectedSample.hasValidGps) return;

    const has4gServing = Boolean(servingMatch);
    const has5gServing = Boolean(nrServingMatch);
    const hasBothServing = has4gServing && has5gServing;

    // Garis emas/amber tipis ke neighbor BTS (detected set) — tetap sama untuk 4G & 5G
    if (showNeighborLines) {
      const drawnSiteIds = new Set<string>();
      const allNeighbors = [...neighborsWithBts, ...nrNeighborsWithBts];
      for (const nb of allNeighbors) {
        if (!nb.matchedBts) continue;
        const c = nb.matchedBts.cell;
        const key = `${c.siteId}-${c.pci}`;
        if (drawnSiteIds.has(key)) continue;
        drawnSiteIds.add(key);

        L.polyline(
          [
            [selectedSample.lat, selectedSample.lon],
            [c.lat, c.lng],
          ],
          {
            color: '#D97706',
            weight: 1.3,
            opacity: 0.7,
            interactive: false,
          }
        ).addTo(selGroup);
      }
    }

    // Cek apakah BTS 4G & 5G berada di koordinat site yang sama persis
    const isSameTower =
      hasBothServing &&
      Math.abs(servingMatch!.cell.lat - nrServingMatch!.cell.lat) < 1e-6 &&
      Math.abs(servingMatch!.cell.lng - nrServingMatch!.cell.lng) < 1e-6;

    // 1) Garis Serving 4G — Biru Langit (#00E5FF)
    if (servingMatch) {
      const bts4g = servingMatch.cell;
      const lat1 = selectedSample.lat;
      const lng1 = selectedSample.lon;
      const lat2 = bts4g.lat;
      const lng2 = bts4g.lng;

      let linePoints4g: [number, number][] = [
        [lat1, lng1],
        [lat2, lng2],
      ];
      let labelPos4g: [number, number] = [(lat1 + lat2) / 2, (lng1 + lng2) / 2];

      if (isSameTower) {
        // Lengkungkan sedikit ke satu sisi agar garis 4G (biru langit) & 5G (ungu) sama-sama terlihat jelas
        const dLat = lat2 - lat1;
        const dLng = lng2 - lng1;
        const offsetScale = 0.08;
        const midLat = (lat1 + lat2) / 2 - dLng * offsetScale;
        const midLng = (lng1 + lng2) / 2 + dLat * offsetScale;
        linePoints4g = [
          [lat1, lng1],
          [midLat, midLng],
          [lat2, lng2],
        ];
        labelPos4g = [midLat, midLng];
      }

      L.polyline(linePoints4g, {
        color: '#00E5FF',
        weight: 3.5,
        opacity: 0.95,
        interactive: false,
      }).addTo(selGroup);

      const distLabel4g = hasBothServing
        ? `4G · ${Math.round(servingMatch.distanceMeters)} m`
        : `${Math.round(servingMatch.distanceMeters)} m`;

      L.marker(labelPos4g, {
        interactive: false,
        icon: L.divIcon({
          className: 'dt-distance-label',
          html: `<div style="background:#0F172A;color:#FFFFFF;font-family:'Reddit Mono',monospace;font-size:11px;font-weight:600;padding:2px 6px;border-radius:3px;border:1px solid #00E5FF;white-space:nowrap;transform:translate(-50%,-50%);box-shadow:0 2px 6px rgba(0,0,0,0.3);">${distLabel4g}</div>`,
          iconSize: [0, 0],
        }),
      }).addTo(selGroup);
    }

    // 2) Garis Serving 5G — Ungu (#9333EA)
    if (nrServingMatch) {
      const bts5g = nrServingMatch.cell;
      const lat1 = selectedSample.lat;
      const lng1 = selectedSample.lon;
      const lat2 = bts5g.lat;
      const lng2 = bts5g.lng;

      let linePoints5g: [number, number][] = [
        [lat1, lng1],
        [lat2, lng2],
      ];
      let labelPos5g: [number, number] = [(lat1 + lat2) / 2, (lng1 + lng2) / 2];

      if (isSameTower) {
        // Lengkungkan sedikit ke sisi berlawanan dari garis 4G agar keduanya jelas terbaca
        const dLat = lat2 - lat1;
        const dLng = lng2 - lng1;
        const offsetScale = 0.08;
        const midLat = (lat1 + lat2) / 2 + dLng * offsetScale;
        const midLng = (lng1 + lng2) / 2 - dLat * offsetScale;
        linePoints5g = [
          [lat1, lng1],
          [midLat, midLng],
          [lat2, lng2],
        ];
        labelPos5g = [midLat, midLng];
      }

      L.polyline(linePoints5g, {
        color: '#9333EA',
        weight: 3.5,
        opacity: 0.95,
        interactive: false,
      }).addTo(selGroup);

      const distLabel5g = hasBothServing
        ? `5G · ${Math.round(nrServingMatch.distanceMeters)} m`
        : `5G · ${Math.round(nrServingMatch.distanceMeters)} m`;

      L.marker(labelPos5g, {
        interactive: false,
        icon: L.divIcon({
          className: 'dt-distance-label',
          html: `<div style="background:#0F172A;color:#FFFFFF;font-family:'Reddit Mono',monospace;font-size:11px;font-weight:600;padding:2px 6px;border-radius:3px;border:1px solid #A855F7;white-space:nowrap;transform:translate(-50%,-50%);box-shadow:0 2px 6px rgba(0,0,0,0.3);">${distLabel5g}</div>`,
          iconSize: [0, 0],
        }),
      }).addTo(selGroup);
    }

    // Marker aktif sampel terpilih
    const is5gParam = activeParam?.startsWith('nr_') ?? false;
    L.circleMarker([selectedSample.lat, selectedSample.lon], {
      radius: 8,
      color: '#0F172A',
      weight: 2.5,
      fillColor: is5gParam || (!has4gServing && has5gServing) ? '#A855F7' : '#00E5FF',
      fillOpacity: 1,
    }).addTo(selGroup);

    // Geser peta perlahan jika marker playback berubah & keluar batas viewport
    const sampleChangedAfterHydration =
      hasHydratedSelectionRef.current && prevSelectedSampleIdRef.current !== selectedSample.id;
    prevSelectedSampleIdRef.current = selectedSample.id;
    if (isSessionHydrated) {
      hasHydratedSelectionRef.current = true;
    }

    if (
      sampleChangedAfterHydration &&
      !map.getBounds().contains([selectedSample.lat, selectedSample.lon])
    ) {
      map.panTo([selectedSample.lat, selectedSample.lon], { animate: true, duration: 0.25 });
    }
  }, [
    selectedSample,
    activeParam,
    servingMatch,
    nrServingMatch,
    neighborsWithBts,
    nrNeighborsWithBts,
    showNeighborLines,
    isSessionHydrated,
  ]);

  // 7. Aksi & interaksi 7 Map Tools (Arrow, Pan, Zoom In, Zoom Out, Center, Distances, Draw Polygon)
  const finishActiveDraw = useCallback(() => {
    if (activeToolRef.current === 'distance') {
      setActiveMeasurePoints((prev) => {
        if (prev.length >= 2) {
          setCompletedMeasures((list) => [...list, prev]);
        }
        return [];
      });
      setHoverLatLng(null);
    } else if (activeToolRef.current === 'polygon') {
      setActivePolygonPoints((prev) => {
        if (prev.length >= 3) {
          setCompletedPolygons((list) => [...list, prev]);
        }
        return [];
      });
      setHoverLatLng(null);
    }
  }, []);

  const undoActiveDrawPoint = useCallback(() => {
    if (activeToolRef.current === 'distance') {
      setActiveMeasurePoints((prev) => prev.slice(0, -1));
    } else if (activeToolRef.current === 'polygon') {
      setActivePolygonPoints((prev) => prev.slice(0, -1));
    }
  }, []);

  const handleSelectTool = useCallback((nextTool: MapToolId) => {
    // Selesaikan gambar jarak/poligon yang sedang berjalan sebelum berganti alat
    if (activeToolRef.current === 'distance' && nextTool !== 'distance') {
      if (activeMeasurePointsRef.current.length >= 2) {
        const snapshot = [...activeMeasurePointsRef.current];
        setCompletedMeasures((list) => [...list, snapshot]);
      }
      setActiveMeasurePoints([]);
      setHoverLatLng(null);
    }
    if (activeToolRef.current === 'polygon' && nextTool !== 'polygon') {
      if (activePolygonPointsRef.current.length >= 3) {
        const snapshot = [...activePolygonPointsRef.current];
        setCompletedPolygons((list) => [...list, snapshot]);
      }
      setActivePolygonPoints([]);
      setHoverLatLng(null);
    }
    setActiveTool(nextTool);
  }, []);

  const handleCenterOnSelectedSample = useCallback(() => {
    const map = mapRef.current;
    if (!map || !selectedSample || !selectedSample.hasValidGps) return;
    map.setView([selectedSample.lat, selectedSample.lon], Math.max(map.getZoom(), 16), {
      animate: true,
    });
  }, [selectedSample]);

  // Sinkronkan mode cursor, dragging, dan event mouse peta sesuai alat aktif
  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    const zoomBoxGroup = zoomBoxGroupRef.current;
    if (!map || !container) return;

    const cursorMap: Record<MapToolId, string> = {
      select: 'default',
      pan: 'grab',
      'zoom-in': 'zoom-in',
      'zoom-out': 'zoom-out',
      center: 'crosshair',
      distance: 'crosshair',
      polygon: 'crosshair',
    };
    container.style.cursor = cursorMap[activeTool];

    if (activeTool === 'pan' || activeTool === 'distance' || activeTool === 'polygon') {
      map.dragging.enable();
    } else {
      map.dragging.disable();
    }

    if (activeTool === 'select' || activeTool === 'pan') {
      map.doubleClickZoom.enable();
    } else {
      map.doubleClickZoom.disable();
    }

    let zoomDragStartPoint: L.Point | null = null;
    let zoomDragStartLatLng: L.LatLng | null = null;
    let zoomBoxLayer: L.Rectangle | null = null;
    let suppressNextClick = false;

    const clearZoomBox = () => {
      if (zoomBoxLayer && zoomBoxGroup) {
        zoomBoxGroup.removeLayer(zoomBoxLayer);
      }
      zoomBoxLayer = null;
      zoomDragStartPoint = null;
      zoomDragStartLatLng = null;
    };

    const handleMouseDown = (e: L.LeafletMouseEvent) => {
      if (activeTool !== 'zoom-in' || e.originalEvent.button !== 0) return;
      zoomDragStartPoint = e.containerPoint;
      zoomDragStartLatLng = e.latlng;
    };

    const handleMouseMove = (e: L.LeafletMouseEvent) => {
      if (activeTool === 'zoom-in' && zoomDragStartPoint && zoomDragStartLatLng && zoomBoxGroup) {
        const dist = zoomDragStartPoint.distanceTo(e.containerPoint);
        if (dist > 8) {
          const bounds = L.latLngBounds(zoomDragStartLatLng, e.latlng);
          if (!zoomBoxLayer) {
            zoomBoxLayer = L.rectangle(bounds, {
              color: '#005048',
              weight: 1.5,
              dashArray: '4 4',
              fillColor: '#00E5FF',
              fillOpacity: 0.16,
              interactive: false,
            }).addTo(zoomBoxGroup);
          } else {
            zoomBoxLayer.setBounds(bounds);
          }
        }
        return;
      }

      if (
        (activeTool === 'distance' && activeMeasurePointsRef.current.length > 0) ||
        (activeTool === 'polygon' && activePolygonPointsRef.current.length > 0)
      ) {
        setHoverLatLng([e.latlng.lat, e.latlng.lng]);
      }
    };

    const handleMouseUp = (e: L.LeafletMouseEvent) => {
      if (activeTool !== 'zoom-in' || !zoomDragStartPoint || !zoomDragStartLatLng) return;
      const dist = zoomDragStartPoint.distanceTo(e.containerPoint);
      if (dist > 8) {
        const bounds = L.latLngBounds(zoomDragStartLatLng, e.latlng);
        clearZoomBox();
        suppressNextClick = true;
        map.fitBounds(bounds, { padding: [20, 20], maxZoom: map.getMaxZoom() });
      } else {
        clearZoomBox();
      }
    };

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }

      if (activeTool === 'select') {
        // Snap ke titik sampel terdekat dalam radius 18px bila klik sedikit meleset dari marker
        let bestMatch: { logfileId: string; sampleIndex: number; distPx: number } | null = null;
        for (const lf of visibleLogfilesRef.current) {
          for (const s of lf.samples) {
            if (!s.hasValidGps) continue;
            const pt = map.latLngToContainerPoint([s.lat, s.lon]);
            const d = pt.distanceTo(e.containerPoint);
            if (d <= 18 && (!bestMatch || d < bestMatch.distPx)) {
              bestMatch = { logfileId: lf.id, sampleIndex: s.index, distPx: d };
            }
          }
        }
        if (bestMatch) {
          onSelectSampleRef.current(bestMatch.logfileId, bestMatch.sampleIndex);
        }
        return;
      }

      if (activeTool === 'zoom-in') {
        map.setView(e.latlng, Math.min(map.getMaxZoom(), map.getZoom() + 1), { animate: true });
        return;
      }

      if (activeTool === 'zoom-out') {
        map.setView(e.latlng, Math.max(map.getMinZoom(), map.getZoom() - 1), { animate: true });
        return;
      }

      if (activeTool === 'center') {
        map.setView(e.latlng, map.getZoom(), { animate: true });
        return;
      }

      if (activeTool === 'distance') {
        const nextPt: LatLngTuple = [e.latlng.lat, e.latlng.lng];
        setActiveMeasurePoints((prev) => {
          if (prev.length > 0) {
            const lastPx = map.latLngToContainerPoint(prev[prev.length - 1]);
            if (lastPx.distanceTo(e.containerPoint) < 4) return prev;
          }
          return [...prev, nextPt];
        });
        return;
      }

      if (activeTool === 'polygon') {
        const current = activePolygonPointsRef.current;
        // Klik titik awal saat sudah >= 3 titik untuk menutup poligon otomatis
        if (current.length >= 3) {
          const firstPx = map.latLngToContainerPoint(current[0]);
          if (firstPx.distanceTo(e.containerPoint) <= 14) {
            const closed = [...current];
            setCompletedPolygons((list) => [...list, closed]);
            setActivePolygonPoints([]);
            setHoverLatLng(null);
            return;
          }
        }
        const nextPt: LatLngTuple = [e.latlng.lat, e.latlng.lng];
        setActivePolygonPoints((prev) => {
          if (prev.length > 0) {
            const lastPx = map.latLngToContainerPoint(prev[prev.length - 1]);
            if (lastPx.distanceTo(e.containerPoint) < 4) return prev;
          }
          return [...prev, nextPt];
        });
      }
    };

    const handleMapDblClick = (e: L.LeafletMouseEvent) => {
      if (activeTool === 'distance' || activeTool === 'polygon') {
        L.DomEvent.stop(e);
        finishActiveDraw();
      }
    };

    map.on('mousedown', handleMouseDown);
    map.on('mousemove', handleMouseMove);
    map.on('mouseup', handleMouseUp);
    map.on('click', handleMapClick);
    map.on('dblclick', handleMapDblClick);

    return () => {
      clearZoomBox();
      map.off('mousedown', handleMouseDown);
      map.off('mousemove', handleMouseMove);
      map.off('mouseup', handleMouseUp);
      map.off('click', handleMapClick);
      map.off('dblclick', handleMapDblClick);
    };
  }, [activeTool, finishActiveDraw]);

  // Shortcut keyboard (Enter = selesai, Backspace = undo titik, Esc = batal gambar)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        if (activeMeasurePointsRef.current.length > 0) {
          setActiveMeasurePoints([]);
          setHoverLatLng(null);
        } else if (activePolygonPointsRef.current.length > 0) {
          setActivePolygonPoints([]);
          setHoverLatLng(null);
        }
      } else if (e.key === 'Enter') {
        if (
          (activeToolRef.current === 'distance' && activeMeasurePointsRef.current.length >= 2) ||
          (activeToolRef.current === 'polygon' && activePolygonPointsRef.current.length >= 3)
        ) {
          finishActiveDraw();
        }
      } else if (e.key === 'Backspace') {
        if (
          (activeToolRef.current === 'distance' && activeMeasurePointsRef.current.length > 0) ||
          (activeToolRef.current === 'polygon' && activePolygonPointsRef.current.length > 0)
        ) {
          e.preventDefault();
          undoActiveDrawPoint();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [finishActiveDraw, undoActiveDrawPoint]);

  // 8. Render overlay pengukuran jarak & poligon (termasuk statistik RF sampel di dalam poligon)
  useEffect(() => {
    const toolsGroup = toolsGroupRef.current;
    if (!toolsGroup) return;
    toolsGroup.clearLayers();

    const makeBadgeIcon = (text: string, borderColor: string) =>
      L.divIcon({
        className: 'dt-tool-badge',
        html: `<div style="background:#0F172A;color:#FFFFFF;font-family:'Reddit Mono',monospace;font-size:11px;font-weight:600;padding:2px 6px;border-radius:3px;border:1px solid ${borderColor};white-space:nowrap;transform:translate(-50%,-50%);box-shadow:0 2px 6px rgba(0,0,0,0.28);pointer-events:none;">${text}</div>`,
        iconSize: [0, 0],
      });

    // Pengukuran jarak yang sudah selesai
    completedMeasures.forEach((pts) => {
      if (pts.length < 2) return;
      L.polyline(pts, {
        color: '#EA580C',
        weight: 2.5,
        dashArray: '6 4',
        interactive: false,
      }).addTo(toolsGroup);

      for (let i = 0; i < pts.length; i++) {
        L.circleMarker(pts[i], {
          radius: 4,
          color: '#FFFFFF',
          weight: 1.5,
          fillColor: '#EA580C',
          fillOpacity: 1,
          interactive: false,
        }).addTo(toolsGroup);

        if (i > 0) {
          const segDist = haversineDistanceMeters(pts[i - 1], pts[i]);
          const midLat = (pts[i - 1][0] + pts[i][0]) / 2;
          const midLng = (pts[i - 1][1] + pts[i][1]) / 2;
          L.marker([midLat, midLng], {
            interactive: false,
            icon: makeBadgeIcon(formatDistance(segDist), '#FB923C'),
          }).addTo(toolsGroup);
        }
      }

      if (pts.length > 2) {
        const total = computePolylineDistanceMeters(pts);
        const endPt = pts[pts.length - 1];
        L.marker([endPt[0], endPt[1]], {
          interactive: false,
          icon: makeBadgeIcon(`Total: ${formatDistance(total)}`, '#EA580C'),
        }).addTo(toolsGroup);
      }
    });

    // Pengukuran jarak aktif (termasuk garis pratinjau mengikuti kursor)
    if (activeMeasurePoints.length > 0) {
      const previewPts =
        activeTool === 'distance' && hoverLatLng
          ? [...activeMeasurePoints, hoverLatLng]
          : activeMeasurePoints;

      if (previewPts.length >= 2) {
        L.polyline(previewPts, {
          color: '#F97316',
          weight: 2.2,
          dashArray: '4 4',
          interactive: false,
        }).addTo(toolsGroup);
      }

      for (let i = 0; i < activeMeasurePoints.length; i++) {
        L.circleMarker(activeMeasurePoints[i], {
          radius: 4.5,
          color: '#FFFFFF',
          weight: 1.5,
          fillColor: '#F97316',
          fillOpacity: 1,
          interactive: false,
        }).addTo(toolsGroup);

        if (i > 0) {
          const segDist = haversineDistanceMeters(
            activeMeasurePoints[i - 1],
            activeMeasurePoints[i]
          );
          const midLat = (activeMeasurePoints[i - 1][0] + activeMeasurePoints[i][0]) / 2;
          const midLng = (activeMeasurePoints[i - 1][1] + activeMeasurePoints[i][1]) / 2;
          L.marker([midLat, midLng], {
            interactive: false,
            icon: makeBadgeIcon(formatDistance(segDist), '#F97316'),
          }).addTo(toolsGroup);
        }
      }

      if (activeTool === 'distance' && hoverLatLng) {
        const totalLive = computePolylineDistanceMeters(previewPts);
        L.marker([hoverLatLng[0], hoverLatLng[1]], {
          interactive: false,
          icon: makeBadgeIcon(formatDistance(totalLive), '#F97316'),
        }).addTo(toolsGroup);
      }
    }

    // Poligon selesai + statistik RF sampel di dalam poligon
    completedPolygons.forEach((pts, idx) => {
      if (pts.length < 3) return;
      const areaSqM = computePolygonAreaSqMeters(pts);
      const perimeterM = computePolygonPerimeterMeters(pts);
      const stats = computePolygonRfStats(pts, plottedValidSamples, activeParam);
      const centroid = computePolygonCentroid(pts);

      const poly = L.polygon(pts, {
        color: '#005048',
        weight: 2,
        fillColor: '#0D9488',
        fillOpacity: 0.22,
        interactive: activeTool === 'select' || activeTool === 'pan',
      });

      const activeParamLine =
        activeParamDef && stats.activeParamAvgLabel
          ? `<div>Avg ${activeParamDef.shortLabel}: <b>${stats.activeParamAvgLabel}</b></div>`
          : '';

      poly.bindTooltip(
        `<div style="font-family:'Reddit Mono',monospace;font-size:11px;line-height:1.45;">
          <div style="font-weight:700;color:#0F172A;">Poligon #${idx + 1}</div>
          <div>Luas: <b>${formatArea(areaSqM)}</b> · Keliling: ${formatDistance(perimeterM)}</div>
          <div>Sampel di dalam: <b>${stats.sampleCount.toLocaleString('id-ID')}</b></div>
          ${stats.avgRsrp !== null ? `<div>Avg RSRP: <b>${stats.avgRsrp.toFixed(1)} dBm</b></div>` : ''}
          ${stats.avgSinr !== null ? `<div>Avg SINR: <b>${stats.avgSinr.toFixed(1)} dB</b></div>` : ''}
          ${activeParamLine}
        </div>`,
        { sticky: true, direction: 'top' }
      );
      poly.addTo(toolsGroup);

      pts.forEach((pt) => {
        L.circleMarker(pt, {
          radius: 3.5,
          color: '#FFFFFF',
          weight: 1.2,
          fillColor: '#005048',
          fillOpacity: 1,
          interactive: false,
        }).addTo(toolsGroup);
      });

      const badgeText =
        stats.sampleCount > 0
          ? `${formatArea(areaSqM)} · n=${stats.sampleCount}`
          : formatArea(areaSqM);
      L.marker(centroid, {
        interactive: false,
        icon: makeBadgeIcon(badgeText, '#14B8A6'),
      }).addTo(toolsGroup);
    });

    // Poligon yang sedang digambar
    if (activePolygonPoints.length > 0) {
      const previewPts =
        activeTool === 'polygon' && hoverLatLng
          ? [...activePolygonPoints, hoverLatLng]
          : activePolygonPoints;

      if (previewPts.length >= 3) {
        L.polygon(previewPts, {
          color: '#0D9488',
          weight: 2,
          dashArray: '5 4',
          fillColor: '#14B8A6',
          fillOpacity: 0.16,
          interactive: false,
        }).addTo(toolsGroup);
      } else if (previewPts.length === 2) {
        L.polyline(previewPts, {
          color: '#0D9488',
          weight: 2,
          dashArray: '5 4',
          interactive: false,
        }).addTo(toolsGroup);
      }

      activePolygonPoints.forEach((pt, idx) => {
        L.circleMarker(pt, {
          radius: idx === 0 && activePolygonPoints.length >= 3 ? 6 : 4,
          color: '#FFFFFF',
          weight: 1.5,
          fillColor: idx === 0 && activePolygonPoints.length >= 3 ? '#16A34A' : '#0D9488',
          fillOpacity: 1,
          interactive: false,
        }).addTo(toolsGroup);
      });

      if (activeTool === 'polygon' && previewPts.length >= 3) {
        const liveArea = computePolygonAreaSqMeters(previewPts);
        L.marker(computePolygonCentroid(previewPts), {
          interactive: false,
          icon: makeBadgeIcon(formatArea(liveArea), '#14B8A6'),
        }).addTo(toolsGroup);
      }
    }
  }, [
    activeTool,
    activeMeasurePoints,
    completedMeasures,
    activePolygonPoints,
    completedPolygons,
    hoverLatLng,
    plottedValidSamples,
    activeParam,
    activeParamDef,
  ]);

  const activeToolStatusText = useMemo(() => {
    if (activeTool === 'distance' && activeMeasurePoints.length > 0) {
      const pts = hoverLatLng ? [...activeMeasurePoints, hoverLatLng] : activeMeasurePoints;
      const dist = computePolylineDistanceMeters(pts);
      return `Jarak aktif: ${formatDistance(dist)} (${activeMeasurePoints.length} titik)`;
    }
    if (activeTool === 'polygon' && activePolygonPoints.length > 0) {
      const pts = hoverLatLng ? [...activePolygonPoints, hoverLatLng] : activePolygonPoints;
      if (pts.length >= 3) {
        return `Poligon aktif: ${formatArea(computePolygonAreaSqMeters(pts))} (${activePolygonPoints.length} titik)`;
      }
      return `Poligon aktif: ${activePolygonPoints.length} titik (min. 3 titik)`;
    }
    return null;
  }, [activeTool, activeMeasurePoints, activePolygonPoints, hoverLatLng]);

  const hasDataOnMap = visibleLogfiles.length > 0 && activeParam !== null;

  const stopToolbarPropagation = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div className="relative w-full h-full min-h-[340px] bg-light-surface-container-lowest overflow-hidden">
      {/* Leaflet Canvas Mount */}
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Toolbar Peta Kiri Atas: Filter BTS/Legenda + Panel Tools (Arrow, Pan, Zoom In/Out, Center, Distances, Draw Polygon) */}
      <div className="absolute top-2.5 left-2.5 z-[400] flex flex-col items-start gap-1.5 pointer-events-none">
        <div
          onMouseDown={stopToolbarPropagation}
          onClick={stopToolbarPropagation}
          onDoubleClick={stopToolbarPropagation}
          className="pointer-events-auto flex flex-wrap items-center gap-1.5 bg-light-surface-container-lowest/95 backdrop-blur-xs border border-light-outline-variant rounded px-2 py-1.5 shadow-elev-2"
        >
        <label className="flex items-center gap-1.5 text-label-sm font-label text-light-on-surface-variant">
          <span className="whitespace-nowrap">BTS filter:</span>
          <select
            value={btsBandFilter}
            onChange={(e) => setBtsBandFilter(e.target.value)}
            aria-label="Filter band BTS di peta"
            className="px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
          >
            <option value="ALL">All cells ({btsCells.length})</option>
            {availableBtsBands.map((band) => (
              <option key={band} value={band}>
                {band}
              </option>
            ))}
            <option value="HIDE">Sembunyikan BTS</option>
          </select>
        </label>

        <span className="w-px h-4 bg-light-outline-variant" aria-hidden="true" />

        <button
          type="button"
          onClick={fitRouteBounds}
          title="Pusatkan peta ke rute drive test"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:bg-light-surface-container text-label-sm font-label text-light-on-surface whitespace-nowrap transition-colors"
        >
          <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
            my_location
          </span>
          <span>Fit Rute</span>
        </button>

        <button
          type="button"
          onClick={() => setShowNeighborLines((p) => !p)}
          title="Tampilkan atau sembunyikan garis ke neighbor BTS"
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-label-sm font-label whitespace-nowrap transition-colors ${
            showNeighborLines
              ? 'bg-light-surface-variant text-light-primary'
              : 'text-light-on-surface-variant hover:bg-light-surface-container'
          }`}
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            hub
          </span>
          <span>Neighbor</span>
        </button>

        <button
          type="button"
          onClick={() => setShowLegend((p) => !p)}
          title="Tampilkan atau sembunyikan legenda"
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-label-sm font-label whitespace-nowrap transition-colors ${
            showLegend
              ? 'bg-light-surface-variant text-light-primary'
              : 'text-light-on-surface-variant hover:bg-light-surface-container'
          }`}
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            legend_toggle
          </span>
          <span>Legenda</span>
        </button>
        </div>

        {/* Panel Tools Peta: Arrow, Pan, Zoom in, Zoom out, Center, Distances, Draw Polygon */}
        <div className="pointer-events-auto">
          <MapToolsPanel
            activeTool={activeTool}
            onSelectTool={handleSelectTool}
            hasActiveDrawPoints={
              (activeTool === 'distance' && activeMeasurePoints.length > 0) ||
              (activeTool === 'polygon' && activePolygonPoints.length > 0)
            }
            measureCount={completedMeasures.length}
            polygonCount={completedPolygons.length}
            activeStatusText={activeToolStatusText}
            onFinishDraw={finishActiveDraw}
            onUndoDrawPoint={undoActiveDrawPoint}
            onClearMeasurements={() => {
              setCompletedMeasures([]);
              setActiveMeasurePoints([]);
              setHoverLatLng(null);
            }}
            onClearPolygons={() => {
              setCompletedPolygons([]);
              setActivePolygonPoints([]);
              setHoverLatLng(null);
            }}
            onCenterOnSelectedSample={handleCenterOnSelectedSample}
            onFitRoute={fitRouteBounds}
            hasSelectedSample={Boolean(selectedSample && selectedSample.hasValidGps)}
          />
        </div>
      </div>

      {/* Legenda Band BTS Kiri Bawah (di atas skala Leaflet) */}
      {btsCells.length > 0 && btsBandFilter !== 'HIDE' && (
        <div className="absolute bottom-11 left-2.5 z-[400] bg-light-surface-container-lowest/95 border border-light-outline-variant rounded px-2 py-1.5 shadow-elev-2">
          <div className="font-label text-label-sm text-light-on-surface-variant mb-1">Band BTS</div>
          <div className="flex flex-col gap-0.5">
            {(['L900', 'L1800', 'L2100', 'L2300'] as const).map((band) => (
              <div key={band} className="flex items-center gap-1.5 text-mono-sm font-mono text-light-on-surface">
                <span
                  className="w-3 h-2.5 rounded-[2px] border border-slate-700/40 shrink-0"
                  style={{ backgroundColor: BAND_COLOR_MAP[band] }}
                />
                <span>{band}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Legenda Parameter Kanan Atas (Rentang, Jumlah Sampel, Persentase — seperti gambar referensi 2) */}
      {showLegend && activeParam && activeParamDef && visibleLogfiles.length > 0 && (
        <div className="absolute top-2.5 right-2.5 z-[400] w-60 max-h-[70%] overflow-y-auto bg-light-surface-container-lowest/95 backdrop-blur-xs border border-light-outline-variant rounded shadow-elev-2 p-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-light-outline-variant pb-1.5 mb-1.5">
            <span className="font-label text-label-md font-semibold text-light-on-surface truncate">
              {colorSets[activeParam].title}
            </span>
            <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums shrink-0">
              n={plottedValidSamples.length}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            {legendBuckets.map((b) => (
              <div
                key={b.id}
                className="grid grid-cols-[14px_1fr_auto_auto] items-center gap-1.5 text-mono-sm font-mono tabular-nums"
              >
                <span
                  className="w-3.5 h-3 rounded-[2px] border border-black/15 shrink-0"
                  style={{ backgroundColor: b.color }}
                />
                <span className="text-light-on-surface truncate text-[11px]">{b.label}</span>
                <span className="text-light-on-surface-variant text-right text-[11px]">
                  {b.count}
                </span>
                <span className="text-light-on-surface text-right font-medium text-[11px] w-12">
                  {b.percentage.toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty State saat pertama dibuka atau belum memilih parameter */}
      {!hasDataOnMap && !isRestoringSession && (
        <div className="absolute inset-0 z-[390] pointer-events-none flex items-center justify-center p-6">
          <div className="pointer-events-auto max-w-md w-full bg-light-surface-container-lowest/96 backdrop-blur-xs border border-light-outline-variant rounded-md p-5 shadow-elev-2 text-center">
            <div className="w-10 h-10 rounded bg-light-surface-variant text-light-primary inline-flex items-center justify-center mb-3">
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                {visibleLogfiles.length === 0 ? 'upload_file' : 'tune'}
              </span>
            </div>
            {visibleLogfiles.length === 0 ? (
              <>
                <h2 className="font-headline text-title-md text-light-on-surface mb-1">
                  Belum Ada Logfile Drive Test
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant mb-4">
                  Seret dan jatuhkan file Nemo <span className="font-mono">.nmf</span> ke sidebar kiri, klik tombol tambah, atau muat data uji coba untuk melihat plotting RF di peta.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenUploadNmf}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md transition-colors whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      add
                    </span>
                    <span>Tambah Logfile .nmf</span>
                  </button>
                  <button
                    type="button"
                    onClick={onLoadDemoDataset}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-surface-container-low text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container font-label text-label-md transition-colors whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
                      science
                    </span>
                    <span>Muat Data Uji (.nmf + BTS)</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 className="font-headline text-title-md text-light-on-surface mb-1">
                  Pilih Parameter di Panel Param
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Logfile sudah siap. Klik salah satu parameter (misalnya <span className="font-mono">RSRP</span>, <span className="font-mono">SINR</span>, atau <span className="font-mono">Throughput DL</span>) di pohon Param sidebar kiri untuk menampilkan plotting peta.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
