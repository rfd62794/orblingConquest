
// src/services/BattleFlowService.ts
import type { BattleStateActions, Orbling, BattleState } from './BattleStateService';
import { getOrblingWithLatestStatsUtil } from '@/lib/battleUtils';
import { BattleInitializationService, type InitializeBattleResult } // Assuming this is correctly structured
from './BattleInitializationService'; 
import type { GameData } from '@/contexts/GameDataContext'; // For gameData type used by BattleInitializationService

export class BattleFlowService {
  private storeActions: BattleStateActions;
  private getState: () => BattleState;

  constructor(store: { getState: () => BattleState, setState: any } & BattleStateActions) {
    this.storeActions = store; // Assuming store directly provides actions
    this.getState = store.getState;
  }

  startBattle(initialPlayerParty: Orbling[], initialEnemyParty: Orbling[]): boolean {
    this.storeActions.initializeBattleParties(initialPlayerParty, initialEnemyParty);
    
    const { playerParty, enemyParty } = this.getState(); // Get freshly initialized parties

    if (playerParty.length === 0) {
        this.storeActions.addLogMessage("Battle cannot start: Player party is empty.");
        this.storeActions.setGameOver("enemy_win");
        return false;
    }
    if (enemyParty.length === 0) {
        this.storeActions.addLogMessage("Battle cannot start: Enemy party is empty.");
        this.storeActions.setGameOver("player_win");
        return false;
    }

    const aliveCombatants = [...playerParty, ...enemyParty].filter(o => o.currentHp > 0);
    if (aliveCombatants.length === 0) {
        this.storeActions.addLogMessage("Battle cannot start: No living combatants.");
        this.storeActions.setGameOver("enemy_win"); // Or based on who was supposed to be there
        return false;
    }
    
    const firstTurnQueue = aliveCombatants.sort((a, b) => b.spd - a.spd);
    
    this.storeActions.setTurnQueue(firstTurnQueue);
    this.storeActions.setRoundCount(1);
    this.storeActions.setCurrentTurnIndex(0);
    if (firstTurnQueue.length > 0) {
      this.storeActions.setCurrentActorId(firstTurnQueue[0].id);
      this.storeActions.addLogMessage(`Round 1 begins! ${firstTurnQueue[0].name}'s turn.`);
    } else {
      // This case should ideally be caught by aliveCombatants check
      this.storeActions.addLogMessage("Error: First turn queue is empty despite living combatants check.");
      this.storeActions.setCurrentActorId(null);
      this.checkGameOverConditions(); // Re-check game over if queue is problematic
      return false;
    }
    return true;
  }

  advanceTurn(): void {
    if (this.getState().gameOver) return;

    if (this.checkGameOverConditions()) {
      return; // Game is over, stop
    }

    const { playerParty, enemyParty, turnQueue, currentTurnIndex, roundCount } = this.getState();
    
    let nextTurnIndex = currentTurnIndex + 1;
    let currentValidQueue = turnQueue.map(o => getOrblingWithLatestStatsUtil(o, playerParty, enemyParty)).filter(o => o && o.currentHp > 0) as Orbling[];

    if (nextTurnIndex >= currentValidQueue.length) { // End of round or queue became empty
      // Start new round
      this.storeActions.addLogMessage(`Round ${roundCount} ended.`);
      const newRoundCount = roundCount + 1;
      this.storeActions.setRoundCount(newRoundCount);
      
      const aliveCombatantsForNewRound = [...playerParty, ...enemyParty].filter(o => o.currentHp > 0);
      if (aliveCombatantsForNewRound.length === 0) {
        this.checkGameOverConditions(); // Should set game over
        return;
      }
      currentValidQueue = aliveCombatantsForNewRound.sort((a, b) => b.spd - a.spd);
      this.storeActions.setTurnQueue(currentValidQueue);
      nextTurnIndex = 0;
      this.storeActions.addLogMessage(`Round ${newRoundCount} begins!`);
    }
    
    this.storeActions.setCurrentTurnIndex(nextTurnIndex);

    if (currentValidQueue.length > 0 && nextTurnIndex < currentValidQueue.length) {
      const nextActor = currentValidQueue[nextTurnIndex];
      this.storeActions.setCurrentActorId(nextActor.id);
      // Logging the turn start is now handled by useBattleLogic's main effect
    } else {
      // No valid actor found, which means game should be over or an error occurred
      this.storeActions.setCurrentActorId(null);
      this.checkGameOverConditions(); // This should catch if all are defeated
    }
  }

  checkGameOverConditions(): boolean {
    const { playerParty, enemyParty, gameOver, battleOutcome } = this.getState();
    
    // If game is already over and outcome processed, don't re-evaluate
    if (gameOver && battleOutcome) return true;
    // If game is over but outcome not yet processed, still return true, but allow outcome processing
    if (gameOver && !battleOutcome) return true;


    const playerPartyAlive = playerParty.some(o => o.currentHp > 0);
    const enemyPartyAlive = enemyParty.some(o => o.currentHp > 0);

    let newGameOverState: "player_win" | "enemy_win" | null = null;

    if (playerParty.length > 0 && !playerPartyAlive) { // Ensure party was not empty to begin with
      newGameOverState = "enemy_win";
    } else if (enemyParty.length > 0 && !enemyPartyAlive) { // Ensure party was not empty
      newGameOverState = "player_win";
    }

    if (newGameOverState) {
      this.storeActions.setGameOver(newGameOverState); // This also clears currentActorId
      this.storeActions.addLogMessage(newGameOverState === "player_win" ? "All enemies defeated! Player wins!" : "All player Orblings defeated! Enemy wins!");
      this.storeActions.setShowActionButtons(false);
      this.storeActions.setActivePlayerOrbling(null);
      this.storeActions.setIsTargeting(false);
      return true;
    }
    return false;
  }
}
