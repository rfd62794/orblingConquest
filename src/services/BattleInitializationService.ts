
// src/services/BattleInitializationService.ts
import type { Orbling, BattleStateActions } from './BattleStateService';
import type { PlayerOrbling as ContextPlayerOrbling, GameData } from '@/contexts/GameDataContext';
import { ENEMY_L1_BASIC_ORBLING_STATS, ENEMY_L3_STATS_BY_ROLE, POSSIBLE_ENEMY_ROLES_L3 } from '@/data/battleConstants';

export interface InitializeBattleResult {
  success: boolean;
  playerParty?: Orbling[];
  enemyParty?: Orbling[];
  message?: string;
}

type ToastFunction = (options: { title: string; description?: string; variant?: "default" | "destructive", duration?: number }) => void;

export const BattleInitializationService = {
  initializeBattle: (
    gameData: GameData, // GameData from GameDataContext
    toast: ToastFunction
  ): InitializeBattleResult => {
    const { playerOrblings: contextPlayerOrblings, currentAreaWins } = gameData;

    const pParty = contextPlayerOrblings
      .filter(co => co.isActivePartyMember && co.currentHp > 0)
      .slice(0, 3)
      .map(mapContextOrblingToBattleOrbling);

    if (pParty.length === 0) {
      const msg = "Cannot Start Battle: Your party is empty or all members are defeated. Please check your Orblings in the Sanctuary.";
      toast({ title: "Battle Setup Failed", description: msg, variant: "destructive" });
      return { success: false, message: msg };
    }

    const eParty: Orbling[] = [];
    const usedEnemyNames: Set<string> = new Set();
    const enemyCount = 3; // GDD: up to 3
    const useL1Enemies = currentAreaWins < 10; // GDD: "current area wins" counter

    for (let i = 0; i < enemyCount; i++) {
      let role: string, baseStatsFromConstant: any, level: number;
      if (useL1Enemies) {
        role = "Basic Orbling"; 
        baseStatsFromConstant = ENEMY_L1_BASIC_ORBLING_STATS; 
        level = 1;
      } else {
        role = POSSIBLE_ENEMY_ROLES_L3[Math.floor(Math.random() * POSSIBLE_ENEMY_ROLES_L3.length)];
        baseStatsFromConstant = ENEMY_L3_STATS_BY_ROLE[role] || ENEMY_L3_STATS_BY_ROLE["Basic Orbling"]; 
        level = 3; // GDD: L3 for tougher encounters
      }
      
      let enemyName = `Wild ${role} L${level}`;
      let nameSuffix = 1;
      while (usedEnemyNames.has(enemyName)) { 
        enemyName = `Wild ${role} L${level} #${nameSuffix++}`; 
      }
      usedEnemyNames.add(enemyName);

      const enemyStats = {
        hp: baseStatsFromConstant.hp, maxHp: baseStatsFromConstant.hp,
        mp: baseStatsFromConstant.mp, maxMp: baseStatsFromConstant.mp,
        atk: baseStatsFromConstant.atk, def: baseStatsFromConstant.def,
        matk: baseStatsFromConstant.matk, mdef: baseStatsFromConstant.mdef,
        spd: baseStatsFromConstant.spd,
      };

      eParty.push({
        id: 201 + i, // Ensure unique IDs, distinct from player IDs
        name: enemyName, 
        role: role, 
        level: level, 
        ...enemyStats,
        currentHp: enemyStats.hp,  // Start with full HP
        currentMp: enemyStats.mp, // Start with full MP
        isPlayer: false,
      });
    }
    
    return { success: true, playerParty: pParty, enemyParty: eParty };
  },
};

// Utility to map from GameDataContext's PlayerOrbling to BattleStateService's Orbling
const mapContextOrblingToBattleOrbling = (co: ContextPlayerOrbling): Orbling => ({
  id: co.id, name: co.name, role: co.role, level: co.level,
  // Map all stat fields
  hp: co.stats.hp, maxHp: co.stats.hp, 
  mp: co.stats.mp, maxMp: co.stats.mp,
  atk: co.stats.atk, def: co.stats.def, 
  matk: co.stats.matk, mdef: co.stats.mdef, 
  spd: co.stats.spd,
  isPlayer: true, 
  currentHp: co.currentHp, 
  currentMp: co.currentMp,
});
