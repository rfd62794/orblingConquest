
"use client";

import type { Orbling, BattleOutcome, LevelUpResult, useBattleStateStore } from "@/services/BattleStateService";
import type { PlayerOrbling as ContextPlayerOrbling, GameDataContextType } from "@/contexts/GameDataContext";
import { ENEMY_L1_BASIC_ORBLING_STATS, ENEMY_L3_STATS_BY_ROLE, POSSIBLE_ENEMY_ROLES_L3, XP_REWARD_PER_BATTLE, RP_REWARD_PER_BATTLE } from "@/data/battleConstants";

type ToastFunction = (options: { title: string; description?: string; variant?: "default" | "destructive", duration?: number }) => void;

// Helper type for relevant parts of the store and local refs needed by lifecycle functions
interface LifecycleContext {
  getState: () => ReturnType<typeof useBattleStateStore>;
  actions: Pick<ReturnType<typeof useBattleStateStore>, 'setGameOver' | 'addLogMessage' | 'setBattleOutcome' | 'clearBattleLog' | 'initializeBattleParties' | 'resetBattleState'>;
  initialBattleSetupDoneRef: React.MutableRefObject<boolean>;
  isProcessingTurnRef: React.MutableRefObject<boolean>;
  isHandlingActionDelayRef: React.MutableRefObject<boolean>;
  clearAllActionTimeouts: () => void;
  initialPlayerPartyIdsRef: React.MutableRefObject<number[]>; // from useBattleLogic
  gameOverRef: React.RefObject<"player_win" | "enemy_win" | null>; // from useBattleLogic
}


export const mapContextOrblingToBattleOrblingUtil = (co: ContextPlayerOrbling): Orbling => ({
  id: co.id, name: co.name, role: co.role, level: co.level,
  hp: co.stats.hp, maxHp: co.stats.hp, mp: co.stats.mp, maxMp: co.stats.mp,
  atk: co.stats.atk, def: co.stats.def, matk: co.stats.matk, mdef: co.stats.mdef, spd: co.stats.spd,
  isPlayer: true, currentHp: co.currentHp, currentMp: co.currentMp,
});


export const checkAndHandleGameOverLogic = (
  context: LifecycleContext,
  gameDataContext: GameDataContextType
): boolean => {
  const { getState, actions, initialBattleSetupDoneRef, clearAllActionTimeouts, isProcessingTurnRef, isHandlingActionDelayRef, gameOverRef } = context;
  const { isGameLoaded } = gameDataContext;
  const currentBattleState = getState();
  const { playerParty, enemyParty } = currentBattleState;

  if (!initialBattleSetupDoneRef.current && !isGameLoaded) return false;
  if (!initialBattleSetupDoneRef.current && isGameLoaded && playerParty.length === 0 && enemyParty.length === 0) return false;


  const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
  const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);
  let newGameOverState: "player_win" | "enemy_win" | null = null;

  if (playerParty.length > 0 && livingPlayerOrblings.length === 0) {
    newGameOverState = "enemy_win";
  }
  else if (enemyParty.length > 0 && livingEnemyOrblings.length === 0 && playerParty.length > 0 && livingPlayerOrblings.length > 0) {
    newGameOverState = "player_win";
  }
   else if (initialBattleSetupDoneRef.current && playerParty.length > 0 && livingPlayerOrblings.length === 0 && enemyParty.length > 0 && !gameOverRef.current) {
     newGameOverState = "enemy_win";
  }


  if (newGameOverState && gameOverRef.current !== newGameOverState) {
    actions.setGameOver(newGameOverState);
    gameOverRef.current = newGameOverState; // Sync ref
    actions.addLogMessage(newGameOverState === "player_win" ? "All enemy Orblings defeated! Player wins!" : "All player Orblings defeated! Enemy wins!");
    
    // Reset UI state from store
    const storeActions = useBattleStateStore.getState();
    storeActions.setShowActionButtons(false);
    storeActions.setActivePlayerOrbling(null);
    storeActions.setIsTargeting(false);

    clearAllActionTimeouts();
    isProcessingTurnRef.current = false;
    isHandlingActionDelayRef.current = false;
    return true;
  }
  // Return true if game is over (even if it was already set), false otherwise
  return gameOverRef.current !== null;
};


export const handleBattleOutcomeLogic = (
  context: LifecycleContext,
  gameDataContext: GameDataContextType
) => {
  const { getState, actions, initialPlayerPartyIdsRef, gameOverRef } = context;
  const { gameData, awardBattleRewards, updatePlayerOrblingBattleStats, incrementCurrentAreaWins } = gameDataContext;
  const { playerOrblings: contextPlayerOrblings } = gameData;
  const currentBattleState = getState();
  const { battleOutcome: currentBattleOutcomeFromStore, playerParty } = currentBattleState;


  if (gameOverRef.current && !currentBattleOutcomeFromStore && initialPlayerPartyIdsRef.current.length > 0) {
    if (gameOverRef.current === "player_win") {
      incrementCurrentAreaWins();
      const participatingPlayerOrblings = playerParty.filter(p => initialPlayerPartyIdsRef.current.includes(p.id) && p.currentHp > 0);

      if (participatingPlayerOrblings.length > 0) {
        const rewardsToAward = participatingPlayerOrblings.map(o => ({
          orblingId: o.id,
          xpGained: XP_REWARD_PER_BATTLE,
          rpGained: RP_REWARD_PER_BATTLE
        }));
        const results: LevelUpResult[] = awardBattleRewards(rewardsToAward);
        actions.setBattleOutcome({
          totalXpAwarded: XP_REWARD_PER_BATTLE * participatingPlayerOrblings.length,
          totalRpAwarded: RP_REWARD_PER_BATTLE * participatingPlayerOrblings.length,
          individualResults: results
        });
      } else {
        actions.addLogMessage("Victory, but no conscious player Orblings were eligible for rewards.");
        actions.setBattleOutcome({ totalXpAwarded: 0, totalRpAwarded: 0, individualResults: [] });
      }
    } else { // enemy_win or other non-win outcome
      actions.setBattleOutcome(null); // No rewards on loss
    }

    initialPlayerPartyIdsRef.current.forEach(orblingId => {
      const battleVersion = playerParty.find(p => p.id === orblingId);
      const contextOrbling = contextPlayerOrblings.find(co => co.id === orblingId);
      const finalHp = battleVersion?.currentHp ?? contextOrbling?.currentHp ?? 0;
      const finalMp = battleVersion?.currentMp ?? contextOrbling?.currentMp ?? 0;
      updatePlayerOrblingBattleStats(orblingId, finalHp, finalMp);
    });
  } else if (gameOverRef.current && !currentBattleOutcomeFromStore && initialPlayerPartyIdsRef.current.length === 0) {
    actions.setBattleOutcome(null);
    actions.addLogMessage("Battle concluded without initial player party.");
  }
};

export const initializeBattleLogic = (
  context: LifecycleContext,
  gameDataContext: GameDataContextType,
  toast: ToastFunction
): boolean => {
  const { actions, initialPlayerPartyIdsRef, gameOverRef } = context;
  const { gameData, isGameLoaded } = gameDataContext;
  const { playerOrblings: contextPlayerOrblings, currentAreaWins } = gameData;

  actions.resetBattleState(); // Resets Zustand store to initial values
  initialPlayerPartyIdsRef.current = [];
  // gameOverRef is set by setGameOver action which should be part of reset or called after

  const healthyActiveContextOrblings = contextPlayerOrblings.filter(co => co.isActivePartyMember && co.currentHp > 0);

  if (healthyActiveContextOrblings.length === 0 && isGameLoaded) {
    actions.addLogMessage("No healthy active Orblings in your party!");
    toast({ title: "No Healthy Party Members", description: "Select healthy Orblings or rest your party.", variant: "destructive" });
    actions.setGameOver("enemy_win");
    gameOverRef.current = "enemy_win"; // Sync ref immediately
    return false;
  }

  const pParty = healthyActiveContextOrblings.slice(0, 3).map(mapContextOrblingToBattleOrblingUtil);
  initialPlayerPartyIdsRef.current = pParty.map(o => o.id);

  const eParty: Orbling[] = [];
  const usedEnemyNames: Set<string> = new Set();
  const enemyCount = 3;
  const useL1Enemies = currentAreaWins < 10;

  for (let i = 0; i < enemyCount; i++) {
    let role: string, baseStatsFromConstant: any, level: number;
    if (useL1Enemies) {
      role = "Basic Orbling"; baseStatsFromConstant = ENEMY_L1_BASIC_ORBLING_STATS; level = 1;
    } else {
      role = POSSIBLE_ENEMY_ROLES_L3[Math.floor(Math.random() * POSSIBLE_ENEMY_ROLES_L3.length)];
      baseStatsFromConstant = ENEMY_L3_STATS_BY_ROLE[role] || ENEMY_L3_STATS_BY_ROLE["Basic Orbling"]; level = 3;
    }
    let enemyName = `Wild ${role} L${level}`;
    let nameSuffix = 1;
    while (usedEnemyNames.has(enemyName)) { enemyName = `Wild ${role} L${level} #${nameSuffix++}`; }
    usedEnemyNames.add(enemyName);
    
    const enemyStats: OrblingStats = {
        hp: baseStatsFromConstant.hp, maxHp: baseStatsFromConstant.hp,
        mp: baseStatsFromConstant.mp, maxMp: baseStatsFromConstant.mp,
        atk: baseStatsFromConstant.atk, def: baseStatsFromConstant.def,
        matk: baseStatsFromConstant.matk, mdef: baseStatsFromConstant.mdef,
        spd: baseStatsFromConstant.spd,
    };

    eParty.push({
      id: 201 + i, name: enemyName, role: role, level: level, ...enemyStats,
      currentHp: enemyStats.hp, currentMp: enemyStats.mp, isPlayer: false,
    });
  }
  
  actions.initializeBattleParties(pParty, eParty);
  // Log message "Battle setup complete..." is now part of initializeBattleParties action
  
  return true;
};
