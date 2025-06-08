
"use client";

import type { Orbling, BattleStateReturnType } from "./battleState";
import { getOrblingWithLatestStatsUtil, addLogMessageUtil } from "./battleUtils";

export const advanceToNextActorLogic = (
  battleState: BattleStateReturnType,
  // Removed gameDataContext as it's not directly used here for its primary functions
  // checkAndHandleGameOverFunc is passed directly now
  checkAndHandleGameOverFunc: () => boolean
) => {
  const {
    turnQueue, setTurnQueue,
    currentTurnIndex, setCurrentTurnIndex,
    roundCount, setRoundCount,
    playerParty, enemyParty,
    currentActorForDisplayRef,
    // isProcessingTurnRef, // No longer setting this to false here
    isHandlingActionDelayRef,
    clearAllActionTimeouts,
    setBattleLog
  } = battleState;

  clearAllActionTimeouts(); // Clear any pending post-action delays
  isHandlingActionDelayRef.current = false; // Reset this flag

  if (checkAndHandleGameOverFunc()) {
    // isProcessingTurnRef.current = false; // Game over handles this in useBattleLogic
    return;
  }

  // Get the current queue of living Orblings
  let currentValidQueue = [...turnQueue].filter(o => {
    const latestStats = getOrblingWithLatestStatsUtil(o, playerParty, enemyParty);
    return (latestStats?.currentHp ?? 0) > 0;
  });

  // If no one is left in the valid queue after filtering (should be caught by gameOver, but as a safeguard)
  if (currentValidQueue.length === 0) {
    if (!checkAndHandleGameOverFunc()) { // This will likely set gameOver
      addLogMessageUtil("No living Orblings to continue the battle.", setBattleLog);
    }
    // isProcessingTurnRef.current = false; // Game over handles this
    return;
  }

  let newTurnIndex = currentTurnIndex;

  // Check if it's time for a new round
  if (newTurnIndex === -1 || newTurnIndex >= currentValidQueue.length - 1) {
    newTurnIndex = 0;
    setRoundCount(prev => {
      const newActualRound = prev + 1;
      // Only log if not the absolute first setup (round 0 leading to round 1)
      if (prev > 0 || (prev === 0 && turnQueue.length > 0 && playerParty.length > 0)) {
         addLogMessageUtil(`Round ${newActualRound} begins!`, setBattleLog);
      }
      return newActualRound;
    });

    // Re-sort the queue by speed for the new round, using only living Orblings
    currentValidQueue = [...playerParty, ...enemyParty]
      .filter(o => o.currentHp > 0)
      .sort((a, b) => b.spd - a.spd);

    if (currentValidQueue.length === 0) { // All defeated during resort/filtering
        if (!checkAndHandleGameOverFunc()) { // This will likely set gameOver
             addLogMessageUtil("No living Orblings to start new round.", setBattleLog);
        }
        // isProcessingTurnRef.current = false; // Game over handles this
        return;
    }
    setTurnQueue(currentValidQueue); // Update with potentially re-sorted and re-filtered queue
  } else {
    newTurnIndex = newTurnIndex + 1;
    // No need to setTurnQueue if only index changes within existing valid queue
  }

  setCurrentTurnIndex(newTurnIndex);

  const nextActor = getOrblingWithLatestStatsUtil(currentValidQueue[newTurnIndex], playerParty, enemyParty);
  currentActorForDisplayRef.current = nextActor || null; // Update the ref for the main useEffect

  // IMPORTANT: isProcessingTurnRef.current = false; is REMOVED from here.
  // The main useEffect in useBattleLogic will decide when to release the lock
  // based on the nature of the NEW currentActorForDisplayRef.current.
};
