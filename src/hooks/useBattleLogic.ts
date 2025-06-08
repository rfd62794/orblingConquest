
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
import { AUTO_BATTLE_ACTION_DELAY, PLAYER_ACTION_DELAY, ENEMY_ACTION_DELAY } from "@/data/battleConstants";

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
    setPlayerParty, setEnemyParty, setBattleLog, setTurnQueue, setCurrentTurnIndex, setRoundCount,
    setGameOver, setBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
    currentActorForDisplayRef, isProcessingTurnRef, isHandlingActionDelayRef,
    isAutoProcessingCurrentActorRef, initialBattleSetupDoneRef, initialPlayerPartyIdsRef,
    isAutoBattleEnabledRef, gameOverRef, loggedTurnStartKeyRef,
    playerActionTimeoutRef, enemyActionTimeoutRef, autoBattleActionTimeoutRef,
    clearAllActionTimeouts,
  } = battleState;

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver, gameOverRef]); // Added gameOverRef to dependencies

  useEffect(() => {
    isAutoBattleEnabledRef.current = isAutoBattleEnabled;
  }, [isAutoBattleEnabled, isAutoBattleEnabledRef]); // Added isAutoBattleEnabledRef

  const addLogMessage = useCallback((message: string) => {
    addLogMessageUtil(message, setBattleLog);
  }, [setBattleLog]);

  const checkGameOver = useCallback(() => {
    return checkAndHandleGameOverLogic(battleState, gameDataContext);
  }, [battleState, gameDataContext]);

  const advanceTurn = useCallback(() => {
    advanceToNextActorLogic(battleState, checkGameOver, gameOverRef); // Pass gameOverRef
  }, [battleState, checkGameOver, gameOverRef]); // Added gameOverRef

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

    clearAllActionTimeouts();
    isAutoProcessingCurrentActorRef.current = true;

    autoBattleActionTimeoutRef.current = setTimeout(() => {
      isAutoProcessingCurrentActorRef.current = false;
      const currentActorForAction = getOrblingWithLatestStatsUtil(actor, playerParty, enemyParty);
      const currentTargetForAction = getOrblingWithLatestStatsUtil(randomEnemyTarget, playerParty, enemyParty);

      if (currentActorForAction?.currentHp > 0 && currentTargetForAction?.currentHp > 0 && isAutoBattleEnabledRef.current && !gameOverRef.current) {
        performAttack(currentActorForAction, currentTargetForAction);
      } else {
        addLogMessage(`Auto-battle for ${actor.name} aborted.`);
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
          advanceTurn();
        }
      }
    }, AUTO_BATTLE_ACTION_DELAY);
  }, [enemyParty, playerParty, performAttack, advanceTurn, checkGameOver, addLogMessage, clearAllActionTimeouts, autoBattleActionTimeoutRef, isAutoProcessingCurrentActorRef, isProcessingTurnRef, isHandlingActionDelayRef]);


  const toggleAutoBattle = useCallback(() => {
    const newAutoBattleState = !isAutoBattleEnabledRef.current; // Read from ref
    setIsAutoBattleEnabled(newAutoBattleState); // This will trigger the useEffect to update the ref
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);

    const actor = currentActorForDisplayRef.current;

    if (newAutoBattleState) { // Turning ON
      setShowActionButtons(false);
      setIsTargeting(false);
      setSelectedTarget(null);
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          isProcessingTurnRef.current = true;
          initiateAutoBattleAction(actor);
        }
      }
    } else { // Turning OFF
      clearAllActionTimeouts();
      isAutoProcessingCurrentActorRef.current = false;
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        setShowActionButtons(true);
        setActivePlayerOrbling(actor);
        setIsTargeting(false);
        // If a processing lock was held (e.g. by the now-cancelled auto-battle initiation)
        // and no other delay is active, release the main processing lock for manual control.
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current) {
           isProcessingTurnRef.current = false;
        }
      } else if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current && !activePlayerOrbling) {
        // If auto-battle was toggled off when it wasn't a player's active turn,
        // but a processing lock was somehow still active, release it to prevent stall.
        isProcessingTurnRef.current = false;
      }
    }
  }, [
    addLogMessage, setIsAutoBattleEnabled,
    setShowActionButtons, setIsTargeting, setSelectedTarget, setActivePlayerOrbling,
    initiateAutoBattleAction, clearAllActionTimeouts, activePlayerOrbling
    // isAutoBattleEnabledRef, currentActorForDisplayRef, gameOverRef, 
    // isProcessingTurnRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef are refs
  ]);


  const initializeBattleWrapper = useCallback(() => {
    clearAllActionTimeouts();
    isProcessingTurnRef.current = false;
    isHandlingActionDelayRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    initialBattleSetupDoneRef.current = false;
    loggedTurnStartKeyRef.current = null;
    setIsAutoBattleEnabled(false); // This will update ref via useEffect
    gameOverRef.current = null; // Reset explicitly

    const success = initializeBattleLogic(battleState, gameDataContext, toast);
    
    initialBattleSetupDoneRef.current = true; // Mark setup as "done" regardless of success for flow control

    if (success) {
      // Defer the first turn advancement slightly to allow React to process initial state updates
      setTimeout(() => {
        if (!gameOverRef.current) { // Check ref before advancing
          if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
            advanceTurn();
          }
        } else {
           // If game was over on init (e.g. no players), ensure processing lock is released
           if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
        }
      }, 0); // A minimal delay
    } else {
      // If init failed (e.g., no players), ensure processing lock is released and UI reflects game over
      if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      // checkGameOver() will be called by main effect or next interaction if necessary
      // to update UI from gameOverRef.current if initializeBattleLogic set it.
    }
    return success;
  }, [battleState, gameDataContext, toast, advanceTurn, clearAllActionTimeouts, setIsAutoBattleEnabled]);


  // MAIN TURN PROCESSING useEffect
  const mainTurnProcessingEffect = useEffect(() => {
    if (gameOverRef.current) {
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    if (!isGameLoaded || !initialBattleSetupDoneRef.current) return;
    
    // Avoid processing if an action's post-delay or auto-battle's pre-delay is active
    if (isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) return;
    
    // Avoid re-processing if already processing this turn (unless it's the very first turn setup)
    if (isProcessingTurnRef.current && currentTurnIndex !== -1 && roundCount > 0) return;


    const actorFromQueue = (currentTurnIndex >= 0 && currentTurnIndex < turnQueue.length) ? turnQueue[currentTurnIndex] : null;
    const actorForProcessing = actorFromQueue ? getOrblingWithLatestStatsUtil(actorFromQueue, playerParty, enemyParty) : null;
    
    currentActorForDisplayRef.current = actorForProcessing; // Update ref for UI and other callbacks

    if (!actorForProcessing || actorForProcessing.currentHp <= 0) {
      if (!checkGameOver()) { // If not game over, try to advance
          advanceTurn();
      } else { // If it is game over, ensure lock is released
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      }
      return;
    }

    isProcessingTurnRef.current = true; // Acquire lock for processing this actor's turn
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
        initiateAutoBattleAction(actorForProcessing); // This will handle its own delay and eventually call advanceTurn
      } else { // Manual player turn
        setShowActionButtons(true);
        setIsTargeting(false);
        setSelectedTarget(null);
        isProcessingTurnRef.current = false; // Release lock, wait for player input
      }
    } else { // Enemy turn
      setShowActionButtons(false);
      setIsTargeting(false);
      setSelectedTarget(null);
      performEnemyTurn(actorForProcessing); // This will handle its own delay and eventually call advanceTurn
    }
  }, [
    isGameLoaded, currentTurnIndex, turnQueue, playerParty, enemyParty, roundCount, // Core state dependencies
    // isAutoBattleEnabled, // Removed, use isAutoBattleEnabledRef.current instead
    // gameOver, // Removed, use gameOverRef.current instead
    setActivePlayerOrbling, setShowActionButtons, setIsTargeting, setSelectedTarget,
    advanceTurn, initiateAutoBattleAction, performEnemyTurn, checkGameOver, addLogMessage
    // Refs are not dependencies for useEffect triggering re-runs
  ]);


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
      // Update turnQueue if names changed
      setTurnQueue(prevQ => prevQ.map(qo => {
        if (qo.isPlayer) {
          const updatedPlayer = updatedPlayerParty.find(p => p.id === qo.id);
          return updatedPlayer || qo;
        }
        return qo;
      }));
      // Update currentActorForDisplayRef if it's a player whose name changed
      if (currentActorForDisplayRef.current?.isPlayer) {
        const updatedActor = updatedPlayerParty.find(p => p.id === currentActorForDisplayRef.current?.id);
        if (updatedActor) currentActorForDisplayRef.current = updatedActor;
      }
      // Update activePlayerOrbling state if it's a player whose name changed
      if (activePlayerOrbling?.isPlayer) {
        const updatedActive = updatedPlayerParty.find(p => p.id === activePlayerOrbling.id);
        if (updatedActive) setActivePlayerOrbling(updatedActive);
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, playerParty, activePlayerOrbling, setPlayerParty, setTurnQueue, setActivePlayerOrbling, initialBattleSetupDoneRef, currentActorForDisplayRef]);


  useEffect(() => {
    if (gameOverRef.current && initialBattleSetupDoneRef.current && !battleOutcome) { // Use gameOverRef
      handleBattleOutcomeLogic(battleState, gameDataContext);
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      clearAllActionTimeouts();
    }
  }, [gameOver, battleOutcome, battleState, gameDataContext, clearAllActionTimeouts, initialBattleSetupDoneRef]); // gameOver state still useful here to trigger this specific effect

  const onAttackClick = useCallback(() => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isAutoBattleEnabledRef.current) return;
    // Check if system is busy with other processing locks or delays
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      addLogMessage("Battle system is busy. Please wait."); return;
    }
    isProcessingTurnRef.current = true; // Acquire lock for player action
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
    // isProcessingTurnRef will be released after attack or if targeting is cancelled.
  }, [activePlayerOrbling, isTargeting, addLogMessage, setIsTargeting, setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabledRef.current) {
      if (isTargeting && !isAutoBattleEnabledRef.current) { // If targeting was active for manual mode
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Release lock if targeting cancelled
         setShowActionButtons(true);
         setIsTargeting(false);
      }
      return;
    }
    // If not processing turn (e.g. lock not acquired by onAttackClick), this is an invalid state
    if (!isProcessingTurnRef.current && !isAutoBattleEnabledRef.current) {
      addLogMessage("Target selection error: Not ready for action."); return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) { // Cannot target own team
      addLogMessage("Cannot target your own team members for an attack!");
      isProcessingTurnRef.current = false; // Release lock
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }
    setSelectedTarget(target);
    performAttack(activePlayerOrbling, target); // performAttack will eventually call advanceTurn, which handles isProcessingTurnRef
  }, [activePlayerOrbling, isTargeting, performAttack, addLogMessage, setSelectedTarget, setIsTargeting, setShowActionButtons]);

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName);
  }, [updateContextOrblingName]);

  const currentActorForUI = useMemo(() => {
    if (!initialBattleSetupDoneRef.current || !turnQueue || currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
      return null;
    }
    const actorFromQueue = turnQueue[currentTurnIndex];
    if (!actorFromQueue) return null;
    // Ensure we get the most up-to-date stats from the party arrays
    return getOrblingWithLatestStatsUtil(actorFromQueue, playerParty, enemyParty) || null;
  }, [turnQueue, currentTurnIndex, playerParty, enemyParty, initialBattleSetupDoneRef]);


  // This derived state determines if the UI should show a general "processing" state for disabling controls
  const anyProcessingLockActive = isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current;
  
  // Determine if the battle UI should be considered "active" (i.e., not in pre-init or post-game over states for certain UI elements)
  const isBattleFullyLoadedAndActive = isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null);


  return {
    playerParty, enemyParty, battleLog, turnQueue,
    activePlayerOrbling, selectedTarget, isTargeting,
    gameOver, battleOutcome, showActionButtons, roundCount,
    initializeBattle: initializeBattleWrapper,
    onAttackClick, onTargetSelect,
    currentActorForDisplay: currentActorForUI, // Use the memoized value for UI
    updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isBattleFullyLoadedAndActive, // More precise "ready" flag
    isAutoBattleEnabled,
    toggleAutoBattle,
    isProcessingTurn: anyProcessingLockActive, // Use the derived state for UI disabling
  };
}
