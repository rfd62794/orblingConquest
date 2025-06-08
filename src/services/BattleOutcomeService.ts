
// src/services/BattleOutcomeService.ts
import type { BattleOutcome, Orbling as BattleOrbling, LevelUpResult, BattleStateActions } from './BattleStateService';
import type { GameDataContextType } from '@/contexts/GameDataContext';
import { XP_REWARD_PER_BATTLE, RP_REWARD_PER_BATTLE } from '@/data/battleConstants';

export class BattleOutcomeService {
  private gameDataManager: Pick<GameDataContextType, 'awardBattleRewards' | 'updatePlayerOrblingBattleStats' | 'incrementCurrentAreaWins' | 'saveGame'>;
  private toast: (options: { title: string; description?: string; variant?: "default" | "destructive", duration?: number }) => void;
  private battleActions: BattleStateActions;


  constructor(
    gameDataManager: Pick<GameDataContextType, 'awardBattleRewards' | 'updatePlayerOrblingBattleStats' | 'incrementCurrentAreaWins' | 'saveGame'>,
    toast: (options: { title: string; description?: string; variant?: "default" | "destructive", duration?: number }) => void,
    battleActions: BattleStateActions
  ) {
    this.gameDataManager = gameDataManager;
    this.toast = toast;
    this.battleActions = battleActions;
  }

  public processBattleConclusion(
    gameOverState: "player_win" | "enemy_win",
    playerPartyFromBattle: BattleOrbling[],
  ): BattleOutcome | null {
    console.log("[BattleOutcomeService] processBattleConclusion called with:", gameOverState);
    let outcome: BattleOutcome | null = null;

    if (gameOverState === "player_win") {
      this.gameDataManager.incrementCurrentAreaWins();
      const xpGained = XP_REWARD_PER_BATTLE;
      const rpGained = RP_REWARD_PER_BATTLE;

      const rewardsInput = playerPartyFromBattle
        .map(p => ({ orblingId: p.id, xpGained, rpGained }));
      
      console.log("[BattleOutcomeService] Rewards input for player_win:", JSON.stringify(rewardsInput));

      const levelUpResults = this.gameDataManager.awardBattleRewards(rewardsInput);
      console.log("[BattleOutcomeService] Level up results from awardBattleRewards:", JSON.stringify(levelUpResults));

      outcome = {
        totalXpAwarded: xpGained * rewardsInput.length,
        totalRpAwarded: rpGained * rewardsInput.length,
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
      console.log("[BattleOutcomeService] Setting battle outcome in store:", JSON.stringify(outcome));
      this.battleActions.setBattleOutcome(outcome);
      this.gameDataManager.saveGame();
    } else {
      console.warn("[BattleOutcomeService] Outcome was null, not setting in store.");
    }
    return outcome;
  }
}
