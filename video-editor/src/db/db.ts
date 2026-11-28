import Dexie, { type Table } from 'dexie';
import type { Asset, Project } from '../types';

export interface BlobRow { path: string; blob: Blob }
export interface PackRow { id: string; name: string; importedAt: number; count: number }

class SeaCutDB extends Dexie {
  assets!: Table<Asset, string>;
  projects!: Table<Project, string>;
  /** Nur genutzt, wenn OPFS nicht verfügbar ist (z. B. privater Modus) */
  blobs!: Table<BlobRow, string>;
  packs!: Table<PackRow, string>;
  constructor() {
    super('seacut');
    this.version(1).stores({
      assets: 'id, category, [category+sub], favorite, pack, createdAt',
      projects: 'id, updatedAt',
      blobs: 'path',
      packs: 'id',
    });
  }
}

export const db = new SeaCutDB();
