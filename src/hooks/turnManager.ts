
import type { Orbling, BattleStateReturnType } from "./battleState";
import { getOrblingWithLatestStatsUtil, addLogMessageUtil } from "./battleUtils";

export const advanceToNextActorLogic = (
  battleState: BattleStateReturnType,
  checkAndHandleGameOverFunc: () => boolean
) => {
  const {
    turnQueue, setTurnQueue,
    currentTurnIndex, setCurrentTurnIndex,
    roundCount, setRoundCount, // roundCount is used indirectly for logging
    playerParty, enemyParty,
    currentActorForDisplayRef,
    isProcessingTurnRef,
    isHandlingActionDelayRef,
    clearAllActionTimeouts,
    setBattleLog
  } = battleState;

  clearAllActionTimeouts();
  isHandlingActionDelayRef.current = false;

  if (checkAndHandleGameOverFunc()) {
    isProcessingTurnRef.current = false;
    return;
  }

  let currentValidQueue = [...turnQueue].filter(o => {
    const latestStats = getOrblingWithLatestStatsUtil(o, playerParty, enemyParty);
    return (latestStats?.currentHp ?? 0) > 0;
  });

  if (currentValidQueue.length === 0) {
    if (!checkAndHandleGameOverFunc()) {
      addLogMessageUtil("No living Orblings. Game should be over.", setBattleLog);
    }
    isProcessingTurnRef.current = false;
    return;
  }
  
  let newTurnIndex = currentTurnIndex;
  
  if (newTurnIndex === -1 || newTurnIndex >= currentValidQueue.length - 1) { // Time for a new round or first turn
    newTurnIndex = 0;
    setRoundCount(prev => {
      const newActualRound = prev +1; // This will make the first round effectively "Round 1" after first increment
      if(prev > 0 || (prev === 0 && turnQueue.length > 0)) { // Only log if not the absolute first setup (round 0)
        addLogMessageUtil(`Round ${newActualRound} begins!`, setBattleLog);
      }
      return newActualRound;
    });
    // Re-sort queue by speed for new round
    currentValidQueue = [...playerParty, ...enemyParty]
      .filter(o => o.currentHp > 0)
      .sort((a, b) => b.spd - a.spd);
      
    if (currentValidQueue.length === 0) { // Edge case: all defeated during resort/filtering
        if (!checkAndHandleGameOverFunc()) {
            addLogMessageUtil("No living Orblings after round reset. Game should be over.", setBattleLog);
        }
        isProcessingTurnRef.current = false;
        return;
    }
  } else {
    newTurnIndex = newTurnIndex + 1;
  }

  setTurnQueue(currentValidQueue); // Update with potentially filtered and sorted queue
  setCurrentTurnIndex(newTurnIndex);

  const nextActor = getOrblingWithLatestStatsUtil(currentValidQueue[newTurnIndex], playerParty, enemyParty);
  currentActorForDisplayRef.current = nextActor || null;

  isProcessingTurnRef.current = false; 
};
