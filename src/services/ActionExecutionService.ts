
// src/services/ActionExecutionService.ts
import type { Orbling, BattleState, BattleStateActions, useBattleStateStore } from './BattleStateService';
import { getOrblingWithLatestStatsUtil } from '@/lib/battleUtils';

export class ActionExecutionService {
  private getBattleState: () => BattleState;
  private battleActions: ReturnType<typeof useBattleStateStore>; // Expecting the full store instance

  constructor(getBattleState: () => BattleState, battleActions: ReturnType<typeof useBattleStateStore>) {
    this.getBattleState = getBattleState;
    this.battleActions = battleActions; // This is the store instance
  }

  performAttackLogic(attackerInput: Orbling, targetInput: Orbling): void {
    const { playerParty, enemyParty } = this.getBattleState();
    const attacker = getOrblingWithLatestStatsUtil(attackerInput, playerParty, enemyParty);
    const target = getOrblingWithLatestStatsUtil(targetInput, playerParty, enemyParty);

    if (!attacker || attacker.currentHp <= 0) {
      this.battleActions.addLogMessage(`${attackerInput.name} is defeated and cannot attack.`);
      return;
    }
    if (!target) {
      this.battleActions.addLogMessage(`Target ${targetInput.name} not found or invalid for attack.`);
      return;
    }
     if (target.currentHp <= 0) {
      this.battleActions.addLogMessage(`${target.name} is already defeated.`);
      return;
    }

    // Simple damage calculation (ATK - DEF)
    const damage = Math.max(1, attacker.atk - target.def); // Ensure at least 1 damage
    this.battleActions.addLogMessage(`${attacker.name} attacks ${target.name} for ${damage} damage!`);
    
    // updateOrblingHpInParty returns true if the target was defeated
    const targetDefeated = this.battleActions.updateOrblingHpInParty(target.id, damage, target.isPlayer);
    
    // Note: Game over checks are handled by BattleFlowService after an action.
  }
}

    