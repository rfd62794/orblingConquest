
// src/services/ExplorationTrackingService.ts

let currentAreaWinsStore: number = 0;

export const ExplorationTrackingService = {
  loadAreaWins(wins?: number): void {
    currentAreaWinsStore = wins !== undefined ? wins : 0;
  },

  getCurrentAreaWins(): number {
    return currentAreaWinsStore;
  },

  incrementAreaWins(): number {
    currentAreaWinsStore++;
    return currentAreaWinsStore;
  },

  resetAreaWins(): void {
    currentAreaWinsStore = 0;
  }
};

// Initialize with default data
ExplorationTrackingService.loadAreaWins();
