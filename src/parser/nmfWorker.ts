/// <reference lib="webworker" />

import type { ParsedNmfResult } from '../model/types';
import { DEFAULT_NMF_FIELD_MAP, type NmfFieldMap } from './fieldMap';
import { NmfStreamParser } from './nmfParser';

export interface NmfWorkerRequest {
  requestId: string;
  logfileId: string;
  file?: File;
  rawText?: string;
  fileName: string;
  fieldMap?: NmfFieldMap;
}

export type NmfWorkerResponse =
  | {
      type: 'progress';
      requestId: string;
      percent: number;
      bytesRead: number;
      totalBytes: number;
    }
  | {
      type: 'complete';
      requestId: string;
      result: ParsedNmfResult;
    }
  | {
      type: 'error';
      requestId: string;
      message: string;
    };

const CHUNK_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB per chunk untuk file 100+ MB

self.onmessage = async (event: MessageEvent<NmfWorkerRequest>) => {
  const { requestId, logfileId, file, rawText, fileName, fieldMap } = event.data;
  const effectiveMap = fieldMap ?? DEFAULT_NMF_FIELD_MAP;

  try {
    if (rawText !== undefined) {
      const parser = new NmfStreamParser(fileName, rawText.length, effectiveMap);
      const lines = rawText.split(/\r?\n/);
      const total = Math.max(1, lines.length);
      for (let i = 0; i < lines.length; i++) {
        parser.processLine(lines[i]);
        if (i % 4000 === 0) {
          self.postMessage({
            type: 'progress',
            requestId,
            percent: Math.min(95, Math.round((i / total) * 95)),
            bytesRead: i,
            totalBytes: total,
          } satisfies NmfWorkerResponse);
        }
      }
      const result = parser.finalize(logfileId);
      self.postMessage({
        type: 'complete',
        requestId,
        result,
      } satisfies NmfWorkerResponse);
      return;
    }

    if (!file) {
      throw new Error('File .nmf tidak tersedia untuk diproses.');
    }

    const totalBytes = Math.max(1, file.size);
    const parser = new NmfStreamParser(fileName, file.size, effectiveMap);
    const decoder = new TextDecoder('utf-8');

    let offset = 0;
    let leftover = '';

    while (offset < file.size) {
      const end = Math.min(offset + CHUNK_SIZE_BYTES, file.size);
      const buffer = await file.slice(offset, end).arrayBuffer();
      const isLast = end >= file.size;
      const chunkText = decoder.decode(buffer, { stream: !isLast });

      const combined = leftover + chunkText;
      const lines = combined.split(/\r?\n/);
      leftover = isLast ? '' : (lines.pop() ?? '');

      for (let i = 0; i < lines.length; i++) {
        parser.processLine(lines[i]);
      }

      offset = end;
      self.postMessage({
        type: 'progress',
        requestId,
        percent: Math.min(96, Math.round((offset / totalBytes) * 96)),
        bytesRead: offset,
        totalBytes,
      } satisfies NmfWorkerResponse);
    }

    if (leftover.trim().length > 0) {
      parser.processLine(leftover);
    }

    const result = parser.finalize(logfileId);
    self.postMessage({
      type: 'progress',
      requestId,
      percent: 100,
      bytesRead: totalBytes,
      totalBytes,
    } satisfies NmfWorkerResponse);

    self.postMessage({
      type: 'complete',
      requestId,
      result,
    } satisfies NmfWorkerResponse);
  } catch (err) {
    self.postMessage({
      type: 'error',
      requestId,
      message: err instanceof Error ? err.message : 'Gagal mem-parse file .nmf',
    } satisfies NmfWorkerResponse);
  }
};
