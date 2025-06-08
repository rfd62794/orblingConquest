// src/services/BattleRewardService.ts

import { useBattleStateStore, type Orbling, type BattleOutcome, type LevelUpResult } from '../services/BattleStateService';
// Assuming basic Orbling type is available
// import { Orbling } from '@/types'; // Or wherever it's defined

// Assuming useGameData is the hook or way to access game data actions or GameDataCoordinator directly
import { GameDataCoordinator } from '@/contexts/GameDataContext';
import { LevelProgressionService } from '../services/LevelProgressionService'; // Future dependency
// import { LevelProgressionService } from './LevelProgressionService'; // Future dependency

export const BattleRewardService = {
  /**
   * Calculates and processes rewards after a battle.
   * This includes XP, RP, potential item drops, and gold.
   *
   * @param outcome The outcome of the battle, including total XP/RP and individual results.
   */
  processBattleRewards: (outcome: any): void => { // Replace 'any' with proper type for outcome
    const { addLogMessage } = useBattleStateStore.getState();

    addLogMessage("Processing battle rewards...");

    // Placeholder logic:
    if (outcome) {
      addLogMessage(`Total XP awarded: ${outcome.totalXpAwarded}`);
      addLogMessage(`Total RP awarded: ${outcome.totalRpAwarded}`);
    } else {
      addLogMessage("No battle outcome data available to process rewards.");
    }
  },

  /**
   * Handles the completion of a battle, processing rewards and updating game state.
   * This function is called when the battle reaches a game over state.
   */
  handleBattleCompletion: (): void => {
    const battleStore = useBattleStateStore.getState(); // Direct state access in service
    const { addLogMessage, setBattleOutcome, playerParty } = battleStore;
    const { awardBattleRewards, updatePlayerOrblingBattleStats, incrementCurrentAreaWins, gameData: contextGameData } = gameData;
    const { playerOrblings: contextPlayerOrblings } = contextGameData;

    addLogMessage("Battle concluded. Processing rewards...");

    if (battleStore.gameOver === "player_win") {
      incrementCurrentAreaWins();
      const participatingPlayerOrblings = playerParty.filter(p => p.isPlayer && p.currentHp > 0); // Assuming initial player party is the current playerParty state
      const XP_REWARD_PER_BATTLE = 5; // Consider moving to constants
      const RP_REWARD_PER_BATTLE = 1; // Consider moving to constants

      const rewardsToAward = participatingPlayerOrblings.map(o => ({
        orblingId: o.id,
        xpGained: XP_REWARD_PER_BATTLE,
        rpGained: RP_REWARD_PER_BATTLE
      }));
      const results: LevelUpResult[] = awardBattleRewards(rewardsToAward);

      // Future: Distribute XP/RP to Orblings using LevelProgressionService
      // outcome.individualResults.forEach(result => {
      //   LevelProgressionService.gainXP(result.orblingId, result.xpGained);
      //   LevelProgressionService.gainRP(result.orblingId, result.rpGained);
      //   if (result.leveledUp) {
      //     addLogMessage(`${result.orblingName} leveled up to ${result.newLevel}!`);
      //   }
      // });

      // Future: Handle item drops and gold using InventoryService
      // const droppedItems = calculateItemDrops(state.enemyParty); // Needs actual defeated enemy list, not just enemyParty state
      // const gainedGold = calculateGold(state.enemyParty); // Needs actual defeated enemy list
    } else {
      addLogMessage("No battle outcome data available to process completion.");
    }
  },
  // Future placeholder for calculating item drops
  // private calculateItemDrops: (defeatedEnemies: Orbling[]) => any[] = (defeatedEnemies) => {
  //   console.log("Calculating item drops for defeated enemies:", defeatedEnemies);
  //   // Logic for calculating drops based on enemy types, drop rates, etc.
  //   return []; // Return a list of items
  // },

  // Future placeholder for calculating gold
  // private calculateGold: (defeatedEnemies: Orbling[]) => number = (defeatedEnemies) => {
  //   console.log("Calculating gold for defeated enemies:", defeatedEnemies);
  //   // Logic for calculating gold based on enemy types
  //   return 0; // Return gold amount
  // },
};

/**
 * Awards experience and role points to orblings after a battle.
 * Handles level ups and updates orbling stats.
 *
 * @param rewardsInput - An array of objects specifying the orbling ID and XP/RP gained.
 * @returns An array of LevelUpResult objects indicating the outcome for each orbling.
 */
BattleRewardService.awardRewards = (rewardsInput: Array<{ orblingId: number; xpGained: number; rpGained: number }>): LevelUpResult[] => {
  const results: LevelUpResult[] = [];
  const { addLogMessage } = useBattleStateStore.getState();

  rewardsInput.forEach(reward => {
    LevelProgressionService.addXP(reward.orblingId, reward.xpGained);
    LevelProgressionService.addRP(reward.orblingId, reward.rpGained);
    const levelUpResult = LevelProgressionService.checkLevelUp(reward.orblingId); // checkLevelUp should return a result object
    if (levelUpResult) results.push(levelUpResult);
  });
  return results;
};