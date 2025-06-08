
// src/services/BattleInitializationService.ts
import type { Orbling, BattleStateActions } from './BattleStateService';
import type { PlayerOrbling as ContextPlayerOrbling, GameDataContextState as GameData } from '@/contexts/GameDataContext'; // Updated to GameDataContextState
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
    gameData: GameData, 
    toast: ToastFunction
  ): InitializeBattleResult => {
    const { playerOrblings: contextPlayerOrblings, currentAreaWins } = gameData;

    const pPartySource = contextPlayerOrblings
      .filter(co => co.isActivePartyMember && co.currentHp > 0);
    
    console.log(`[BattleInitService] Filtered player party source (active & HP > 0):`, JSON.parse(JSON.stringify(pPartySource)));

    const pParty = pPartySource
      .slice(0, 3)
      .map(mapContextOrblingToBattleOrbling);
    
    console.log(`[BattleInitService] Mapped player party for battle:`, JSON.parse(JSON.stringify(pParty)));


    if (pParty.length === 0) {
      const msg = "Cannot Start Battle: Your party is empty or all members are defeated. Please check your Orblings in the Sanctuary.";
      toast({ title: "Battle Setup Failed", description: msg, variant: "destructive" });
      return { success: false, message: msg };
    }

    const eParty: Orbling[] = [];
    const usedEnemyNames: Set<string> = new Set();
    const enemyCount = 3; 
    const useL1Enemies = currentAreaWins < 10; 

    for (let i = 0; i < enemyCount; i++) {
      let role: string, baseStatsFromConstant: any, level: number;
      if (useL1Enemies) {
        role = "Basic Orbling"; 
        baseStatsFromConstant = ENEMY_L1_BASIC_ORBLING_STATS; 
        level = 1;
      } else {
        role = POSSIBLE_ENEMY_ROLES_L3[Math.floor(Math.random() * POSSIBLE_ENEMY_ROLES_L3.length)];
        baseStatsFromConstant = ENEMY_L3_STATS_BY_ROLE[role] || ENEMY_L3_STATS_BY_ROLE["Basic Orbling"]; 
        level = 3; 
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
        id: 201 + i, 
        name: enemyName, 
        role: role, 
        level: level, 
        ...enemyStats,
        currentHp: enemyStats.hp,  
        currentMp: enemyStats.mp, 
        isPlayer: false,
      });
    }
    
    return { success: true, playerParty: pParty, enemyParty: eParty };
  },
};

const mapContextOrblingToBattleOrbling = (co: ContextPlayerOrbling): Orbling => ({
  id: co.id, name: co.name, role: co.role, level: co.level,
  hp: co.stats.hp, maxHp: co.stats.hp, 
  mp: co.stats.mp, maxMp: co.stats.mp,
  atk: co.stats.atk, def: co.stats.def, 
  matk: co.stats.matk, mdef: co.stats.mdef, 
  spd: co.stats.spd,
  isPlayer: true, 
  currentHp: co.currentHp, 
  currentMp: co.currentMp,
});


    