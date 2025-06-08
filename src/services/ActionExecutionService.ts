
// src/services/ActionExecutionService.ts
import type { Orbling, BattleState, BattleStateActions } from './BattleStateService';
import { getOrblingWithLatestStatsUtil } from '@/lib/battleUtils';

export class ActionExecutionService {
  private getBattleState: () => BattleState;
  private battleActions: BattleStateActions;

  constructor(getBattleState: () => BattleState, battleActions: BattleStateActions) {
    this.getBattleState = getBattleState;
    this.battleActions = battleActions;
  }

  performAttackLogic(attackerInput: Orbling, targetInput: Orbling): void {
    const { playerParty, enemyParty } = this.getBattleState(); // Use the passed getter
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

    const damage = Math.max(1, attacker.atk - target.def);
    this.battleActions.addLogMessage(`${attacker.name} attacks ${target.name} for ${damage} damage!`);
    this.battleActions.updateOrblingHpInParty(target.id, damage, target.isPlayer);
  }
}
