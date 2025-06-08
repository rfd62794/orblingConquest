
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import type { Orbling, BattleOutcome } from "./battleState";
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
    showActionButtons, isAutoBattleEnabled, // isAutoBattleEnabled is the state
    // Battle State Setters
    setPlayerParty, setEnemyParty, setBattleLog, setTurnQueue, setCurrentTurnIndex, setRoundCount,
    setGameOver, setBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
    // Refs from battleState
    currentActorForDisplayRef, isProcessingTurnRef, isHandlingActionDelayRef,
    isAutoProcessingCurrentActorRef, initialBattleSetupDoneRef, initialPlayerPartyIdsRef,
    isAutoBattleEnabledRef, // isAutoBattleEnabledRef is the ref
    gameOverRef, loggedTurnStartKeyRef,
    // Timeout refs & clear function from battleState
    playerActionTimeoutRef, enemyActionTimeoutRef, autoBattleActionTimeoutRef,
    clearAllActionTimeouts,
  } = battleState;

  // Effect to keep gameOverRef synced with gameOver state
  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  // Effect to keep isAutoBattleEnabledRef synced with isAutoBattleEnabled state
  useEffect(() => {
    isAutoBattleEnabledRef.current = isAutoBattleEnabled;
  }, [isAutoBattleEnabled]);


  const addLogMessage = useCallback((message: string) => {
    addLogMessageUtil(message, setBattleLog);
  }, [setBattleLog]);

  const checkGameOver = useCallback(() => {
    return checkAndHandleGameOverLogic(battleState, gameDataContext);
  }, [battleState, gameDataContext]);

  const advanceTurn = useCallback(() => {
    advanceToNextActorLogic(battleState, gameDataContext, checkGameOver);
  }, [battleState, gameDataContext, checkGameOver]);

  const performAttack = useCallback((attacker: Orbling, target: Orbling) => {
    performPlayerAttackLogic(attacker, target, battleState, gameDataContext, advanceTurn, checkGameOver);
  }, [battleState, gameDataContext, advanceTurn, checkGameOver]);

  const performEnemyTurn = useCallback((enemy: Orbling) => {
    performEnemyActionLogic(enemy, battleState, gameDataContext, advanceTurn, checkGameOver);
  }, [battleState, gameDataContext, advanceTurn, checkGameOver]);

  const initiateAutoBattleAction = useCallback((actor: Orbling) => {
    if (gameOverRef.current || actor.currentHp <= 0 || !actor.isPlayer || !isAutoBattleEnabledRef.current) {
      if (isAutoProcessingCurrentActorRef.current) isAutoProcessingCurrentActorRef.current = false;
      // If an auto-action is aborted, and a general processing lock was on but no specific delay, advance turn
      if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
        advanceTurn();
      }
      return;
    }
    addLogMessage(`Auto-Battle: ${actor.name} taking action...`);
    const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
    if (livingEnemies.length === 0) {
      addLogMessage("Auto-Battle: No living enemies to target.");
      if (isAutoProcessingCurrentActorRef.current) isAutoProcessingCurrentActorRef.current = false;
      if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
        advanceTurn();
      }
      return;
    }
    const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];

    clearAllActionTimeouts(); // Clear any other pending action delays
    isAutoProcessingCurrentActorRef.current = true; // Lock for this specific auto-battle pre-action delay

    autoBattleActionTimeoutRef.current = setTimeout(() => {
      isAutoProcessingCurrentActorRef.current = false; // Release this specific lock
      const currentActorForAction = getOrblingWithLatestStatsUtil(actor, playerParty, enemyParty);
      const currentTargetForAction = getOrblingWithLatestStatsUtil(randomEnemyTarget, playerParty, enemyParty);

      if (currentActorForAction?.currentHp > 0 && currentTargetForAction?.currentHp > 0 && isAutoBattleEnabledRef.current && !gameOverRef.current) {
        performAttack(currentActorForAction, currentTargetForAction);
      } else {
        addLogMessage(`Auto-battle for ${actor.name} aborted (actor/target defeated or auto-battle disabled).`);
        // If auto-battle was aborted and a general processing lock was on, try to advance turn
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
          advanceTurn();
        }
      }
    }, AUTO_BATTLE_ACTION_DELAY);
  }, [enemyParty, playerParty, performAttack, advanceTurn, checkGameOver, addLogMessage, clearAllActionTimeouts, autoBattleActionTimeoutRef, isAutoProcessingCurrentActorRef, isProcessingTurnRef, isHandlingActionDelayRef]);


  const initializeBattleWrapper = useCallback(() => {
    clearAllActionTimeouts();
    isProcessingTurnRef.current = false;
    isHandlingActionDelayRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    initialBattleSetupDoneRef.current = false;
    loggedTurnStartKeyRef.current = null;
    setIsAutoBattleEnabled(false); // Set state
    isAutoBattleEnabledRef.current = false; // Sync ref

    const success = initializeBattleLogic(battleState, gameDataContext, toast);
    if (success) {
      initialBattleSetupDoneRef.current = true;
      // Defer the first advanceTurn call slightly to allow React to process initial state updates.
      setTimeout(() => {
        if (!gameOverRef.current) {
          if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
            // isProcessingTurnRef will be set to true by mainTurnProcessingEffect when it picks up the first actor
            advanceTurn();
          }
        } else {
           if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
        }
      }, 0);
    } else {
      initialBattleSetupDoneRef.current = true;
      isProcessingTurnRef.current = false;
    }
    return success;
  }, [battleState, gameDataContext, toast, advanceTurn, clearAllActionTimeouts, setIsAutoBattleEnabled]);


  // MAIN TURN PROCESSING useEffect
  const mainTurnProcessingEffect = useEffect(() => {
    if (gameOver) {
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    if (!isGameLoaded || !initialBattleSetupDoneRef.current) return;
    // If any action-specific delay is active, wait for it to complete.
    if (isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) return;
    // If a turn is already marked as being processed by this effect, don't re-enter.
    if (isProcessingTurnRef.current && currentTurnIndex !== -1) return;


    const actorFromQueue = (currentTurnIndex >= 0 && currentTurnIndex < turnQueue.length) ? turnQueue[currentTurnIndex] : null;
    const actorForProcessing = actorFromQueue ? getOrblingWithLatestStatsUtil(actorFromQueue, playerParty, enemyParty) : null;

    if (!actorForProcessing || actorForProcessing.currentHp <= 0) {
      // If no valid actor or actor is defeated, try to advance.
      // The lock will be managed by advanceTurn or subsequent gameOver.
      if (!checkGameOver()) { // Avoid advancing if game is already over
          advanceTurn();
      } else {
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      }
      return;
    }

    // Valid actor to process. Acquire main processing lock.
    isProcessingTurnRef.current = true;
    currentActorForDisplayRef.current = actorForProcessing;
    setActivePlayerOrbling(actorForProcessing.isPlayer ? actorForProcessing : null);

    const turnKey = `${roundCount}-${actorForProcessing.id}`;
    if (loggedTurnStartKeyRef.current !== turnKey) {
      addLogMessage(`${actorForProcessing.isPlayer ? '' : 'Enemy '}${actorForProcessing.name}'s turn.`);
      loggedTurnStartKeyRef.current = turnKey;
    }

    if (actorForProcessing.isPlayer) {
      if (isAutoBattleEnabledRef.current) {
        setShowActionButtons(false);
        setIsTargeting(false);
        setSelectedTarget(null);
        // isProcessingTurnRef is already true
        initiateAutoBattleAction(actorForProcessing);
      } else { // Manual player turn
        setShowActionButtons(true);
        setIsTargeting(false);
        setSelectedTarget(null);
        isProcessingTurnRef.current = false; // Release lock for manual input
      }
    } else { // Enemy turn
      setShowActionButtons(false);
      setIsTargeting(false);
      setSelectedTarget(null);
      // isProcessingTurnRef is already true
      performEnemyTurn(actorForProcessing);
    }
  }, [
    isGameLoaded, gameOver, currentTurnIndex, turnQueue, playerParty, enemyParty, roundCount, // Core state dependencies
    // battleState setters/refs passed to helpers
    setActivePlayerOrbling, setShowActionButtons, setIsTargeting, setSelectedTarget,
    // memoized callbacks
    advanceTurn, initiateAutoBattleAction, performEnemyTurn, checkGameOver, addLogMessage
  ]);


  // Synchronize Orbling names from GameDataContext with battle state
  useEffect(() => {
    if (!isGameLoaded || !initialBattleSetupDoneRef.current || !playerParty.length) return;

    let namesActuallyChanged = false;
    const updatedPlayerParty = playerParty.map(battleOrbling => {
      const contextOrbling = contextPlayerOrblings.find(co => co.id === battleOrbling.id);
      if (contextOrbling && battleOrbling.name !== contextOrbling.name) {
        namesActuallyChanged = true;
        return { ...battleOrbling, name: contextOrbling.name };
      }
      return battleOrbling;
    });

    if (namesActuallyChanged) {
      setPlayerParty(updatedPlayerParty);
      setTurnQueue(prevQ => prevQ.map(qo => {
        if (qo.isPlayer) {
          const updatedPlayer = updatedPlayerParty.find(p => p.id === qo.id);
          return updatedPlayer || qo;
        }
        return qo;
      }));
      if (currentActorForDisplayRef.current?.isPlayer) {
        const updatedActor = updatedPlayerParty.find(p => p.id === currentActorForDisplayRef.current?.id);
        if (updatedActor) currentActorForDisplayRef.current = updatedActor;
      }
      if (activePlayerOrbling?.isPlayer) {
        const updatedActive = updatedPlayerParty.find(p => p.id === activePlayerOrbling.id);
        if (updatedActive) setActivePlayerOrbling(updatedActive);
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, playerParty, activePlayerOrbling, setPlayerParty, setTurnQueue, setActivePlayerOrbling]);


  // Game Over Outcome Processing
  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current && !battleOutcome) {
      handleBattleOutcomeLogic(battleState, gameDataContext);
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      clearAllActionTimeouts();
    }
  }, [gameOver, battleOutcome, battleState, gameDataContext, clearAllActionTimeouts]);

  // --- UI Interaction Callbacks ---
  const onAttackClick = useCallback(() => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isAutoBattleEnabledRef.current) return;
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      addLogMessage("Battle system is busy. Please wait."); return;
    }
    isProcessingTurnRef.current = true;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  }, [activePlayerOrbling, isTargeting, addLogMessage, setIsTargeting, setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabledRef.current) {
      if (isTargeting && !isAutoBattleEnabledRef.current) {
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
         setShowActionButtons(true);
         setIsTargeting(false);
      }
      return;
    }
    if (!isProcessingTurnRef.current && !isAutoBattleEnabledRef.current) { // Ensure lock was acquired unless auto-battling
      addLogMessage("Target selection error: Not ready for action."); return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!");
      isProcessingTurnRef.current = false;
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }
    setSelectedTarget(target);
    // performAttack will handle its own delays and then advanceTurn. isProcessingTurnRef remains true.
    performAttack(activePlayerOrbling, target);
  }, [activePlayerOrbling, isTargeting, performAttack, addLogMessage, setSelectedTarget, setIsTargeting, setShowActionButtons]);

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName);
  }, [updateContextOrblingName]);


  const toggleAutoBattle = useCallback(() => {
    const newAutoBattleState = !isAutoBattleEnabledRef.current;
    setIsAutoBattleEnabled(newAutoBattleState); // This will trigger the ref sync effect
    // isAutoBattleEnabledRef.current = newAutoBattleState; // Already handled by effect
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);

    const actor = currentActorForDisplayRef.current;

    if (newAutoBattleState) {
      setShowActionButtons(false);
      setIsTargeting(false);
      setSelectedTarget(null);
      // If it's a player's turn, no other processing is active, and we are not mid-delay, try to initiate auto-battle
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          isProcessingTurnRef.current = true; // Acquire lock for auto-battle initiation
          initiateAutoBattleAction(actor);
        }
      }
    } else { // Auto-battle turned OFF
      clearAllActionTimeouts(); // Stop any pending auto-battle pre-action
      isAutoProcessingCurrentActorRef.current = false; // Ensure this specific lock is released

      // If it was a player's turn, restore manual controls
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        setShowActionButtons(true);
        setActivePlayerOrbling(actor); // Ensure active orbling is set for UI
        setIsTargeting(false);
        // Release the main processing lock if it was held by an auto-battle process that's now cancelled
        // and no other system delay (like post-action) is active.
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current) {
           isProcessingTurnRef.current = false;
        }
      }
    }
  }, [
    addLogMessage, setIsAutoBattleEnabled,
    setShowActionButtons, setIsTargeting, setSelectedTarget, setActivePlayerOrbling,
    initiateAutoBattleAction, clearAllActionTimeouts
  ]);


  const currentActorForUI = useMemo(() => {
    if (!initialBattleSetupDoneRef.current || !turnQueue || currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
      return null;
    }
    const actorFromQueue = turnQueue[currentTurnIndex];
    if (!actorFromQueue) return null;
    return getOrblingWithLatestStatsUtil(actorFromQueue, playerParty, enemyParty) || null;
  }, [turnQueue, currentTurnIndex, playerParty, enemyParty]);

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
    toggleAutoBattle, // This is now the new comprehensive useCallback
    isProcessingTurn: anyProcessingLockActive,
  };
}
