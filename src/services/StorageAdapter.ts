// src/services/StorageAdapter.ts

export interface StorageAdapter {
  load(key: string): string | null;
  save(key: string, data: string): void;
  clear(key: string): void;
}

export class LocalStorageAdapter implements StorageAdapter {
  load(key: string): string | null {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
    return null; // Return null if localStorage is not available (e.g., server-side)
  }

  save(key: string, data: string): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, data);
    }
  }

  clear(key: string): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  }
}