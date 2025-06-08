
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import type { Orbling, BattleOutcome, BattleStateReturnType } from "./battleState";
import { useBattleState } from "./battleState";
import { addLogMessageUtil, getOrblingWithLatestStatsUtil } from "./battleUtils";
import { advanceToNextActorLogic } from "./turnManager";
import { performPlayerAttackLogic, performEnemyActionLogic } from "./actionExecutor";
import { initializeBattleLogic, checkAndHandleGameOverLogic, handleBattleOutcomeLogic } from "./battleLifecycle";
import { AUTO_BATTLE_ACTION_DELAY } from "@/data/battleConstants";

export type { Orbling, BattleOutcome };

export function useBattleLogic() {
  const gameDataContext = useGameData();
  const { gameData, updateOrblingName: updateContextOrblingName, isGameLoaded } = gameDataContext;
  const { playerOrblings: contextPlayerOrblings } = gameData;
  const { toast } = useToast();

  const battleState = useBattleState();
  const {
    playerParty, enemyParty, battleLog, turnQueue, currentTurnIndex, roundCount,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled,

    // Refs from battleState
    currentActorForDisplayRef, isProcessingTurnRef, isHandlingActionDelayRef,
    isAutoProcessingCurrentActorRef, initialBattleSetupDoneRef, initialPlayerPartyIdsRef,
    isAutoBattleEnabledRef, gameOverRef, loggedTurnStartKeyRef,

    // Timeout clear function from battleState
    clearAllActionTimeouts,
  } = battleState;

  // Effect to keep gameOverRef synced with gameOver state
  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]); // Removed gameOverRef from deps as it's a ref

  // Memoized callback for adding log messages
  const addLogMessage = useCallback((message: string) => {
    addLogMessageUtil(message, battleState.setBattleLog);
  }, [battleState.setBattleLog]);

  // Memoized callback for checking game over state
  const checkGameOver = useCallback(() => {
    return checkAndHandleGameOverLogic(battleState, gameDataContext);
  }, [battleState, gameDataContext]);

  // Memoized callback for advancing turns
  const advanceTurn = useCallback(() => {
    advanceToNextActorLogic(battleState, checkGameOver);
  }, [battleState, checkGameOver]);


  const performAttack = useCallback((attacker: Orbling, target: Orbling) => {
    performPlayerAttackLogic(attacker, target, battleState, advanceTurn, checkGameOver);
  }, [battleState, advanceTurn, checkGameOver]);

  const performEnemyTurn = useCallback((enemy: Orbling) => {
    performEnemyActionLogic(enemy, battleState, advanceTurn, checkGameOver);
  }, [battleState, advanceTurn, checkGameOver]);


  const initiateAutoBattleAction = useCallback((actor: Orbling) => {
    if (gameOverRef.current || actor.currentHp <= 0 || !actor.isPlayer || !isAutoBattleEnabledRef.current) {
      if (isAutoProcessingCurrentActorRef.current) isAutoProcessingCurrentActorRef.current = false;
      if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
        advanceTurn();
      }
      return;
    }
    addLogMessage(`Auto-Battle: ${actor.name} taking action...`);
    const livingEnemies = battleState.enemyParty.filter(o => o.currentHp > 0);
    if (livingEnemies.length === 0) {
      addLogMessage("Auto-Battle: No living enemies to target.");
      if (isAutoProcessingCurrentActorRef.current) isAutoProcessingCurrentActorRef.current = false;
      if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
        advanceTurn();
      }
      return;
    }
    const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];

    clearAllActionTimeouts();
    isAutoProcessingCurrentActorRef.current = true;

    battleState.autoBattleActionTimeoutRef.current = setTimeout(() => {
      isAutoProcessingCurrentActorRef.current = false;
      const currentActorForAction = getOrblingWithLatestStatsUtil(actor, battleState.playerParty, battleState.enemyParty);
      const currentTargetForAction = getOrblingWithLatestStatsUtil(randomEnemyTarget, battleState.playerParty, battleState.enemyParty);

      if (currentActorForAction?.currentHp > 0 && currentTargetForAction?.currentHp > 0 && isAutoBattleEnabledRef.current && !gameOverRef.current) {
        performAttack(currentActorForAction, currentTargetForAction);
      } else {
        addLogMessage(`Auto-battle for ${actor.name} aborted.`);
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
          advanceTurn();
        }
      }
    }, AUTO_BATTLE_ACTION_DELAY);
  }, [battleState.enemyParty, battleState.playerParty, performAttack, advanceTurn, checkGameOver, addLogMessage, clearAllActionTimeouts, battleState.autoBattleActionTimeoutRef]);


  const initializeBattleWrapper = useCallback(() => {
    clearAllActionTimeouts();
    isProcessingTurnRef.current = false;
    isHandlingActionDelayRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    initialBattleSetupDoneRef.current = false;
    loggedTurnStartKeyRef.current = null;
    battleState.setIsAutoBattleEnabled(false); // Ensure state is also set
    isAutoBattleEnabledRef.current = false;

    const success = initializeBattleLogic(battleState, gameDataContext, toast);
    if (success) {
      initialBattleSetupDoneRef.current = true;
      setTimeout(() => {
        if (!gameOverRef.current) { // Check ref here
          if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
            isProcessingTurnRef.current = true;
            advanceTurn();
          }
        } else {
          if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
        }
      }, 0);
    } else {
      initialBattleSetupDoneRef.current = true; // Still mark as done to prevent re-init
      isProcessingTurnRef.current = false; // Ensure lock is released if init failed
    }
    return success;
  }, [battleState, gameDataContext, toast, advanceTurn, clearAllActionTimeouts]);


  // Synchronize Orbling names from GameDataContext with battle state
  useEffect(() => {
    if (!isGameLoaded || !initialBattleSetupDoneRef.current || !battleState.playerParty.length) {
      return;
    }

    let namesActuallyChanged = false;
    const updatedPlayerParty = battleState.playerParty.map(battleOrbling => {
      const contextOrbling = contextPlayerOrblings.find(co => co.id === battleOrbling.id);
      if (contextOrbling && battleOrbling.name !== contextOrbling.name) {
        namesActuallyChanged = true;
        return { ...battleOrbling, name: contextOrbling.name };
      }
      return battleOrbling;
    });

    if (namesActuallyChanged) {
      battleState.setPlayerParty(updatedPlayerParty);

      battleState.setTurnQueue(prevQ => {
        let turnQueueChanged = false;
        const newQ = prevQ.map(qo => {
          if (qo.isPlayer) {
            const updatedPlayer = updatedPlayerParty.find(p => p.id === qo.id);
            if (updatedPlayer && qo.name !== updatedPlayer.name) {
              turnQueueChanged = true;
              return { ...qo, name: updatedPlayer.name };
            }
          }
          return qo;
        });
        return turnQueueChanged ? newQ : prevQ;
      });

      if (currentActorForDisplayRef.current?.isPlayer) {
        const updatedActor = updatedPlayerParty.find(p => p.id === currentActorForDisplayRef.current?.id);
        if (updatedActor && currentActorForDisplayRef.current.name !== updatedActor.name) {
          currentActorForDisplayRef.current = { ...currentActorForDisplayRef.current, name: updatedActor.name };
        }
      }
      if (activePlayerOrbling?.isPlayer) {
        const updatedActive = updatedPlayerParty.find(p => p.id === activePlayerOrbling.id);
        if (updatedActive && activePlayerOrbling.name !== updatedActive.name) {
          battleState.setActivePlayerOrbling(prev => prev ? { ...prev, name: updatedActive.name } : null);
        }
      }
    }
  }, [
    contextPlayerOrblings,
    isGameLoaded,
    battleState.playerParty, // Monitor the battle state's playerParty
    activePlayerOrbling, // State variable
    battleState.setPlayerParty,
    battleState.setTurnQueue,
    battleState.setActivePlayerOrbling,
    initialBattleSetupDoneRef, // Ref value won't trigger effect, but good to gate logic
    currentActorForDisplayRef // Ref value won't trigger effect
  ]);


  // Game Over Outcome Processing
  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current && !battleOutcome) { // battleOutcome also from battleState
      handleBattleOutcomeLogic(battleState, gameDataContext);
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      clearAllActionTimeouts();
    }
  }, [gameOver, battleOutcome, battleState, gameDataContext, clearAllActionTimeouts]);


  // This effect handles the core turn progression and action decisions
  useEffect(() => {
    if (gameOver) { // gameOver from battleState
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    if (!isGameLoaded || !initialBattleSetupDoneRef.current) return;
    if (isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) return;

    // Derive actor directly from current state dependencies for turnKey generation
    const actorFromQueue = (currentTurnIndex >=0 && currentTurnIndex < turnQueue.length) ? turnQueue[currentTurnIndex] : null;
    const actorForProcessing = actorFromQueue ? getOrblingWithLatestStatsUtil(actorFromQueue, playerParty, enemyParty) : null;

    if (!actorForProcessing || actorForProcessing.currentHp <= 0) {
      if (!checkGameOver()) {
        if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current) {
          isProcessingTurnRef.current = true;
          advanceTurn();
        }
      } else {
        if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      }
      return;
    }

    // If we've reached here, we have a valid actor to process.
    // Ensure the processing lock is acquired if not already.
    if (!isProcessingTurnRef.current) isProcessingTurnRef.current = true;
    
    // Update activePlayerOrbling for UI, based on the derived actorForProcessing
    battleState.setActivePlayerOrbling(actorForProcessing.isPlayer ? actorForProcessing : null);
    
    const turnKey = `${roundCount}-${actorForProcessing.id}`;
    if (loggedTurnStartKeyRef.current !== turnKey) {
      if (actorForProcessing.isPlayer) {
        addLogMessage(`It's ${actorForProcessing.name}'s turn. Select an action.`);
      } else {
        addLogMessage(`It's enemy ${actorForProcessing.name}'s turn.`);
      }
      loggedTurnStartKeyRef.current = turnKey;
    }

    if (actorForProcessing.isPlayer) {
      if (isAutoBattleEnabledRef.current) {
        // isProcessingTurnRef is already true
        initiateAutoBattleAction(actorForProcessing);
      } else {
        battleState.setShowActionButtons(true);
        battleState.setIsTargeting(false);
        if (isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Release lock for manual input
      }
    } else { // Enemy turn
      // isProcessingTurnRef is already true
      performEnemyTurn(actorForProcessing);
    }
  }, [
    isGameLoaded, gameOver, currentTurnIndex, turnQueue, playerParty, enemyParty, roundCount,
    battleState.setActivePlayerOrbling, battleState.setShowActionButtons, battleState.setIsTargeting,
    advanceTurn, initiateAutoBattleAction, performEnemyTurn, checkGameOver, addLogMessage,
    // Refs are accessed inside: initialBattleSetupDoneRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef,
    // loggedTurnStartKeyRef, isAutoBattleEnabledRef, isProcessingTurnRef
  ]);


  // Effect for Auto-Battle Side Effects (UI changes, initiating actions when toggled)
  useEffect(() => {
    isAutoBattleEnabledRef.current = isAutoBattleEnabled; // Sync ref with state

    // Log only if not part of initial setup where message might be redundant
    if (initialBattleSetupDoneRef.current) {
        addLogMessage(`Auto-Battle ${isAutoBattleEnabled ? 'Enabled' : 'Disabled'}.`);
    }
    
    const actor = currentActorForDisplayRef.current; // Still use the ref for the *current* actor

    if (isAutoBattleEnabled) {
      battleState.setShowActionButtons(false);
      battleState.setIsTargeting(false);
      battleState.setSelectedTarget(null);
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          isProcessingTurnRef.current = true; // Acquire lock before auto-action
          initiateAutoBattleAction(actor);
        }
      }
    } else { // Auto-battle turned OFF
      if (isAutoProcessingCurrentActorRef.current) { // If an auto-action was pending
        clearAllActionTimeouts();
        isAutoProcessingCurrentActorRef.current = false;
        // If we were processing, and it was a player's turn, we might need to give control back
        if (isProcessingTurnRef.current && actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
             isProcessingTurnRef.current = false; // Release lock
        }
      }
      // Ensure UI is set for manual control if it's a player's turn
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        battleState.setShowActionButtons(true);
        battleState.setActivePlayerOrbling(actor); // Ensure active orbling is set for UI
        battleState.setIsTargeting(false);
        // If a general processing lock was on but no specific auto/delay lock, release it
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
            isProcessingTurnRef.current = false;
        }
      }
    }
  }, [isAutoBattleEnabled, addLogMessage, battleState.setShowActionButtons, battleState.setIsTargeting, battleState.setSelectedTarget, battleState.setActivePlayerOrbling, initiateAutoBattleAction, clearAllActionTimeouts]);


  // --- UI Interaction Callbacks ---
  const onAttackClick = useCallback(() => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isAutoBattleEnabledRef.current) return;
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      addLogMessage("Battle system is busy. Please wait."); return;
    }
    isProcessingTurnRef.current = true; // Acquire lock for player targeting action
    battleState.setIsTargeting(true);
    battleState.setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  }, [activePlayerOrbling, isTargeting, addLogMessage, battleState.setIsTargeting, battleState.setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabledRef.current) {
      if (isTargeting && !isAutoBattleEnabledRef.current) {
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Release lock if targeting is aborted
         battleState.setShowActionButtons(true);
         battleState.setIsTargeting(false);
      }
      return;
    }
    // Lock should have been acquired by onAttackClick
    if (!isProcessingTurnRef.current && !isAutoBattleEnabledRef.current) {
      addLogMessage("Target selection error: Not ready for action."); return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!");
      isProcessingTurnRef.current = false; // Release lock
      battleState.setIsTargeting(false);
      battleState.setShowActionButtons(true);
      return;
    }
    battleState.setSelectedTarget(target);
    performAttack(activePlayerOrbling, target); // performAttack will handle its own delays and then advanceTurn
  }, [activePlayerOrbling, isTargeting, performAttack, addLogMessage, battleState.setSelectedTarget, battleState.setIsTargeting, battleState.setShowActionButtons]);

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName);
  }, [updateContextOrblingName]);

  const currentActorForUI = useMemo(() => {
    if (!initialBattleSetupDoneRef.current || !turnQueue || currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
      return null;
    }
    const actorFromQueue = turnQueue[currentTurnIndex];
    if (!actorFromQueue) return null;
    // Use party states directly for the most up-to-date info for UI
    return getOrblingWithLatestStatsUtil(actorFromQueue, playerParty, enemyParty) || null;
  }, [turnQueue, currentTurnIndex, playerParty, enemyParty]); // Removed initialBattleSetupDoneRef from deps

  // Combined boolean for UI disable states
  const anyProcessingLockActive = isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current;
  const isBattleFullyLoadedAndActive = isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null);


  return {
    playerParty, enemyParty, battleLog, turnQueue,
    activePlayerOrbling, selectedTarget, isTargeting,
    gameOver, battleOutcome, showActionButtons, roundCount,
    initializeBattle: initializeBattleWrapper,
    onAttackClick, onTargetSelect,
    currentActorForDisplay: currentActorForUI,
    updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isBattleFullyLoadedAndActive,
    isAutoBattleEnabled,
    toggleAutoBattle: battleState.setIsAutoBattleEnabled, // Pass the state setter directly
    isProcessingTurn: anyProcessingLockActive,
  };
}
