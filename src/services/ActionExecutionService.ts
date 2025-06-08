
// src/services/ActionExecutionService.ts
import type { Orbling, BattleState, BattleStateActions } from './BattleStateService';
import { getOrblingWithLatestStatsUtil } from '@/lib/battleUtils';

export class ActionExecutionService {
  private storeActions: BattleStateActions;
  private getState: () => BattleState;

  constructor(store: { getState: () => BattleState, setState: any } & BattleStateActions) {
    this.storeActions = store;
    this.getState = store.getState;
  }

  performAttackLogic(attackerInput: Orbling, targetInput: Orbling): void {
    const { playerParty, enemyParty } = this.getState();
    const attacker = getOrblingWithLatestStatsUtil(attackerInput, playerParty, enemyParty);
    const target = getOrblingWithLatestStatsUtil(targetInput, playerParty, enemyParty);

    if (!attacker || attacker.currentHp <= 0) {
      this.storeActions.addLogMessage(`${attackerInput.name} is defeated and cannot attack.`);
      return;
    }
    if (!target) {
      this.storeActions.addLogMessage(`Target ${targetInput.name} not found or invalid for attack.`);
      return;
    }
     if (target.currentHp <= 0) {
      this.storeActions.addLogMessage(`${target.name} is already defeated.`);
      return;
    }

    // Simple damage calculation: attacker ATK vs target DEF
    // Ensure damage is at least 1 if the attack hits and target is not immune
    const damage = Math.max(1, attacker.atk - target.def);

    this.storeActions.addLogMessage(`${attacker.name} attacks ${target.name} for ${damage} damage!`);
    
    const targetDefeated = this.storeActions.updateOrblingHpInParty(target.id, damage, target.isPlayer);
    
    // Note: Turn advancement is NOT handled here. It's the orchestrator's (useBattleLogic) responsibility.
    // Game over check will be triggered by BattleFlowService after turn advancement.
  }
}
