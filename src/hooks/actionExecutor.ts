
import type { Orbling, useBattleStateStore } from "@/services/BattleStateService";
import { addLogMessageUtil, updateOrblingHPInPartyUtil, getOrblingWithLatestStatsUtil } from "./battleUtils";
import { PLAYER_ACTION_DELAY, ENEMY_ACTION_DELAY } from "@/data/battleConstants";

// Helper type for relevant parts of the store and local refs needed by actions
interface ActionContext {
  getState: () => ReturnType<typeof useBattleStateStore>;
  actions: Pick<ReturnType<typeof useBattleStateStore>, 'addLogMessage' | 'updateOrblingHpInParty' | 'setIsTargeting' | 'setShowActionButtons' | 'setSelectedTarget'>;
  playerActionTimeoutRef: React.MutableRefObject<NodeJS.Timeout | null>;
  enemyActionTimeoutRef: React.MutableRefObject<NodeJS.Timeout | null>;
  isHandlingActionDelayRef: React.MutableRefObject<boolean>;
  advanceTurnFunc: () => void;
  checkGameOverFunc: () => boolean;
}

export const performPlayerAttackLogic = (
  attacker: Orbling,
  target: Orbling,
  context: ActionContext
) => {
  const {
    getState, actions,
    playerActionTimeoutRef, isHandlingActionDelayRef,
    advanceTurnFunc, checkGameOverFunc
  } = context;

  const currentBattleState = getState();
  const { playerParty, enemyParty } = currentBattleState;

  const currentAttackerStats = getOrblingWithLatestStatsUtil(attacker, playerParty, enemyParty);
  if (!currentAttackerStats || currentAttackerStats.currentHp <= 0) {
    actions.addLogMessage(`${attacker.name} is defeated and cannot attack.`);
    if (!checkGameOverFunc()) advanceTurnFunc();
    return;
  }
  const currentTargetStats = getOrblingWithLatestStatsUtil(target, playerParty, enemyParty);
   if (!currentTargetStats) {
    actions.addLogMessage(`Target ${target.name} not found.`);
    if (!checkGameOverFunc()) advanceTurnFunc();
    return;
  }

  const damage = Math.max(1, currentAttackerStats.atk - currentTargetStats.def);
  actions.addLogMessage(`${currentAttackerStats.name} attacks ${currentTargetStats.name} for ${damage} damage!`);
  actions.updateOrblingHpInParty(currentTargetStats.id, damage, currentTargetStats.isPlayer);

  actions.setIsTargeting(false);
  actions.setShowActionButtons(false);
  actions.setSelectedTarget(null);

  if (checkGameOverFunc()) return;

  isHandlingActionDelayRef.current = true;
  if (playerActionTimeoutRef.current) clearTimeout(playerActionTimeoutRef.current);
  playerActionTimeoutRef.current = setTimeout(() => {
    isHandlingActionDelayRef.current = false;
    advanceTurnFunc();
  }, PLAYER_ACTION_DELAY);
};

export const performEnemyActionLogic = (
  enemy: Orbling,
  context: ActionContext
) => {
  const {
    getState, actions,
    enemyActionTimeoutRef, isHandlingActionDelayRef,
    advanceTurnFunc, checkGameOverFunc
  } = context;

  const currentBattleState = getState();
  const { playerParty, enemyParty } = currentBattleState;

  const currentEnemyStats = getOrblingWithLatestStatsUtil(enemy, playerParty, enemyParty);
  if (!currentEnemyStats || currentEnemyStats.currentHp <= 0) {
    actions.addLogMessage(`${enemy.name} is defeated or unavailable.`);
    if (!checkGameOverFunc()) advanceTurnFunc();
    return;
  }

  const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
  if (livingPlayerOrblings.length === 0) {
    if (!checkGameOverFunc()) { /* Game over likely handled */ }
    return;
  }

  const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
  const damage = Math.max(1, currentEnemyStats.atk - randomTarget.def);

  actions.addLogMessage(`${currentEnemyStats.name} attacks ${randomTarget.name} for ${damage} damage!`);
  actions.updateOrblingHpInParty(randomTarget.id, damage, true);

  if (checkGameOverFunc()) return;

  isHandlingActionDelayRef.current = true;
  if (enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);
  enemyActionTimeoutRef.current = setTimeout(() => {
    isHandlingActionDelayRef.current = false;
    advanceTurnFunc();
  }, ENEMY_ACTION_DELAY);
};
