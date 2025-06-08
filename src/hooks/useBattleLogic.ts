
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData, type PlayerOrbling as ContextPlayerOrbling, type LevelUpResult } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import type { Orbling, BattleOutcome } from "./battleState";
import { useBattleState } from "./battleState";
import { addLogMessageUtil, getOrblingWithLatestStatsUtil } from "./battleUtils";
import { advanceToNextActorLogic } from "./turnManager";
import { performPlayerAttackLogic, performEnemyActionLogic } from "./actionExecutor";
import { initializeBattleLogic, checkAndHandleGameOverLogic, handleBattleOutcomeLogic, mapContextOrblingToBattleOrblingUtil } from "./battleLifecycle";
import { AUTO_BATTLE_ACTION_DELAY, PLAYER_ACTION_DELAY, ENEMY_ACTION_DELAY } from "@/data/battleConstants";


export type { Orbling, BattleOutcome }; // Re-exporting for convenience if other parts of the app need them

export function useBattleLogic() {
  const gameDataContext = useGameData();
  const { gameData, updateOrblingName: updateContextOrblingName, isGameLoaded } = gameDataContext;
  const { playerOrblings: contextPlayerOrblings } = gameData; // For initial setup and name syncing
  const { toast } = useToast();

  const battleState = useBattleState();
  const {
    playerParty, setPlayerParty,
    enemyParty, setEnemyParty,
    battleLog, setBattleLog,
    turnQueue, setTurnQueue,
    currentTurnIndex, setCurrentTurnIndex,
    roundCount, setRoundCount,
    gameOver, setGameOver,
    battleOutcome, setBattleOutcome, // From useBattleState
    activePlayerOrbling, setActivePlayerOrbling,
    selectedTarget, setSelectedTarget,
    isTargeting, setIsTargeting,
    showActionButtons, setShowActionButtons,
    isAutoBattleEnabled, setIsAutoBattleEnabled,
    
    // Refs from useBattleState
    currentActorForDisplayRef,
    isProcessingTurnRef,
    isHandlingActionDelayRef,
    isAutoProcessingCurrentActorRef,
    initialBattleSetupDoneRef,
    initialPlayerPartyIdsRef,
    isAutoBattleEnabledRef,
    gameOverRef,

    playerActionTimeoutRef,
    enemyActionTimeoutRef,
    autoBattleActionTimeoutRef,
    clearAllActionTimeouts,
  } = battleState;


  // --- Callbacks with Dependencies ---
  const checkGameOver = useCallback(() => {
    return checkAndHandleGameOverLogic(battleState, gameDataContext);
  }, [battleState, gameDataContext]);

  const advanceTurn = useCallback(() => {
    // advanceToNextActorLogic now takes gameDataContext for checkGameOver,
    // which itself needs gameDataContext for awardBattleRewards etc.
    advanceToNextActorLogic(battleState, gameDataContext, checkGameOver);
  }, [battleState, gameDataContext, checkGameOver]);

  const performAttack = useCallback((attacker: Orbling, target: Orbling) => {
    performPlayerAttackLogic(attacker, target, battleState, advanceTurn, checkGameOver);
  }, [battleState, advanceTurn, checkGameOver]);

  const performEnemyTurn = useCallback((enemy: Orbling) => {
    performEnemyActionLogic(enemy, battleState, advanceTurn, checkGameOver);
  }, [battleState, advanceTurn, checkGameOver]);

  const initiateAutoBattleAction = useCallback((actor: Orbling) => {
    if (gameOverRef.current || actor.currentHp <= 0 || !actor.isPlayer || !isAutoBattleEnabledRef.current) {
      if (isAutoProcessingCurrentActorRef.current) isAutoProcessingCurrentActorRef.current = false;
      // If turn was locked for auto-battle but conditions failed, try to advance if no other delay active
      if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
         advanceTurn();
      }
      return;
    }
    addLogMessageUtil(`Auto-Battle: ${actor.name} taking action...`, setBattleLog);
    const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
    if (livingEnemies.length === 0) {
      addLogMessageUtil("Auto-Battle: No living enemies to target.",setBattleLog);
      if (isAutoProcessingCurrentActorRef.current) isAutoProcessingCurrentActorRef.current = false;
      if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
        advanceTurn();
      }
      return;
    }
    const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];

    clearAllActionTimeouts(); // Clear other delays before starting auto-battle's own delay
    isAutoProcessingCurrentActorRef.current = true; // Lock for auto-battle specific delay

    autoBattleActionTimeoutRef.current = setTimeout(() => {
      isAutoProcessingCurrentActorRef.current = false; // Release auto-battle specific lock
      
      const currentActorForAction = getOrblingWithLatestStatsUtil(actor, playerParty, enemyParty);
      const currentTargetForAction = getOrblingWithLatestStatsUtil(randomEnemyTarget, playerParty, enemyParty);

      if (currentActorForAction?.currentHp > 0 && currentTargetForAction?.currentHp > 0 && isAutoBattleEnabledRef.current && !gameOverRef.current) {
        performAttack(currentActorForAction, currentTargetForAction); // performAttack handles post-action delay and advanceTurn
      } else {
        addLogMessageUtil(`Auto-battle for ${actor.name} aborted (actor/target invalid, auto-battle off, or game over).`, setBattleLog);
        // If the auto-battle action was aborted, and the main turn processing lock is still held (it should be),
        // and no other specific delay is active, try to advance the turn.
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
           advanceTurn();
        }
      }
    }, AUTO_BATTLE_ACTION_DELAY);
  }, [enemyParty, playerParty, performAttack, advanceTurn, checkGameOver, setBattleLog, clearAllActionTimeouts, autoBattleActionTimeoutRef]);


  const initializeBattleWrapper = useCallback(() => {
    clearAllActionTimeouts();
    isProcessingTurnRef.current = false; 
    isHandlingActionDelayRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    initialBattleSetupDoneRef.current = false;
    // isAutoBattleEnabled state is reset here for UI, ref will be synced by its effect
    setIsAutoBattleEnabled(false); 
    
    const success = initializeBattleLogic(battleState, gameDataContext, toast);

    if (success) {
      initialBattleSetupDoneRef.current = true;
      // Defer the first advanceTurn to allow React to process initial state updates
      setTimeout(() => {
        if (!gameOverRef.current) { // Ensure battle didn't somehow end during init
          if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
            isProcessingTurnRef.current = true; // Acquire lock before first advance
            advanceTurn();
          }
        } else {
           if(isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Release lock if game over already
        }
      }, 0);
    } else {
      initialBattleSetupDoneRef.current = true; // Still mark setup as "attempted"
      isProcessingTurnRef.current = false; // Ensure lock is released on init failure
      // GameOver state should be set by initializeBattleLogic if it fails due to no players
    }
    return success;
  }, [battleState, gameDataContext, toast, advanceTurn, setIsAutoBattleEnabled, clearAllActionTimeouts]);


  // --- useEffect Hooks for Battle Flow and State Synchronization ---

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => {
    isAutoBattleEnabledRef.current = isAutoBattleEnabled;
  }, [isAutoBattleEnabled]);
  

  // Effect to handle side-effects of toggling auto-battle
  useEffect(() => {
    addLogMessageUtil(`Auto-Battle ${isAutoBattleEnabled ? 'Enabled' : 'Disabled'}.`, setBattleLog);
    const actor = currentActorForDisplayRef.current;

    if (isAutoBattleEnabled) {
      // Auto-battle just turned ON
      setShowActionButtons(false);
      setIsTargeting(false);
      setSelectedTarget(null);
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          isProcessingTurnRef.current = true; // Acquire main lock for auto-battle to take over
          initiateAutoBattleAction(actor);
        } else if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current && showActionButtons) {
          // This case handles when manual player turn was active, and auto-battle is toggled ON.
          // The main lock might have been released for manual input. Re-acquire and initiate.
           initiateAutoBattleAction(actor);
        }
      }
    } else {
      // Auto-battle just turned OFF
      if (isAutoProcessingCurrentActorRef.current) { // If an auto-battle action was pending
        clearAllActionTimeouts(); // Cancel its pre-action delay
        isAutoProcessingCurrentActorRef.current = false;
      }
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        setShowActionButtons(true);
        setActivePlayerOrbling(actor); // Ensure UI reflects current player actor
        setIsTargeting(false);
        // If main lock was held for auto-battle, and no other sub-delay is active, release for manual input
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          isProcessingTurnRef.current = false;
        }
      }
    }
  }, [isAutoBattleEnabled, setBattleLog, setShowActionButtons, setIsTargeting, setSelectedTarget, setActivePlayerOrbling, initiateAutoBattleAction, clearAllActionTimeouts]);


  // Main Turn Processing useEffect
  useEffect(() => {
    if (gameOverRef.current) {
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    if (!isGameLoaded || !initialBattleSetupDoneRef.current) return;

    // If a specific action delay is active (post-player, post-enemy, or pre-auto), let it complete.
    // The main processing lock (isProcessingTurnRef) should remain true during these.
    if (isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      return;
    }
    
    // If isProcessingTurnRef is ALREADY true here, it means advanceTurn has been called,
    // and we are waiting for its state updates to reflect so we can process the *new* actor.
    // Or, it means an auto-battle or enemy turn just finished its action and its post-action delay.
    // This effect will re-run once states like currentTurnIndex update from advanceTurn.

    const actor = currentActorForDisplayRef.current;

    if (!actor || actor.currentHp <= 0) { // No current actor or actor is defeated
      if (!checkGameOver()) { // If game not over, try to advance
        // Ensure a lock is acquired before advancing if it's not already.
        // This path is usually hit after an action completes and advanceTurn is called by actionExecutor.
        // advanceTurn itself doesn't set isProcessingTurnRef.
        if (!isProcessingTurnRef.current) isProcessingTurnRef.current = true;
        advanceTurn();
      } else { // Game is over
        if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      }
      return;
    }

    // If we reach here, we have a valid, living actor.
    // Acquire the main processing lock if it's not already held.
    // This usually happens at the very start of the battle for the first actor,
    // or if auto-battle was just toggled on during a manual input phase.
    if (!isProcessingTurnRef.current) {
        isProcessingTurnRef.current = true;
    }

    setActivePlayerOrbling(actor.isPlayer ? actor : null);

    if (actor.isPlayer) {
      if (isAutoBattleEnabledRef.current) {
        // UI changes for auto-battle mode are handled by its dedicated effect.
        // initiateAutoBattleAction will set its own pre-action delay. isProcessingTurnRef remains true.
        initiateAutoBattleAction(actor);
      } else { // Manual player turn
        addLogMessageUtil(`It's ${actor.name}'s turn. Select an action.`, setBattleLog);
        setShowActionButtons(true);
        setIsTargeting(false);
        isProcessingTurnRef.current = false; // CRITICAL: Release main lock for manual player input
      }
    } else { // Enemy turn
      addLogMessageUtil(`It's enemy ${actor.name}'s turn.`, setBattleLog);
      // performEnemyTurn will set its own post-action delay. isProcessingTurnRef remains true.
      performEnemyTurn(actor);
    }
  }, [
    turnQueue, currentTurnIndex, playerParty, enemyParty, // For actor determination and stats
    gameOver, isGameLoaded, // Guards
    // Refs are read: isAutoBattleEnabledRef, initialBattleSetupDoneRef, currentActorForDisplayRef, isProcessingTurnRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef
    // Stable Callbacks:
    advanceTurn, initiateAutoBattleAction, performEnemyTurn, checkGameOver,
    setActivePlayerOrbling, setBattleLog, setShowActionButtons, setIsTargeting,
  ]);

  // Game Over Outcome Processing
  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current && !battleOutcome) { // Process outcome only once
      handleBattleOutcomeLogic(battleState, gameDataContext);
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Ensure lock is released
      clearAllActionTimeouts(); // Clear any lingering timeouts
    }
  }, [gameOver, battleOutcome, battleState, gameDataContext, clearAllActionTimeouts]);


  // Synchronize Orbling names from GameDataContext to battle state if changed externally
  useEffect(() => {
    if (isGameLoaded && initialBattleSetupDoneRef.current && playerParty.length > 0) {
      let anyChange = false;
      const newPlayerParty = playerParty.map(battleOrbling => {
        const contextOrbling = contextPlayerOrblings.find(co => co.id === battleOrbling.id);
        if (contextOrbling && battleOrbling.name !== contextOrbling.name) {
          anyChange = true;
          return { ...battleOrbling, name: contextOrbling.name };
        } return battleOrbling;
      });

      if (anyChange) {
        setPlayerParty(newPlayerParty);
        // Also update names in turnQueue if they are player orblings
        setTurnQueue(prevQ => prevQ.map(qo => {
          if (qo.isPlayer) {
            const newName = newPlayerParty.find(p => p.id === qo.id)?.name;
            return newName && qo.name !== newName ? { ...qo, name: newName } : qo;
          } return qo;
        }));
        // Update currentActorForDisplayRef if it's a player orbling whose name changed
        if (currentActorForDisplayRef.current?.isPlayer) {
          const newName = newPlayerParty.find(p => p.id === currentActorForDisplayRef.current?.id)?.name;
          if (newName && currentActorForDisplayRef.current.name !== newName) {
            currentActorForDisplayRef.current = { ...currentActorForDisplayRef.current, name: newName };
          }
        }
        // Update activePlayerOrbling state if it's the one whose name changed
        if (activePlayerOrbling?.isPlayer) { // Ensure activePlayerOrbling is not null
          const newName = newPlayerParty.find(p => p.id === activePlayerOrbling.id)?.name;
          if (newName && activePlayerOrbling.name !== newName) {
            setActivePlayerOrbling(prev => prev ? { ...prev, name: newName } : null);
          }
        }
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, playerParty, setPlayerParty, setTurnQueue, activePlayerOrbling, setActivePlayerOrbling]); // currentActorForDisplayRef is a ref, not a dep

  // --- UI Interaction Callbacks ---
  const onAttackClick = useCallback(() => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isAutoBattleEnabledRef.current) return;
    
    // Prevent action if any processing lock is active
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      addLogMessageUtil("Battle system is busy. Please wait.", setBattleLog); return;
    }
    
    isProcessingTurnRef.current = true; // Acquire main lock for this player action sequence
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessageUtil(`${activePlayerOrbling.name}, select a target to attack.`, setBattleLog);
  }, [activePlayerOrbling, isTargeting, setBattleLog, setIsTargeting, setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabledRef.current) {
      // If targeting was active but is aborted (e.g. target invalid), restore UI for action selection
      if (isTargeting && !isAutoBattleEnabledRef.current) {
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Release lock if it was acquired by onAttackClick
         setShowActionButtons(true);
         setIsTargeting(false);
      }
      return;
    }
    
    // Ensure the main lock was acquired by onAttackClick before proceeding
    if (!isProcessingTurnRef.current && !isAutoBattleEnabledRef.current) {
      addLogMessageUtil("Target selection error: Not ready for action.", setBattleLog);
      return; // Should not happen if onAttackClick logic is correct
    }

    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLogMessageUtil("Cannot target your own team members for an attack!", setBattleLog);
      isProcessingTurnRef.current = false; // Release lock
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }
    setSelectedTarget(target);
    performAttack(activePlayerOrbling, target); // performAttack will handle further state and advanceTurn
  }, [activePlayerOrbling, isTargeting, performAttack, setBattleLog, setSelectedTarget, setIsTargeting, setShowActionButtons]);


  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName); // Update in global context first
    // The useEffect syncing names from contextPlayerOrblings will handle updating battle state
  }, [updateContextOrblingName]);

  // --- Memoized values for UI ---
  const currentActorForUI = useMemo(() => {
    if (!initialBattleSetupDoneRef.current || !turnQueue || currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
      return null;
    }
    const actorFromQueue = turnQueue[currentTurnIndex];
    if (!actorFromQueue) return null;
    
    // Return the latest version from playerParty or enemyParty
    return getOrblingWithLatestStatsUtil(actorFromQueue, playerParty, enemyParty) || null;
  }, [turnQueue, currentTurnIndex, playerParty, enemyParty, initialBattleSetupDoneRef.current]);


  const isBattleFullyLoadedAndActive = isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null);
  const isAnyProcessingLockActive = isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current;

  return {
    playerParty, enemyParty, battleLog, turnQueue,
    activePlayerOrbling, selectedTarget, isTargeting,
    gameOver, battleOutcome, showActionButtons, roundCount,
    initializeBattle: initializeBattleWrapper,
    onAttackClick, onTargetSelect,
    currentActorForDisplay: currentActorForUI, // Use the memoized value for UI
    updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isBattleFullyLoadedAndActive,
    isAutoBattleEnabled,
    toggleAutoBattle: setIsAutoBattleEnabled, // Directly pass the setter
    isProcessingTurn: isAnyProcessingLockActive, // Consolidated processing state for UI
  };
}
