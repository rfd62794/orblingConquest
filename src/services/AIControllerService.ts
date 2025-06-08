
// src/services/AIControllerService.ts
import type { Orbling, BattleStateActions, BattleState, useBattleStateStore } from './BattleStateService';
import type { ActionExecutionService } from './ActionExecutionService';

export class AIControllerService {
  private actionExecutionService: ActionExecutionService;
  private getBattleState: () => BattleState;
  private battleActions: ReturnType<typeof useBattleStateStore>; // Expecting the full store instance


  constructor(
    actionExecutionService: ActionExecutionService,
    getBattleState: () => BattleState,
    battleActions: ReturnType<typeof useBattleStateStore> // Expecting the full store instance
  ) {
    this.actionExecutionService = actionExecutionService;
    this.getBattleState = getBattleState;
    this.battleActions = battleActions; // This is the store instance
  }

  processAITurn(actor: Orbling, currentFullPlayerParty: Orbling[], currentFullEnemyParty: Orbling[]): void {
    if (actor.currentHp <= 0) {
      this.battleActions.addLogMessage(`${actor.name} is defeated and cannot act.`);
      return;
    }

    const targetParty = actor.isPlayer ? currentFullEnemyParty : currentFullPlayerParty;
    const livingTargets = targetParty.filter(o => o.currentHp > 0);

    if (livingTargets.length > 0) {
      const randomTarget = livingTargets[Math.floor(Math.random() * livingTargets.length)];
      this.battleActions.addLogMessage(`${actor.name} (AI) targets ${randomTarget.name}.`);
      // ActionExecutionService will use its own battleActions instance to log and update HP
      this.actionExecutionService.performAttackLogic(actor, randomTarget);
    } else {
      this.battleActions.addLogMessage(`${actor.name} (AI) has no living targets.`);
    }
  }
}

    