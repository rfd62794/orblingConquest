
import type { Orbling, BattleStateReturnType } from "./battleState";
import { addLogMessageUtil, updateOrblingHPInPartyUtil, getOrblingWithLatestStatsUtil } from "./battleUtils";
import { PLAYER_ACTION_DELAY, ENEMY_ACTION_DELAY } from "@/data/battleConstants";

export const performPlayerAttackLogic = (
  attacker: Orbling,
  target: Orbling,
  battleState: BattleStateReturnType,
  advanceTurnFunc: () => void,
  checkGameOverFunc: () => boolean
) => {
  const {
    setBattleLog,
    playerParty, enemyParty,
    setPlayerParty, setEnemyParty,
    setIsTargeting, setShowActionButtons, setSelectedTarget,
    playerActionTimeoutRef,
    isHandlingActionDelayRef
  } = battleState;

  const currentAttackerStats = getOrblingWithLatestStatsUtil(attacker, playerParty, enemyParty);
  if (!currentAttackerStats || currentAttackerStats.currentHp <= 0) {
    addLogMessageUtil(`${attacker.name} is defeated and cannot attack.`, setBattleLog);
    if (!checkGameOverFunc()) advanceTurnFunc();
    return;
  }
  const currentTargetStats = getOrblingWithLatestStatsUtil(target, playerParty, enemyParty);
   if (!currentTargetStats) {
    addLogMessageUtil(`Target ${target.name} not found.`, setBattleLog);
    if (!checkGameOverFunc()) advanceTurnFunc();
    return;
  }

  const damage = Math.max(1, currentAttackerStats.atk - currentTargetStats.def);
  addLogMessageUtil(`${currentAttackerStats.name} attacks ${currentTargetStats.name} for ${damage} damage!`, setBattleLog);
  updateOrblingHPInPartyUtil(currentTargetStats.id, damage, currentTargetStats.isPlayer, setPlayerParty, setEnemyParty, setBattleLog);

  setIsTargeting(false);
  setShowActionButtons(false);
  setSelectedTarget(null);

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
  battleState: BattleStateReturnType,
  advanceTurnFunc: () => void,
  checkGameOverFunc: () => boolean
) => {
  const {
    playerParty, enemyParty,
    setPlayerParty, setEnemyParty,
    setBattleLog,
    enemyActionTimeoutRef,
    isHandlingActionDelayRef
  } = battleState;

  const currentEnemyStats = getOrblingWithLatestStatsUtil(enemy, playerParty, enemyParty);
  if (!currentEnemyStats || currentEnemyStats.currentHp <= 0) {
    addLogMessageUtil(`${enemy.name} is defeated or unavailable.`, setBattleLog);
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

  addLogMessageUtil(`${currentEnemyStats.name} attacks ${randomTarget.name} for ${damage} damage!`, setBattleLog);
  updateOrblingHPInPartyUtil(randomTarget.id, damage, true, setPlayerParty, setEnemyParty, setBattleLog);

  if (checkGameOverFunc()) return;

  isHandlingActionDelayRef.current = true;
  if (enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);
  enemyActionTimeoutRef.current = setTimeout(() => {
    isHandlingActionDelayRef.current = false;
    advanceTurnFunc();
  }, ENEMY_ACTION_DELAY);
};
