
"use client";

import type { Orbling, BattleStateReturnType } from "./battleState";
import { getOrblingWithLatestStatsUtil, addLogMessageUtil } from "./battleUtils";

export const advanceToNextActorLogic = (
  battleState: BattleStateReturnType,
  checkAndHandleGameOverFunc: () => boolean,
  gameOverRef: React.RefObject<"player_win" | "enemy_win" | null>
) => {
  const {
    turnQueue, setTurnQueue,
    currentTurnIndex, setCurrentTurnIndex,
    roundCount, setRoundCount, // roundCount is used to get the current value before incrementing
    playerParty, enemyParty,
    currentActorForDisplayRef,
    isHandlingActionDelayRef,
    clearAllActionTimeouts,
    setBattleLog,
    loggedTurnStartKeyRef
  } = battleState;

  // If game over is already determined (e.g., by initialization), exit early.
  if (gameOverRef.current) {
    clearAllActionTimeouts();
    isHandlingActionDelayRef.current = false;
    return;
  }

  clearAllActionTimeouts();
  isHandlingActionDelayRef.current = false;

  if (checkAndHandleGameOverFunc()) {
    return;
  }

  let currentValidQueue = [...turnQueue].filter(o => {
    const latestStats = getOrblingWithLatestStatsUtil(o, playerParty, enemyParty);
    return (latestStats?.currentHp ?? 0) > 0;
  });

  if (currentValidQueue.length === 0) {
    if (gameOverRef.current) return;
    if (!checkAndHandleGameOverFunc()) {
      addLogMessageUtil("No living Orblings to continue the battle.", setBattleLog);
    }
    return;
  }

  let newTurnIndex = currentTurnIndex;
  const currentRoundCountBeforeUpdate = roundCount; // Capture roundCount before potential update

  if (newTurnIndex === -1 || newTurnIndex >= currentValidQueue.length - 1) {
    newTurnIndex = 0;
    const newActualRound = currentRoundCountBeforeUpdate + 1;

    // Log "Round X begins!" only if the round number is actually changing
    // and it's not the very first implicit setup from 0 to 1 before any real turns.
    if (newActualRound > currentRoundCountBeforeUpdate && currentRoundCountBeforeUpdate > 0) {
       const roundStartLogKey = `round-${newActualRound}`;
       // This check with loggedTurnStartKeyRef might still be useful to prevent duplicate logs
       // if advanceToNextActorLogic is somehow called multiple times in the same state.
       // However, the primary guard is newActualRound > currentRoundCountBeforeUpdate.
       if (loggedTurnStartKeyRef.current !== roundStartLogKey) {
         addLogMessageUtil(`Round ${newActualRound} begins!`, setBattleLog);
         loggedTurnStartKeyRef.current = roundStartLogKey;
       }
    }
    setRoundCount(newActualRound);


    currentValidQueue = [...playerParty, ...enemyParty]
      .filter(o => o.currentHp > 0)
      .sort((a, b) => b.spd - a.spd);

    if (currentValidQueue.length === 0) {
      if (gameOverRef.current) return;
      if (!checkAndHandleGameOverFunc()) {
        addLogMessageUtil("No living Orblings to start new round.", setBattleLog);
      }
      return;
    }
    setTurnQueue(currentValidQueue);
  } else {
    newTurnIndex = newTurnIndex + 1;
  }

  setCurrentTurnIndex(newTurnIndex);

  const nextActor = getOrblingWithLatestStatsUtil(currentValidQueue[newTurnIndex], playerParty, enemyParty);
  currentActorForDisplayRef.current = nextActor || null;
};
