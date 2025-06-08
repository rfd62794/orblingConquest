
// src/services/BattleOutcomeService.ts
import type { BattleOutcome, Orbling as BattleOrbling, LevelUpResult, useBattleStateStore, BattleStateActions } from './BattleStateService';
import type { GameDataContextType } from '@/contexts/GameDataContext';
import { XP_REWARD_PER_BATTLE, RP_REWARD_PER_BATTLE } from '@/data/battleConstants';

export class BattleOutcomeService {
  private gameDataManager: Pick<GameDataContextType, 'awardBattleRewards' | 'updatePlayerOrblingBattleStats' | 'incrementCurrentAreaWins' | 'saveGame'>;
  private toast: (options: { title: string; description?: string; variant?: "default" | "destructive", duration?: number }) => void;
  private battleActions: BattleStateActions; // From the store


  constructor(
    gameDataManager: Pick<GameDataContextType, 'awardBattleRewards' | 'updatePlayerOrblingBattleStats' | 'incrementCurrentAreaWins' | 'saveGame'>,
    toast: (options: { title: string; description?: string; variant?: "default" | "destructive", duration?: number }) => void,
    battleActions: BattleStateActions // Pass the battle store actions
  ) {
    this.gameDataManager = gameDataManager;
    this.toast = toast;
    this.battleActions = battleActions; // Store it
  }

  public processBattleConclusion(
    gameOverState: "player_win" | "enemy_win",
    playerPartyFromBattle: BattleOrbling[],
    // enemyPartyFromBattle: BattleOrbling[] // Currently not used for rewards
  ): BattleOutcome | null {
    let outcome: BattleOutcome | null = null;

    if (gameOverState === "player_win") {
      this.gameDataManager.incrementCurrentAreaWins();
      const xpGained = XP_REWARD_PER_BATTLE;
      const rpGained = RP_REWARD_PER_BATTLE;

      const rewardsInput = playerPartyFromBattle
        .filter(p => p.currentHp > 0 || gameOverState === "player_win") // Reward if player wins, even if some fainted
        .map(p => ({ orblingId: p.id, xpGained, rpGained }));

      const levelUpResults = this.gameDataManager.awardBattleRewards(rewardsInput);
      outcome = {
        totalXpAwarded: xpGained * rewardsInput.length, // This might be more accurately summed from results
        totalRpAwarded: rpGained * rewardsInput.length, // Same as above
        individualResults: levelUpResults
      };
      this.toast({ title: "Victory!", description: "You won the battle and gained rewards!" });
    } else if (gameOverState === "enemy_win") {
      outcome = { totalXpAwarded: 0, totalRpAwarded: 0, individualResults: [] };
      this.toast({ title: "Defeat!", description: "Your party was defeated.", variant: "destructive" });
    }

    playerPartyFromBattle.forEach(p => {
      this.gameDataManager.updatePlayerOrblingBattleStats(p.id, p.currentHp, p.currentMp);
    });

    if (outcome) {
      this.battleActions.setBattleOutcome(outcome); // Set outcome in Zustand store
      this.gameDataManager.saveGame();
    }
    return outcome; // Return it for any immediate use, though it's also in store
  }
}

    