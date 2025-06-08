
// src/services/BattleFlowService.ts
import type { BattleStateActions, Orbling, BattleState, BattleOutcome } from './BattleStateService';
import { getOrblingWithLatestStatsUtil } from '@/lib/battleUtils';
import type { BattleOutcomeService } from './BattleOutcomeService'; // For type hinting if passed

export class BattleFlowService {
  private getBattleState: () => BattleState;
  private battleActions: BattleStateActions;
  private battleOutcomeService?: BattleOutcomeService; // Optional: if passed for direct calls

  constructor(
    getBattleState: () => BattleState,
    battleActions: BattleStateActions,
    battleOutcomeService?: BattleOutcomeService // Make it optional for now
  ) {
    this.getBattleState = getBattleState;
    this.battleActions = battleActions;
    this.battleOutcomeService = battleOutcomeService;
  }

  startBattle(initialPlayerParty: Orbling[], initialEnemyParty: Orbling[]): boolean {
    this.battleActions.resetBattleState();

    if (!initialPlayerParty || initialPlayerParty.length === 0) {
        this.battleActions.addLogMessage("Battle cannot start: Initial player party provided was empty.");
        this.battleActions.setPlayerParty([]);
        this.battleActions.setEnemyParty(initialEnemyParty || []);
        this.battleActions.setGameOver("enemy_win");
        this.handleBattleConclusionInternal(); // Process outcome if game over at start
        return false;
    }
    if (!initialEnemyParty || initialEnemyParty.length === 0) {
        this.battleActions.addLogMessage("Battle cannot start: Initial enemy party provided was empty.");
        this.battleActions.setPlayerParty(initialPlayerParty);
        this.battleActions.setEnemyParty([]);
        this.battleActions.setGameOver("player_win");
        this.handleBattleConclusionInternal(); // Process outcome if game over at start
        return false;
    }
    
    this.battleActions.setPlayerParty(initialPlayerParty);
    this.battleActions.setEnemyParty(initialEnemyParty);
    this.battleActions.addLogMessage("Battle setup complete. Parties committed to store.");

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
    
    if (gameOver && battleOutcome) return true;

    const playerPartyAlive = playerParty.some(o => o.currentHp > 0);
    const enemyPartyAlive = enemyParty.some(o => o.currentHp > 0);
    let newGameOverState: "player_win" | "enemy_win" | null = null;

    if (playerParty.length > 0 && !playerPartyAlive) {
      newGameOverState = "enemy_win";
    } else if (enemyParty.length > 0 && !enemyPartyAlive && playerPartyAlive) {
      newGameOverState = "player_win";
    } else if (playerParty.length === 0 && enemyParty.length > 0 ) {
      newGameOverState = "enemy_win";
    } else if (enemyParty.length === 0 && playerParty.length > 0) {
      newGameOverState = "player_win";
    }

    if (newGameOverState && !gameOver) {
      this.battleActions.setGameOver(newGameOverState);
      this.battleActions.addLogMessage(newGameOverState === "player_win" ? "All enemies defeated! Player wins!" : "All player Orblings defeated! Enemy wins!");
      this.battleActions.setShowActionButtons(false);
      this.battleActions.setActivePlayerOrbling(null);
      this.battleActions.setIsTargeting(false);
      this.battleActions.setCurrentActorId(null);
      this.handleBattleConclusionInternal();
      return true;
    }
    return !!newGameOverState;
  }

  private handleBattleConclusionInternal(): void {
    const { gameOver, playerParty, enemyParty } = this.getBattleState();
    if (gameOver && this.battleOutcomeService) {
      const outcome = this.battleOutcomeService.processBattleConclusion(gameOver, playerParty, enemyParty);
      if (outcome) {
        this.battleActions.setBattleOutcome(outcome);
      }
    }
  }
}
