import React, { useState } from 'react';
import {
  BTS_FIELD_SPECS,
  type BtsColumnMapping,
  type BtsFieldKey,
  type RawBtsTable,
} from '../bts/btsParser';

interface BtsMappingDialogProps {
  rawTable: RawBtsTable | null;
  onConfirm: (mapping: BtsColumnMapping) => void;
  onCancel: () => void;
}

export const BtsMappingDialog: React.FC<BtsMappingDialogProps> = ({
  rawTable,
  onConfirm,
  onCancel,
}) => {
  const [mapping, setMapping] = useState<BtsColumnMapping>(
    () => rawTable?.detectedMapping ?? {}
  );

  if (!rawTable) return null;

  const missingRequired = BTS_FIELD_SPECS.filter(
    (s) => s.required && !mapping[s.key]
  );

  const previewRows = rawTable.rows.slice(0, 3);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pemetaan Kolom File BTS"
      className="fixed inset-0 z-[1000] bg-slate-900/45 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-3xl bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-elev-2 flex flex-col max-h-[90vh] overflow-hidden">
        <div className="px-4 py-3 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-title-md text-light-on-surface">
              Pemetaan Kolom Database BTS
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              File <span className="font-mono text-light-on-surface">{rawTable.fileName}</span> ({rawTable.rows.length} baris). Cocokkan kolom wajib (*): Site ID, Latitude, Longitude, dan PCI.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup dialog"
            className="w-8 h-8 rounded inline-flex items-center justify-center hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md">close</span>
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BTS_FIELD_SPECS.map((spec) => (
              <label key={spec.key} className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  {spec.label}{' '}
                  {spec.required && <span className="text-light-error">*</span>}
                </span>
                <select
                  value={mapping[spec.key] ?? ''}
                  onChange={(e) =>
                    setMapping((prev) => ({
                      ...prev,
                      [spec.key as BtsFieldKey]: e.target.value || undefined,
                    }))
                  }
                  className="px-2.5 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                >
                  <option value="">— Tidak dipetakan —</option>
                  {rawTable.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          {previewRows.length > 0 && (
            <div>
              <div className="font-label text-label-sm text-light-on-surface-variant mb-1">
                Pratinjau 3 Baris Pertama
              </div>
              <div className="overflow-x-auto border border-light-outline-variant rounded">
                <table className="w-full border-collapse font-mono text-[11px]">
                  <thead className="bg-light-surface-container border-b border-light-outline-variant">
                    <tr>
                      {rawTable.headers.slice(0, 10).map((h) => (
                        <th key={h} className="px-2 py-1 text-left whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant/60">
                    {previewRows.map((row, i) => (
                      <tr key={i}>
                        {rawTable.headers.slice(0, 10).map((h) => (
                          <td key={h} className="px-2 py-1 whitespace-nowrap text-light-on-surface-variant">
                            {row[h]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-2">
          <div className="font-body text-body-sm text-light-error">
            {missingRequired.length > 0
              ? `Kolom wajib belum dipilih: ${missingRequired.map((m) => m.label).join(', ')}`
              : ''}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-label text-label-md"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={missingRequired.length > 0}
              onClick={() => onConfirm(mapping)}
              className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-45 font-label text-label-md"
            >
              Impor BTS
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
