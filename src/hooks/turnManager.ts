
"use client";

import type { Orbling, useBattleStateStore } from "@/services/BattleStateService";
import { getOrblingWithLatestStatsUtil } from "./battleUtils";

interface TurnManagerContext {
  getState: () => ReturnType<typeof useBattleStateStore>;
  actions: Pick<ReturnType<typeof useBattleStateStore>, 'addLogMessage' | 'setTurnQueue' | 'setCurrentTurnIndex' | 'setRoundCount'>;
  currentActorForDisplayRef: React.MutableRefObject<Orbling | null>;
  isHandlingActionDelayRef: React.MutableRefObject<boolean>;
  clearAllActionTimeouts: () => void; // from useBattleLogic
  loggedTurnStartKeyRef: React.MutableRefObject<string | null>; // from useBattleLogic
  gameOverRef: React.RefObject<"player_win" | "enemy_win" | null>; // from useBattleLogic
  checkAndHandleGameOverFunc: () => boolean; // from useBattleLogic
}


export const advanceToNextActorLogic = (
  context: TurnManagerContext
) => {
  const {
    getState, actions,
    currentActorForDisplayRef, isHandlingActionDelayRef,
    clearAllActionTimeouts, loggedTurnStartKeyRef,
    gameOverRef, checkAndHandleGameOverFunc
  } = context;

  const currentBattleState = getState();
  const { playerParty, enemyParty, turnQueue, currentTurnIndex, roundCount: currentGlobalRoundCount } = currentBattleState;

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
    if (gameOverRef.current) return; // Already handled
    if (!checkAndHandleGameOverFunc()) { // Check again if something changed
      actions.addLogMessage("No living Orblings to continue the battle.");
    }
    return;
  }

  let newTurnIndex = currentTurnIndex;
  let newRoundCount = currentGlobalRoundCount;

  if (newTurnIndex === -1 || newTurnIndex >= currentValidQueue.length - 1) {
    newTurnIndex = 0;
    const previousRoundForLog = newRoundCount; // Capture before incrementing
    newRoundCount = previousRoundForLog + 1;

    // Log "Round X begins!" only if the round number is actually changing
    if (newRoundCount > previousRoundForLog) {
       const roundStartLogKey = `round-${newRoundCount}`;
       if (loggedTurnStartKeyRef.current !== roundStartLogKey) { // Prevent re-logging same round start
         actions.addLogMessage(`Round ${newRoundCount} begins!`);
         loggedTurnStartKeyRef.current = roundStartLogKey;
       }
    }
    actions.setRoundCount(newRoundCount);


    currentValidQueue = [...playerParty, ...enemyParty]
      .filter(o => o.currentHp > 0)
      .sort((a, b) => b.spd - a.spd);

    if (currentValidQueue.length === 0) {
      if (gameOverRef.current) return;
      if (!checkAndHandleGameOverFunc()) {
        actions.addLogMessage("No living Orblings to start new round.");
      }
      return;
    }
    actions.setTurnQueue(currentValidQueue);
  } else {
    newTurnIndex = newTurnIndex + 1;
  }

  actions.setCurrentTurnIndex(newTurnIndex);

  const nextActor = getOrblingWithLatestStatsUtil(currentValidQueue[newTurnIndex], playerParty, enemyParty);
  currentActorForDisplayRef.current = nextActor || null;
};
