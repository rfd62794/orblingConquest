
// src/services/AIControllerService.ts
import type { Orbling, BattleStateActions, BattleState } from './BattleStateService';
import type { ActionExecutionService } from './ActionExecutionService';

/**
 * Service responsible for determining and executing actions for AI-controlled combatants.
 */
export class AIControllerService {
  private actionExecutionService: ActionExecutionService;
  private getBattleState: () => BattleState;
  private battleActions: BattleStateActions;


  constructor(
    actionExecutionService: ActionExecutionService,
    getBattleState: () => BattleState,
    battleActions: BattleStateActions
  ) {
    this.actionExecutionService = actionExecutionService;
    this.getBattleState = getBattleState;
    this.battleActions = battleActions;
  }

  /**
   * Determines the action for a given AI-controlled combatant and executes it.
   * This service decides *what* action to take and *who* to target.
   * The actual execution (damage, state update) is delegated to ActionExecutionService.
   * Turn advancement and delays are handled by the calling orchestrator (useBattleLogic).
   * @param actor The AI-controlled orbling whose turn it is.
   * @param currentFullPlayerParty The current state of the player's party in battle.
   * @param currentFullEnemyParty The current state of the enemy's party in battle.
   */
  processAITurn(actor: Orbling, currentFullPlayerParty: Orbling[], currentFullEnemyParty: Orbling[]): void {
    if (actor.currentHp <= 0) {
      this.battleActions.addLogMessage(`${actor.name} is defeated and cannot act.`);
      return;
    }

    const targetParty = actor.isPlayer ? currentFullEnemyParty : currentFullPlayerParty;
    const livingTargets = targetParty.filter(o => o.currentHp > 0);

    if (livingTargets.length > 0) {
      // Basic AI: Attack a random living opponent
      const randomTarget = livingTargets[Math.floor(Math.random() * livingTargets.length)];
      this.battleActions.addLogMessage(`${actor.name} (AI) targets ${randomTarget.name}.`);
      this.actionExecutionService.performAttackLogic(actor, randomTarget);
    } else {
      this.battleActions.addLogMessage(`${actor.name} (AI) has no living targets.`);
      // AI might choose to use a self-buff or other non-targeted skill here in the future
    }
  }
}
