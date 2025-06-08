
"use client";

import type { Orbling, BattleStateReturnType } from "./battleState";
import { getOrblingWithLatestStatsUtil, addLogMessageUtil } from "./battleUtils";

export const advanceToNextActorLogic = (
  battleState: BattleStateReturnType,
  checkAndHandleGameOverFunc: () => boolean,
  gameOverRef: React.RefObject<"player_win" | "enemy_win" | null> // Added gameOverRef
) => {
  const {
    turnQueue, setTurnQueue,
    currentTurnIndex, setCurrentTurnIndex,
    roundCount, setRoundCount,
    playerParty, enemyParty,
    currentActorForDisplayRef,
    isHandlingActionDelayRef,
    clearAllActionTimeouts,
    setBattleLog,
    loggedTurnStartKeyRef // Access loggedTurnStartKeyRef from battleState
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
    // Check gameOverRef again before trying to set game over or log "No living Orblings"
    if (gameOverRef.current) {
        return; 
    }
    if (!checkAndHandleGameOverFunc()) { 
      addLogMessageUtil("No living Orblings to continue the battle.", setBattleLog);
    }
    return;
  }

  let newTurnIndex = currentTurnIndex;

  if (newTurnIndex === -1 || newTurnIndex >= currentValidQueue.length - 1) {
    newTurnIndex = 0;
    setRoundCount(prev => {
      const newActualRound = prev + 1;
      // Log "Round X begins!" only if not the very first setup (initial round 0 to 1)
      // or if already past round 1.
      if (newActualRound > 0 && (prev > 0 || (prev === 0 && turnQueue.length > 0 && playerParty.length > 0))) {
        const roundStartKey = `round-${newActualRound}`;
        if (loggedTurnStartKeyRef.current !== roundStartKey) {
          addLogMessageUtil(`Round ${newActualRound} begins!`, setBattleLog);
          loggedTurnStartKeyRef.current = roundStartKey; // Mark round start as logged
        }
      }
      return newActualRound;
    });

    currentValidQueue = [...playerParty, ...enemyParty]
      .filter(o => o.currentHp > 0)
      .sort((a, b) => b.spd - a.spd);

    if (currentValidQueue.length === 0) { 
        if (gameOverRef.current) {
            return;
        }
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
  
  // The main useEffect in useBattleLogic will handle releasing isProcessingTurnRef if necessary
};
