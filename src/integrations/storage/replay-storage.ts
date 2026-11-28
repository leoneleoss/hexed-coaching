import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

/** Almacenamiento de archivos de replay para revisión de VOD (HC-SRS-AG-05). */
export interface ReplayStorage {
  readonly strName: string;
  save(strOriginalName: string, bufContent: Uint8Array, strContentType: string): Promise<{ strKey: string; strUrl: string }>;
}

export const ALLOWED_REPLAY_EXTENSIONS = ['.rofl', '.mp4', '.webm', '.mov', '.mkv'] as const;

export function sanitizeFileName(strName: string): string {
  const strBase = path.basename(strName).normalize('NFKD').replace(/[^\w.-]+/g, '_');
  return strBase.slice(-80) || 'replay';
}

export function isAllowedReplayFile(strName: string): boolean {
  return (ALLOWED_REPLAY_EXTENSIONS as readonly string[]).includes(path.extname(strName).toLowerCase());
}

export class VercelBlobReplayStorage implements ReplayStorage {
  readonly strName = 'vercel-blob';
  constructor(private readonly strToken: string) {}

  async save(strOriginalName: string, bufContent: Uint8Array, strContentType: string) {
    const { put } = await import('@vercel/blob');
    const strKey = `replays/${randomUUID()}-${sanitizeFileName(strOriginalName)}`;
    const objBlob = await put(strKey, Buffer.from(bufContent), {
      access: 'public',
      contentType: strContentType,
      token: this.strToken,
      addRandomSuffix: false,
    });
    return { strKey, strUrl: objBlob.url };
  }
}

/** Solo desarrollo: guarda en ./.uploads (excluido de git). */
export class LocalDiskReplayStorage implements ReplayStorage {
  readonly strName = 'local-disk';
  constructor(private readonly strDir: string = path.join(process.cwd(), '.uploads')) {}

  async save(strOriginalName: string, bufContent: Uint8Array) {
    await mkdir(this.strDir, { recursive: true });
    const strKey = `${randomUUID()}-${sanitizeFileName(strOriginalName)}`;
    await writeFile(path.join(this.strDir, strKey), bufContent);
    return { strKey, strUrl: `local://${strKey}` };
  }
}
