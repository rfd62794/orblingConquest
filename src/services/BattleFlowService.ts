
// src/services/BattleFlowService.ts
import type { BattleStateActions, Orbling, BattleState } from './BattleStateService';
import { getOrblingWithLatestStatsUtil } from '@/lib/battleUtils';
// BattleOutcomeService will be instantiated and called by this service if needed, or by the orchestrator.
// For now, BattleFlowService just sets gameOver state. The orchestrator (useBattleLogic) reacts to it.

export class BattleFlowService {
  private storeActions: BattleStateActions;
  private getState: () => BattleState;
  // private battleOutcomeService: BattleOutcomeService; // Pass if this service handles outcome directly

  constructor(
    store: { getState: () => BattleState, setState: any } & BattleStateActions,
    // battleOutcomeService: BattleOutcomeService // Pass if this service handles outcome directly
    ) {
    this.storeActions = store;
    this.getState = store.getState;
    // this.battleOutcomeService = battleOutcomeService;
  }

  startBattle(initialPlayerParty: Orbling[], initialEnemyParty: Orbling[]): boolean {
    // Reset most state to initial, then set parties
    this.storeActions.resetBattleState(); // Ensures a clean slate
    this.storeActions.setPlayerParty(initialPlayerParty);
    this.storeActions.setEnemyParty(initialEnemyParty);
    this.storeActions.addLogMessage("Battle setup complete. Combatants are ready.");
    
    const { playerParty, enemyParty } = this.getState(); 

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
        this.storeActions.setGameOver("enemy_win"); 
        return false;
    }
    
    const firstTurnQueue = aliveCombatants.sort((a, b) => b.spd - a.spd);
    
    this.storeActions.setTurnQueue(firstTurnQueue);
    this.storeActions.setRoundCount(1);
    this.storeActions.setCurrentTurnIndex(0);

    if (firstTurnQueue.length > 0) {
      this.storeActions.setCurrentActorId(firstTurnQueue[0].id);
      // Logging the turn start is handled by the orchestrator (useBattleLogic)
    } else {
      this.storeActions.addLogMessage("Error: First turn queue is empty despite living combatants check.");
      this.storeActions.setCurrentActorId(null);
      this.checkGameOverConditions(); 
      return false;
    }
    return true;
  }

  advanceTurn(): void {
    if (this.getState().gameOver) return;

    if (this.checkGameOverConditions()) { // Check for game over *before* advancing
      return; 
    }

    const { playerParty, enemyParty, turnQueue, currentTurnIndex, roundCount } = this.getState();
    
    let nextTurnIndex = currentTurnIndex + 1;
    // Get a fresh list of who is alive for the current queue
    let currentValidQueue = turnQueue
      .map(o => getOrblingWithLatestStatsUtil(o, playerParty, enemyParty))
      .filter(o => o && o.currentHp > 0) as Orbling[];

    if (nextTurnIndex >= currentValidQueue.length || currentValidQueue.length === 0) { // End of round or all in current queue defeated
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
    } else {
      this.storeActions.setCurrentActorId(null); // No valid actor, should mean game over
      this.checkGameOverConditions(); 
    }
  }

  checkGameOverConditions(): boolean {
    const { playerParty, enemyParty, gameOver } = this.getState();
    
    if (gameOver) return true; // Already over

    const playerPartyAlive = playerParty.some(o => o.currentHp > 0);
    const enemyPartyAlive = enemyParty.some(o => o.currentHp > 0);

    let newGameOverState: "player_win" | "enemy_win" | null = null;

    if (playerParty.length > 0 && !playerPartyAlive) {
      newGameOverState = "enemy_win";
    } else if (enemyParty.length > 0 && !enemyPartyAlive) {
      newGameOverState = "player_win";
    }

    if (newGameOverState) {
      this.storeActions.setGameOver(newGameOverState);
      this.storeActions.addLogMessage(newGameOverState === "player_win" ? "All enemies defeated! Player wins!" : "All player Orblings defeated! Enemy wins!");
      this.storeActions.setShowActionButtons(false);
      this.storeActions.setActivePlayerOrbling(null);
      this.storeActions.setIsTargeting(false);
      // Outcome processing (rewards, etc.) is now handled by BattleOutcomeService,
      // triggered by the orchestrator (useBattleLogic) reacting to `gameOver` state change.
      return true;
    }
    return false;
  }
}
