
// --- Constants for Battle Mechanics ---
export const XP_REWARD_PER_BATTLE = 5;
export const RP_REWARD_PER_BATTLE = 1;

export const ENEMY_ACTION_DELAY = 750; // Standard delay for enemy "thinking" / action
export const PLAYER_ACTION_DELAY = 250; // Delay after player manual action
export const AUTO_BATTLE_ACTION_DELAY = 500; // Delay before an auto-battle action executes

// --- Enemy Stat Definitions ---
export const ENEMY_L1_BASIC_ORBLING_STATS = { // Omit<OrblingStats, 'maxHp' | 'maxMp'>
  hp: 30, mp: 5, atk: 8, def: 7, matk: 5, mdef: 5, spd: 10,
};
export const ENEMY_L3_STATS_BY_ROLE: Record<string, {hp: number; mp: number; atk: number; def: number; matk: number; mdef: number; spd: number;}> = {
  "Knight":        { hp: 75, mp: 15, atk: 15, def: 30, matk: 5,  mdef: 15, spd: 8  },
  "Warrior":       { hp: 60, mp: 10, atk: 30, def: 20, matk: 3,  mdef: 8,  spd: 18 },
  "Archer":        { hp: 50, mp: 20, atk: 22, def: 12, matk: 10, mdef: 10, spd: 28 },
  "Mage":          { hp: 45, mp: 40, atk: 8,  def: 10, matk: 28, mdef: 22, spd: 12 },
  "Cleric":        { hp: 55, mp: 35, atk: 10, def: 15, matk: 15, mdef: 25, spd: 10 },
  "Basic Orbling": { hp: 50, mp: 20, atk: 18, def: 18, matk: 18, mdef: 18, spd: 18 },
};
export const POSSIBLE_ENEMY_ROLES_L3: string[] = ["Knight", "Warrior", "Archer", "Mage", "Cleric", "Basic Orbling"];
