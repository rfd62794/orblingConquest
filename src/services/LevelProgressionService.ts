
import { Orbling } from '../types/Orbling'; // Assuming Orbling type is here
import { OrblingDataRepository } from './OrblingDataRepository'; // Assuming the repository is here
import { OrblingStatEngine } from './OrblingStatEngine'; // Assuming the stat engine is here

export class LevelProgressionService {
  private orblingRepo: OrblingDataRepository;
  private statEngine: OrblingStatEngine;

  constructor(orblingRepo: OrblingDataRepository, statEngine: OrblingStatEngine) {
    this.orblingRepo = orblingRepo;
    this.statEngine = statEngine;
  }

  addExperience(orblingId: string, experience: number): Orbling | null {
    const orbling = this.orblingRepo.getOrbling(orblingId);
    if (!orbling) {
      console.warn(`Orbling with ID ${orblingId} not found.`);
      return null;
    }

    orbling.currentExp += experience;
    let leveledUp = false;

    // Basic level up logic (replace with your game's actual level-up curve)
    while (orbling.currentExp >= this.getExpToNextLevel(orbling.level) && orbling.level < 100) { // Assume max level 100
      orbling.currentExp -= this.getExpToNextLevel(orbling.level);
      orbling.level++;
      leveledUp = true;
      console.log(`${orbling.name} leveled up to ${orbling.level}!`);
      // Trigger stat calculation and application on level up
      this.applyLevelUpStats(orbling);
    }

    this.orblingRepo.updateOrbling(orbling);
    return orbling;
  }

  // Placeholder for actual EXP curve calculation
  private getExpToNextLevel(currentLevel: number): number {
    // Implement your game's EXP progression formula here
    return currentLevel * 100 + 500; // Example: Simple linear progression
  }

  private applyLevelUpStats(orbling: Orbling): void {
    // Calculate new stats based on level, role, potential, etc.
    // This part heavily depends on your game's stat system
    // For now, we'll just recalculate based on the new level
    const updatedStats = this.statEngine.calculateOrblingStats(orbling, orbling.equippedRoleCore); // Assuming RoleCore is on Orbling type

    // Apply the updated stats to the orbling object
    orbling.currentHp = updatedStats.maxHp; // Restore HP on level up (common practice)
    orbling.maxHp = updatedStats.maxHp;
    orbling.attack = updatedStats.attack;
    orbling.defense = updatedStats.defense;
    orbling.speed = updatedStats.speed;
    // ... apply other relevant stats
  }

  // You might add other methods like handling skill point allocation on level up, etc.
}
