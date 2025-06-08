
// src/services/BattleFlowService.ts
import type { BattleStateActions, Orbling, BattleState, BattleOutcome, useBattleStateStore } from './BattleStateService';
import { getOrblingWithLatestStatsUtil } from '@/lib/battleUtils';
import type { BattleOutcomeService } from './BattleOutcomeService';

export class BattleFlowService {
  private getBattleState: () => BattleState;
  private battleActions: ReturnType<typeof useBattleStateStore>; // Expecting the full store instance
  private battleOutcomeService: BattleOutcomeService; 

  constructor(
    getBattleState: () => BattleState,
    battleActions: ReturnType<typeof useBattleStateStore>, // Expecting the full store instance
    battleOutcomeService: BattleOutcomeService
  ) {
    this.getBattleState = getBattleState;
    this.battleActions = battleActions; // This is the store instance
    this.battleOutcomeService = battleOutcomeService;
  }

  startBattle(initialPlayerParty: Orbling[], initialEnemyParty: Orbling[]): boolean {
    this.battleActions.resetBattleState(); // Call action on the store instance

    if (!initialPlayerParty || initialPlayerParty.length === 0) {
        this.battleActions.addLogMessage("Battle cannot start: Initial player party provided was empty.");
        this.battleActions.setPlayerParty([]);
        this.battleActions.setEnemyParty(initialEnemyParty || []);
        this.battleActions.setGameOver("enemy_win");
        this.handleBattleConclusionInternal();
        return false;
    }
    if (!initialEnemyParty || initialEnemyParty.length === 0) {
        this.battleActions.addLogMessage("Battle cannot start: Initial enemy party provided was empty.");
        this.battleActions.setPlayerParty(initialPlayerParty);
        this.battleActions.setEnemyParty([]);
        this.battleActions.setGameOver("player_win");
        this.handleBattleConclusionInternal();
        return false;
    }
    
    this.battleActions.setPlayerParty(initialPlayerParty);
    this.battleActions.setEnemyParty(initialEnemyParty);
    // this.battleActions.addLogMessage("Battle setup complete. Parties committed to store."); // Logged by store itself.

    const aliveCombatants = [...initialPlayerParty, ...initialEnemyParty].filter(o => o.currentHp > 0);

    if (aliveCombatants.length === 0) {
        this.battleActions.addLogMessage("Battle cannot start: No living combatants after store update.");
        if (initialPlayerParty.length > 0 && initialEnemyParty.length === 0) this.battleActions.setGameOver("player_win");
        else this.battleActions.setGameOver("enemy_win");
        this.handleBattleConclusionInternal();
        return false;
    }
    
    const firstTurnQueue = aliveCombatants.sort((a, b) => b.spd - a.spd);
    
    this.battleActions.setTurnQueue(firstTurnQueue);
    this.battleActions.setRoundCount(1);
    this.battleActions.setCurrentTurnIndex(0);

    if (firstTurnQueue.length > 0) {
      this.battleActions.setCurrentActorId(firstTurnQueue[0].id);
      this.battleActions.addLogMessage(`Round 1 begins! ${firstTurnQueue[0].name}'s turn.`);
    } else {
      this.battleActions.addLogMessage("Error: First turn queue is empty despite living combatants check.");
      this.battleActions.setCurrentActorId(null);
      this.checkGameOverConditions(); 
      return false;
    }
    return true;
  }

  advanceTurn(): void {
    if (this.getBattleState().gameOver) return;

    if (this.checkGameOverConditions()) {
      return; 
    }

    const { playerParty, enemyParty, turnQueue, currentTurnIndex, roundCount } = this.getBattleState();
    
    let nextTurnIndex = currentTurnIndex + 1;
    
    let currentValidQueue = turnQueue
      .map(o => getOrblingWithLatestStatsUtil(o, playerParty, enemyParty))
      .filter(o => o && o.currentHp > 0) as Orbling[];

    if (nextTurnIndex >= currentValidQueue.length || currentValidQueue.length === 0) { 
      this.battleActions.addLogMessage(`Round ${roundCount} ended.`);
      const newRoundCount = roundCount + 1;
      this.battleActions.setRoundCount(newRoundCount);
      
      const aliveCombatantsForNewRound = [...playerParty, ...enemyParty].filter(o => o.currentHp > 0);
      if (aliveCombatantsForNewRound.length === 0) {
        this.checkGameOverConditions(); 
        return;
      }
      currentValidQueue = aliveCombatantsForNewRound.sort((a, b) => b.spd - a.spd);
      this.battleActions.setTurnQueue(currentValidQueue);
      nextTurnIndex = 0;
      this.battleActions.addLogMessage(`Round ${newRoundCount} begins!`);
    }
    
    this.battleActions.setCurrentTurnIndex(nextTurnIndex);

    if (currentValidQueue.length > 0 && nextTurnIndex < currentValidQueue.length) {
      const nextActor = currentValidQueue[nextTurnIndex];
      this.battleActions.setCurrentActorId(nextActor.id);
    } else {
      this.battleActions.setCurrentActorId(null); 
      this.checkGameOverConditions(); 
    }
  }

  checkGameOverConditions(): boolean {
    const { playerParty, enemyParty, gameOver, battleOutcome } = this.getBattleState();
    
    if (gameOver && battleOutcome) return true; // Already processed

    const playerPartyAlive = playerParty.some(o => o.currentHp > 0);
    const enemyPartyAlive = enemyParty.some(o => o.currentHp > 0);
    let newGameOverState: "player_win" | "enemy_win" | null = null;

    if (playerParty.length > 0 && !playerPartyAlive) {
      newGameOverState = "enemy_win";
    } else if (enemyParty.length > 0 && !enemyPartyAlive && playerPartyAlive) {
      newGameOverState = "player_win";
    } else if (playerParty.length === 0 && enemyParty.length > 0 ) {
      // This case implies player party was empty to begin with, or all defeated
      newGameOverState = "enemy_win";
    } else if (enemyParty.length === 0 && playerParty.length > 0) {
      // This case implies enemy party was empty to begin with, or all defeated
      newGameOverState = "player_win";
    }


    if (newGameOverState && !gameOver) { // Only set if not already game over
      this.battleActions.setGameOver(newGameOverState); // This action now also sets isProcessingTurn to false
      this.battleActions.addLogMessage(newGameOverState === "player_win" ? "All enemies defeated! Player wins!" : "All player Orblings defeated! Enemy wins!");
      this.battleActions.setShowActionButtons(false);
      this.battleActions.setActivePlayerOrbling(null);
      this.battleActions.setIsTargeting(false);
      // setCurrentActorId is already set to null by setGameOver action
      this.handleBattleConclusionInternal(); // This will call battleOutcomeService
      return true;
    }
    return !!newGameOverState; // Returns true if a game over condition was met (new or existing)
  }

  private handleBattleConclusionInternal(): void {
    const { gameOver, playerParty, enemyParty } = this.getBattleState();
    // battleOutcomeService is now guaranteed by constructor
    if (gameOver) { // Check if game is actually over
      const outcome = this.battleOutcomeService.processBattleConclusion(gameOver, playerParty, enemyParty);
      // setBattleOutcome is now called by BattleOutcomeService directly
      // if (outcome) {
      //   this.battleActions.setBattleOutcome(outcome);
      // }
    }
  }
}

    