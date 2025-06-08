
// src/services/LevelProgressionService.ts
import { OrblingDataService } from './OrblingDataService';
import type { PlayerOrbling, PlayerOrblingStats, LevelUpResult } from '@/contexts/GameDataContext'; // Using types from context for consistency

const XP_TO_LEVEL_UP = 100; // Centralize this constant

export const LevelProgressionService = {
  addXPAndRP(orblingId: number, xpGained: number, rpGained: number): LevelUpResult | null {
    const orbling = OrblingDataService.getOrbling(orblingId);
    if (!orbling) {
      console.warn(`Orbling with ID ${orblingId} not found for XP/RP gain.`);
      return null;
    }

    const oldLevel = orbling.level;
    orbling.xp += xpGained;
    orbling.rp += rpGained;

    let didLevelUp = false;
    let levelsGained = 0;

    while (orbling.xp >= XP_TO_LEVEL_UP && orbling.level < 100) { // Max level 100
      orbling.xp -= XP_TO_LEVEL_UP;
      levelsGained++;
      didLevelUp = true;
    }
    
    let finalStats = orbling.stats; // Default to current stats

    if (didLevelUp) {
      const updatedOrblingAfterLevelUp = OrblingDataService.applyLevelUp(orbling.id, levelsGained);
      if (updatedOrblingAfterLevelUp) {
        finalStats = updatedOrblingAfterLevelUp.stats;
        // OrblingDataService.applyLevelUp already updates the store and handles stat recalculation
      } else {
        // Should not happen if orbling was found initially
        console.error(`Error applying level up for orbling ID: ${orblingId}`);
        OrblingDataService.updateOrbling(orbling); // Save XP/RP gains even if level up application failed
      }
    } else {
      OrblingDataService.updateOrbling(orbling); // Save XP/RP gains if no level up
    }
    
    return {
      id: orbling.id,
      name: orbling.name,
      oldLevel,
      newLevel: orbling.level,
      didLevelUp,
      newStats: finalStats, // This should be the stats AFTER level up and Role Core mods
      xpGained,
      rpGained,
    };
  },
};
