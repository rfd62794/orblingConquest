import { Orbling } from '../types/Orbling'; // Assuming Orbling type is defined here
import { RoleCore } from '../types/RoleCore'; // Assuming RoleCore type is defined here

export interface CalculatedStats {
  maxHp: number;
  currentHp: number;
  attack: number;
  defense: number;
  speed: number;
  // Add other relevant stats
}

export class OrblingStatEngine {
  /**
   * Calculates an Orbling's effective stats based on its base stats, level, and equipped Role Core.
   * @param orbling The Orbling object.
   * @param roleCore The equipped Role Core object.
   * @returns An object containing the calculated stats.
   */
  public calculateOrblingStats(orbling: Orbling, roleCore: RoleCore): CalculatedStats {
    // Base stats from the Orbling
    const baseHp = orbling.baseStats.hp;
    const baseAttack = orbling.baseStats.attack;
    const baseDefense = orbling.baseStats.defense;
    const baseSpeed = orbling.baseStats.speed;

    // Level-based scaling (example logic - adjust based on your game's rules)
    // Let's assume a simple linear scaling for now
    const levelFactor = 1 + (orbling.level - 1) * 0.1; // 10% increase per level

    const leveledHp = baseHp * levelFactor;
    const leveledAttack = baseAttack * levelFactor;
    const leveledDefense = baseDefense * levelFactor;
    const leveledSpeed = baseSpeed * levelFactor;

    // Role Core modifiers (example logic - adjust based on your game's rules)
    // Let's assume RoleCore has statModifier properties like { hp: 10, attack: 5, defense: 0, speed: -2 }
    const finalHp = leveledHp + (roleCore.statModifiers.hp || 0);
    const finalAttack = leveledAttack + (roleCore.statModifiers.attack || 0);
    const finalDefense = leveledDefense + (roleCore.statModifiers.defense || 0);
    const finalSpeed = leveledSpeed + (roleCore.statModifiers.speed || 0);

    // Ensure HP doesn't go below 0 (though maxHp won't) and currentHp is within bounds
    const maxHp = Math.max(1, Math.round(finalHp));
    const currentHp = Math.min(maxHp, Math.max(0, orbling.currentHp)); // Keep current HP relative

    return {
      maxHp: maxHp,
      currentHp: currentHp, // This might need adjustment if calculating initial battle stats
      attack: Math.max(0, Math.round(finalAttack)),
      defense: Math.max(0, Math.round(finalDefense)),
      speed: Math.max(1, Math.round(finalSpeed)), // Speed usually needs to be at least 1
      // Add other calculated stats
    };
  }

  // Potentially add more methods here for applying temporary buffs/debuffs, etc.
}

// You might export an instance for easier use
export const orblingStatEngine = new OrblingStatEngine();