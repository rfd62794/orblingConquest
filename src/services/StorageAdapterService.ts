// src/services/StorageAdapterService.ts

/**
 * Service for interacting with storage backends.
 * Initially uses LocalStorage.
 */
export const StorageAdapterService = {
  /**
   * Saves data to storage.
   * @param key The key to store the data under.
   * @param data The data string to save.
   */
  save: (key: string, data: string): void => {
    try {
      localStorage.setItem(key, data);
      // console.log(`Data saved for key: ${key}`); // Optional logging
    } catch (error) {
      console.error(`Error saving data for key "${key}":`, error);
      // TODO: Implement more robust error handling (e.g., notify user)
    }
  },

  /**
   * Loads data from storage.
   * @param key The key to load the data from.
   * @returns The data string if found, otherwise null.
   */
  load: (key: string): string | null => {
    try {
      const data = localStorage.getItem(key);
      // if (data !== null) console.log(`Data loaded for key: ${key}`); // Optional logging
      return data;
    } catch (error) {
      console.error(`Error loading data for key "${key}":`, error);
      // TODO: Implement more robust error handling
      return null;
    }
  },

  /**
   * Removes data from storage.
   * @param key The key to remove.
   */
  remove: (key: string): void => {
    try {
      localStorage.removeItem(key);
      // console.log(`Data removed for key: ${key}`); // Optional logging
    } catch (error) {
      console.error(`Error removing data for key "${key}":`, error);
      // TODO: Implement more robust error handling
    }
  }

  // TODO: Add other storage operations like clear, getAllKeys, etc. if needed
};