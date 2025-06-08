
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
    this.storeActions.resetBattleState(); // Ensures a clean slate

    // Perform checks on the *input* parameters first, as they are the direct source.
    if (!initialPlayerParty || initialPlayerParty.length === 0) {
        this.storeActions.addLogMessage("Battle cannot start: Initial player party provided was empty.");
        this.storeActions.setPlayerParty([]); // Ensure store reflects empty party
        this.storeActions.setEnemyParty(initialEnemyParty || []);
        this.storeActions.setGameOver("enemy_win"); // Player loses if no party
        return false;
    }
    if (!initialEnemyParty || initialEnemyParty.length === 0) {
        this.storeActions.addLogMessage("Battle cannot start: Initial enemy party provided was empty.");
        this.storeActions.setPlayerParty(initialPlayerParty);
        this.storeActions.setEnemyParty([]); // Ensure store reflects empty party
        this.storeActions.setGameOver("player_win"); // Player wins if no enemies
        return false;
    }
    
    // If checks pass, commit parties to the store
    this.storeActions.setPlayerParty(initialPlayerParty);
    this.storeActions.setEnemyParty(initialEnemyParty);
    this.storeActions.addLogMessage("Battle setup complete. Parties committed to store.");

    // Now proceed with turn queue setup using the committed parties (getState() should be reliable here)
    const { playerParty: storePlayerParty, enemyParty: storeEnemyParty } = this.getState();
    const aliveCombatants = [...storePlayerParty, ...storeEnemyParty].filter(o => o.currentHp > 0);

    if (aliveCombatants.length === 0) {
        this.storeActions.addLogMessage("Battle cannot start: No living combatants after store update.");
        // Determine winner based on which party might have had non-zero length initially
        // This case implies all members of a non-empty party started with 0 HP, which should be caught earlier.
        if (storePlayerParty.length > 0 && storeEnemyParty.length === 0) this.storeActions.setGameOver("player_win");
        else this.storeActions.setGameOver("enemy_win");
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
      // This should theoretically not be reached if aliveCombatants > 0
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
    
    let currentValidQueue = turnQueue
      .map(o => getOrblingWithLatestStatsUtil(o, playerParty, enemyParty))
      .filter(o => o && o.currentHp > 0) as Orbling[];

    if (nextTurnIndex >= currentValidQueue.length || currentValidQueue.length === 0) { 
      this.storeActions.addLogMessage(`Round ${roundCount} ended.`);
      const newRoundCount = roundCount + 1;
      this.storeActions.setRoundCount(newRoundCount);
      
      const aliveCombatantsForNewRound = [...playerParty, ...enemyParty].filter(o => o.currentHp > 0);
      if (aliveCombatantsForNewRound.length === 0) {
        this.checkGameOverConditions(); 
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
      // Logging the turn start for the next actor is handled by the orchestrator (useBattleLogic) based on currentActorId change
    } else {
      this.storeActions.setCurrentActorId(null); 
      this.checkGameOverConditions(); 
    }
  }

  checkGameOverConditions(): boolean {
    const { playerParty, enemyParty, gameOver, battleOutcome } = this.getState();
    
    if (gameOver && battleOutcome) return true; // Already over and outcome processed

    const playerPartyAlive = playerParty.some(o => o.currentHp > 0);
    const enemyPartyAlive = enemyParty.some(o => o.currentHp > 0);

    let newGameOverState: "player_win" | "enemy_win" | null = null;

    if (playerParty.length > 0 && !playerPartyAlive) {
      newGameOverState = "enemy_win";
    } else if (enemyParty.length > 0 && !enemyPartyAlive && playerPartyAlive) { // Ensure player is still alive for them to win
      newGameOverState = "player_win";
    } else if (playerParty.length === 0 && enemyParty.length > 0 ) { // Player party was empty to begin with
      newGameOverState = "enemy_win";
    } else if (enemyParty.length === 0 && playerParty.length > 0) { // Enemy party was empty to begin with
      newGameOverState = "player_win";
    }


    if (newGameOverState && !gameOver) { // Only update if truly a new game over state
      this.storeActions.setGameOver(newGameOverState);
      this.storeActions.addLogMessage(newGameOverState === "player_win" ? "All enemies defeated! Player wins!" : "All player Orblings defeated! Enemy wins!");
      this.storeActions.setShowActionButtons(false);
      this.storeActions.setActivePlayerOrbling(null);
      this.storeActions.setIsTargeting(false);
      this.storeActions.setCurrentActorId(null); // Explicitly clear actor
      // The BattleOutcomeService.processBattleOutcome will be called by useBattleLogic reacting to 'gameOver' state.
      return true;
    }
    return !!newGameOverState; // Return true if a game over condition is met, even if already set
  }
}

