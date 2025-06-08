
// src/services/BattleOutcomeService.ts
import type { BattleOutcome, Orbling as BattleOrbling, LevelUpResult } from './BattleStateService';
import type { GameDataContextType } from '@/contexts/GameDataContext'; // Assuming GameDataContextType is exported
import { XP_REWARD_PER_BATTLE, RP_REWARD_PER_BATTLE } from '@/data/battleConstants';

export class BattleOutcomeService {
  private gameDataManager: Pick<GameDataContextType, 'awardBattleRewards' | 'updatePlayerOrblingBattleStats' | 'incrementCurrentAreaWins' | 'saveGame'>;
  private toast: (options: { title: string; description?: string; variant?: "default" | "destructive", duration?: number }) => void;


  constructor(
    gameDataManager: Pick<GameDataContextType, 'awardBattleRewards' | 'updatePlayerOrblingBattleStats' | 'incrementCurrentAreaWins' | 'saveGame'>,
    toast: (options: { title: string; description?: string; variant?: "default" | "destructive", duration?: number }) => void
  ) {
    this.gameDataManager = gameDataManager;
    this.toast = toast;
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

      // Award XP/RP only to player orblings that participated and survived,
      // or to all if all enemies were defeated (even if some player orblings fell).
      // GDD: "Both XP and RP are shared equally among all 3 Orblings in the active battle party at the end of combat."
      // For simplicity, let's assume all *initial* player party members who were in the battle get rewards if player wins.
      // A more nuanced approach might consider only survivors or only those present at the end.
      // The GameDataContext.awardBattleRewards handles the specifics of who gets what based on IDs.

      const rewardsInput = playerPartyFromBattle
        .map(p => ({ orblingId: p.id, xpGained, rpGained }));

      const levelUpResults = this.gameDataManager.awardBattleRewards(rewardsInput);
      outcome = {
        totalXpAwarded: xpGained * rewardsInput.length,
        totalRpAwarded: rpGained * rewardsInput.length,
        individualResults: levelUpResults
      };
      this.toast({ title: "Victory!", description: "You won the battle and gained rewards!" });
    } else if (gameOverState === "enemy_win") {
      outcome = { totalXpAwarded: 0, totalRpAwarded: 0, individualResults: [] }; // No rewards on loss
      this.toast({ title: "Defeat!", description: "Your party was defeated.", variant: "destructive" });
    }

    // Persist final HP/MP of player orblings from battle state to game data context
    playerPartyFromBattle.forEach(p => {
      this.gameDataManager.updatePlayerOrblingBattleStats(p.id, p.currentHp, p.currentMp);
    });

    if (outcome) {
      this.gameDataManager.saveGame(); // Save game after processing outcome and persisting stats
    }
    return outcome;
  }
}
