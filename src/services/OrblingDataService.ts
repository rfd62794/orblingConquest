
// src/services/OrblingDataService.ts

import type { PlayerOrbling, PlayerOrblingStats } from "@/contexts/GameDataContext"; // Using type from context for now
import { OrblingStatEngineService } from "./OrblingStatEngineService"; // Assuming this exists for stat calcs
import { ROLE_CORE_DATA } from "@/data/roleCoreData"; // For applying role core stat mods

// In-memory storage for placeholder
let playerOrblingsStore: PlayerOrbling[] = [];
let nextOrblingId = 7; // Assuming initial IDs up to 6

const DEFAULT_L1_BASE_STATS_FOR_SERVICE = {
  hp: 20, mp: 10, atk: 5, def: 5, matk: 5, mdef: 5, spd: 5,
};

const STAT_GAINS_PER_LEVEL_BY_ROLE_FOR_SERVICE: Record<string, Partial<PlayerOrblingStats>> = {
  "Knight":        { hp: 8, mp: 1, atk: 2, def: 4, matk: 0, mdef: 2, spd: 0 },
  "Warrior":       { hp: 6, mp: 0, atk: 4, def: 2, matk: 0, mdef: 1, spd: 1 },
  "Archer":        { hp: 5, mp: 2, atk: 3, def: 1, matk: 1, mdef: 1, spd: 3 },
  "Mage":          { hp: 4, mp: 5, atk: 0, def: 1, matk: 4, mdef: 2, spd: 1 },
  "Cleric":        { hp: 5, mp: 4, atk: 1, def: 1, matk: 2, mdef: 3, spd: 1 },
  "Basic Orbling": { hp: 5, mp: 2, atk: 2, def: 2, matk: 2, mdef: 2, spd: 2 },
};

const initialPlayerOrblingsData: PlayerOrbling[] = [
  {
    id: 1, name: "Valiant", role: "Knight", level: 5, xp: 0, rp: 10,
    stats: { hp: 120, mp: 30, atk: 25, def: 45, matk: 10, mdef: 25, spd: 15 },
    currentHp: 120, currentMp: 30,
    roleCore: "Knight Core", growthPotentials: { hp: "High", def: "High", atk: "Average"},
    isActivePartyMember: true,
  },
  {
    id: 2, name: "Fury", role: "Warrior", level: 5, xp: 0, rp: 7,
    stats: { hp: 100, mp: 20, atk: 50, def: 30, matk: 5, mdef: 15, spd: 25 },
    currentHp: 100, currentMp: 20,
    roleCore: "Warrior Core", growthPotentials: { atk: "High", hp: "Average", spd: "Average"},
    isActivePartyMember: true,
  },
  {
    id: 3, name: "Hawkeye", role: "Archer", level: 5, xp: 0, rp: 3,
    stats: { hp: 80, mp: 40, atk: 35, def: 20, matk: 20, mdef: 20, spd: 40 },
    currentHp: 80, currentMp: 40,
    roleCore: "Archer Core", growthPotentials: { spd: "High", atk: "Average", mp: "Average"},
    isActivePartyMember: true,
  },
  {
    id: 4, name: "Mystico", role: "Mage", level: 5, xp: 0, rp: 12,
    stats: { hp: 70, mp: 80, atk: 10, def: 15, matk: 45, mdef: 35, spd: 20 },
    currentHp: 70, currentMp: 80,
    roleCore: "Mage Core", growthPotentials: { matk: "High", mp: "High", mdef: "Average"},
    isActivePartyMember: false,
  },
  {
    id: 5, name: "Serene", role: "Cleric", level: 5, xp: 0, rp: 0,
    stats: { hp: 90, mp: 70, atk: 15, def: 25, matk: 25, mdef: 40, spd: 18 },
    currentHp: 90, currentMp: 70,
    roleCore: "Cleric Core", growthPotentials: { mdef: "High", mp: "Average", hp: "Average"},
    isActivePartyMember: false,
  },
  {
    id: 6, name: "Sparky", role: "Basic Orbling", level: 3, xp: 0, rp: 1,
    stats: { hp: 70, mp: 30, atk: 20, def: 20, matk: 20, mdef: 20, spd: 20 },
    currentHp: 70, currentMp: 30,
    roleCore: "Basic Core", growthPotentials: { hp: "Average", mp: "Average", atk: "Average", def: "Average", matk: "Average", mdef: "Average", spd: "Average"},
    isActivePartyMember: false,
  },
];


/**
 * Service responsible for managing persistent player-owned Orbling instances.
 */
export const OrblingDataService = {
  loadOrblings(orblings?: PlayerOrbling[]): void {
    playerOrblingsStore = orblings ? [...orblings] : [...initialPlayerOrblingsData.map(o => ({...o}))]; // Deep copy initial data
    // Determine the next ID based on loaded orblings
    if (playerOrblingsStore.length > 0) {
      nextOrblingId = Math.max(...playerOrblingsStore.map(o => o.id)) + 1;
    } else {
      nextOrblingId = 1;
    }
  },

  getOrbling(id: number): PlayerOrbling | undefined {
    return playerOrblingsStore.find(orbling => orbling.id === id);
  },

  getAllOrblings(): PlayerOrbling[] {
    return [...playerOrblingsStore];
  },

  addOrbling(orblingData: Omit<PlayerOrbling, 'id'>): PlayerOrbling {
    const newOrbling: PlayerOrbling = { ...orblingData, id: nextOrblingId++ };
    playerOrblingsStore.push(newOrbling);
    return newOrbling;
    // TODO: Implement actual persistent storage (e.g., LocalStorage, backend API)
  },

  updateOrbling(updatedOrbling: PlayerOrbling): boolean {
    const index = playerOrblingsStore.findIndex(orbling => orbling.id === updatedOrbling.id);
    if (index !== -1) {
      playerOrblingsStore[index] = { ...updatedOrbling };
      return true;
    }
    return false;
  },

  updateOrblingName(orblingId: number, newName: string): boolean {
    const orbling = this.getOrbling(orblingId);
    if (orbling) {
      orbling.name = newName.trim() || orbling.name;
      return this.updateOrbling(orbling);
    }
    return false;
  },

  updateOrblingBattleStats(orblingId: number, finalHp: number, finalMp: number): boolean {
    const orbling = this.getOrbling(orblingId);
    if (orbling) {
      orbling.currentHp = Math.max(0, finalHp); // Ensure HP isn't negative
      orbling.currentMp = Math.max(0, finalMp); // Ensure MP isn't negative
      return this.updateOrbling(orbling);
    }
    return false;
  },

  restAllOrblings(): PlayerOrbling[] {
    playerOrblingsStore.forEach(orbling => {
      orbling.currentHp = orbling.stats.hp;
      orbling.currentMp = orbling.stats.mp;
    });
    return [...playerOrblingsStore];
  },

  toggleActivePartyMember(orblingId: number): { success: boolean, orblings?: PlayerOrbling[] } {
    const orbling = this.getOrbling(orblingId);
    if (!orbling) {
      return { success: false };
    }

    const currentActiveParty = playerOrblingsStore.filter(o => o.isActivePartyMember);
    const isCurrentlyActive = currentActiveParty.some(o => o.id === orblingId);

    if (isCurrentlyActive) {
      orbling.isActivePartyMember = false;
    } else {
      if (currentActiveParty.length >= 3) {
        return { success: false }; // Party full
      }
      orbling.isActivePartyMember = true;
    }
    this.updateOrbling(orbling);
    return { success: true, orblings: [...playerOrblingsStore] };
  },

  applyLevelUp(orblingId: number, levelsGained: number): PlayerOrbling | undefined {
    const orbling = this.getOrbling(orblingId);
    if (!orbling) return undefined;

    const oldLevel = orbling.level;
    orbling.level += levelsGained;

    // Apply base stat gains from leveling
    const statGains = STAT_GAINS_PER_LEVEL_BY_ROLE_FOR_SERVICE[orbling.role] || STAT_GAINS_PER_LEVEL_BY_ROLE_FOR_SERVICE["Basic Orbling"];
    for (let i = 0; i < levelsGained; i++) {
        orbling.stats.hp += statGains.hp || 0;
        orbling.stats.mp += statGains.mp || 0;
        orbling.stats.atk += statGains.atk || 0;
        orbling.stats.def += statGains.def || 0;
        orbling.stats.matk += statGains.matk || 0;
        orbling.stats.mdef += statGains.mdef || 0;
        orbling.stats.spd += statGains.spd || 0;
    }

    // Re-apply Role Core modifications to the new base stats
    // This is a simplified approach. A more robust OrblingStatEngineService would be better.
    const roleCoreDefinition = ROLE_CORE_DATA.find(rc => rc.name === orbling.roleCore || rc.id === orbling.roleCore.toLowerCase().replace(/\s+/g, '_'));

    // Reset to base stats before applying core, to avoid double-applying percentage mods if core changes
    // This part needs a proper stat engine to do correctly.
    // For now, we assume role cores provide flat bonuses or the STAT_GAINS_PER_LEVEL_BY_ROLE_FOR_SERVICE already considers role.
    // A true stat engine would:
    // 1. Calculate L1 base stats.
    // 2. Add level-up gains (purely from level).
    // 3. Then apply role core percentage modifiers.

    // Simplified: Assume orbling.stats are the true base stats for the current level and role
    // and Role Cores provide flat modifiers on top, or are already factored in by STAT_GAINS_PER_LEVEL_BY_ROLE_FOR_SERVICE.
    // The GDD's stat modifier table for Role Cores suggests percentage-based modifications.
    // This indicates a need for a more sophisticated stat calculation if Role Cores can change.
    // For now, the current structure implies that orbling.stats already includes Role Core effects.
    // Let's assume STAT_GAINS_PER_LEVEL_BY_ROLE_FOR_SERVICE provides the combined level+role gain.

    orbling.currentHp = orbling.stats.hp; // Full heal on level up
    orbling.currentMp = orbling.stats.mp;

    this.updateOrbling(orbling);
    return orbling;
  },
};

// Initialize with default data when the service module is loaded
OrblingDataService.loadOrblings();
