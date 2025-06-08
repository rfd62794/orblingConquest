
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { useBattleStateStore, type Orbling, type BattleOutcome } from "@/services/BattleStateService"; // Import from Zustand store
import { getOrblingWithLatestStatsUtil } from "./battleUtils";
import { advanceToNextActorLogic } from "./turnManager";
import { performPlayerAttackLogic, performEnemyActionLogic } from "./actionExecutor";
import { initializeBattleLogic, checkAndHandleGameOverLogic, handleBattleOutcomeLogic } from "./battleLifecycle";
import { AUTO_BATTLE_ACTION_DELAY } from "@/data/battleConstants";

export type { Orbling, BattleOutcome }; // Re-export for components that might need them

export function useBattleLogic() {
  const gameDataContext = useGameData();
  const { gameData, updateOrblingName: updateContextOrblingName, isGameLoaded } = gameDataContext;
  const { playerOrblings: contextPlayerOrblings } = gameData;
  const { toast } = useToast();

  // Consume state and actions from Zustand store
  const battleStore = useBattleStateStore();
  const {
    playerParty, enemyParty, battleLog, turnQueue, currentTurnIndex, roundCount,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled,
    // Actions from store
    addLogMessage, setTurnQueue, setCurrentTurnIndex, setRoundCount,
    setGameOver, setBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
    updateOrblingHpInParty, setPlayerParty, setEnemyParty, clearBattleLog, initializeBattleParties, resetBattleState,
  } = battleStore;

  // Local refs for non-reactive mutable values or imperative logic
  const currentActorForDisplayRef = useRef<Orbling | null>(null);
  const isProcessingTurnRef = useRef(false);
  const isHandlingActionDelayRef = useRef(false);
  const isAutoProcessingCurrentActorRef = useRef(false);
  const initialBattleSetupDoneRef = useRef(false);
  const initialPlayerPartyIdsRef = useRef<number[]>([]);
  const isAutoBattleEnabledRef = useRef(isAutoBattleEnabled); // Keep ref in sync with state
  const gameOverRef = useRef(gameOver); // Keep ref in sync with state
  const loggedTurnStartKeyRef = useRef<string | null>(null);

  const playerActionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const enemyActionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const autoBattleActionTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const clearAllActionTimeouts = useCallback(() => {
    if (playerActionTimeoutRef.current) clearTimeout(playerActionTimeoutRef.current);
    if (enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);
    if (autoBattleActionTimeoutRef.current) clearTimeout(autoBattleActionTimeoutRef.current);
    playerActionTimeoutRef.current = null;
    enemyActionTimeoutRef.current = null;
    autoBattleActionTimeoutRef.current = null;
  }, []);

  useEffect(() => { // Sync gameOverRef with store's gameOver state
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => { // Sync isAutoBattleEnabledRef with store's isAutoBattleEnabled state
    isAutoBattleEnabledRef.current = isAutoBattleEnabled;
  }, [isAutoBattleEnabled]);

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => clearAllActionTimeouts();
  }, [clearAllActionTimeouts]);


  // Context objects for utility functions
  const lifecycleContext = useMemo(() => ({
    getState: useBattleStateStore.getState,
    actions: { setGameOver, addLogMessage, setBattleOutcome, clearBattleLog, initializeBattleParties, resetBattleState },
    initialBattleSetupDoneRef, isProcessingTurnRef, isHandlingActionDelayRef, clearAllActionTimeouts,
    initialPlayerPartyIdsRef, gameOverRef,
  }), [setGameOver, addLogMessage, setBattleOutcome, clearBattleLog, initializeBattleParties, resetBattleState, clearAllActionTimeouts]);

  const turnManagerContext = useMemo(() => ({
      getState: useBattleStateStore.getState,
      actions: { addLogMessage, setTurnQueue, setCurrentTurnIndex, setRoundCount },
      currentActorForDisplayRef, isHandlingActionDelayRef, clearAllActionTimeouts,
      loggedTurnStartKeyRef, gameOverRef,
      checkAndHandleGameOverFunc: () => checkAndHandleGameOverLogic(lifecycleContext, gameDataContext),
  }), [addLogMessage, setTurnQueue, setCurrentTurnIndex, setRoundCount, clearAllActionTimeouts, lifecycleContext, gameDataContext]);

  const actionExecutorContext = useMemo(() => ({
    getState: useBattleStateStore.getState,
    actions: { addLogMessage, updateOrblingHpInParty, setIsTargeting, setShowActionButtons, setSelectedTarget },
    playerActionTimeoutRef, enemyActionTimeoutRef, isHandlingActionDelayRef,
    advanceTurnFunc: () => advanceToNextActorLogic(turnManagerContext),
    checkGameOverFunc: () => checkAndHandleGameOverLogic(lifecycleContext, gameDataContext),
  }), [addLogMessage, updateOrblingHpInParty, setIsTargeting, setShowActionButtons, setSelectedTarget, turnManagerContext, lifecycleContext, gameDataContext]);


  const checkGameOver = useCallback(() => {
    return checkAndHandleGameOverLogic(lifecycleContext, gameDataContext);
  }, [lifecycleContext, gameDataContext]);

  const advanceTurn = useCallback(() => {
    advanceToNextActorLogic(turnManagerContext);
  }, [turnManagerContext]);

  const performAttack = useCallback((attacker: Orbling, target: Orbling) => {
    performPlayerAttackLogic(attacker, target, actionExecutorContext);
  }, [actionExecutorContext]);

  const performEnemyTurn = useCallback((enemy: Orbling) => {
    performEnemyActionLogic(enemy, actionExecutorContext);
  }, [actionExecutorContext]);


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
      const currentActorForAction = getOrblingWithLatestStatsUtil(actor, playerParty, enemyParty); // Get fresh stats
      const currentTargetForAction = getOrblingWithLatestStatsUtil(randomEnemyTarget, playerParty, enemyParty);

      if (currentActorForAction?.currentHp > 0 && currentTargetForAction?.currentHp > 0 && isAutoBattleEnabledRef.current && !gameOverRef.current) {
        performAttack(currentActorForAction, currentTargetForAction);
      } else {
        addLogMessage(`Auto-battle for ${actor.name} aborted.`);
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()){
             advanceTurn();
        } else if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()){
            advanceTurn();
        }
      }
    }, AUTO_BATTLE_ACTION_DELAY);
  }, [enemyParty, playerParty, performAttack, advanceTurn, checkGameOver, addLogMessage, clearAllActionTimeouts]);


  const toggleAutoBattle = useCallback(() => {
    const newAutoBattleState = !isAutoBattleEnabledRef.current;
    setIsAutoBattleEnabled(newAutoBattleState); // This updates store and ref via useEffect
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
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current) {
           isProcessingTurnRef.current = false;
        }
      } else if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !activePlayerOrbling) {
         isProcessingTurnRef.current = false;
      }
    }
  }, [
    addLogMessage, setIsAutoBattleEnabled, setShowActionButtons, setIsTargeting,
    setSelectedTarget, setActivePlayerOrbling, initiateAutoBattleAction,
    clearAllActionTimeouts, activePlayerOrbling // activePlayerOrbling from store
  ]);

  const initializeBattleWrapper = useCallback(() => {
    clearAllActionTimeouts();
    isProcessingTurnRef.current = false;
    isHandlingActionDelayRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    initialBattleSetupDoneRef.current = false;
    loggedTurnStartKeyRef.current = null;
    setIsAutoBattleEnabled(false); // Set store state
    gameOverRef.current = null; // Reset ref, store reset in initializeBattleLogic

    const success = initializeBattleLogic(lifecycleContext, gameDataContext, toast);
    
    if (success) {
        initialBattleSetupDoneRef.current = true; // Set this immediately after successful logic
        // Defer the first turn advancement to allow React to process initial state updates
        setTimeout(() => {
            if (!gameOverRef.current) { // Check gameOverRef again before advancing
                const currentBattleSnapshot = useBattleStateStore.getState();
                const firstTurnQueue = [...currentBattleSnapshot.playerParty, ...currentBattleSnapshot.enemyParty]
                    .filter(o => o.currentHp > 0)
                    .sort((a, b) => b.spd - a.spd);

                if (firstTurnQueue.length > 0) {
                    setTurnQueue(firstTurnQueue);
                    setRoundCount(1);
                    const roundStartKey = `round-1`;
                    if (loggedTurnStartKeyRef.current !== roundStartKey) {
                       addLogMessage(`Round 1 begins!`);
                       loggedTurnStartKeyRef.current = roundStartKey;
                    }
                    setCurrentTurnIndex(0);
                    // MainTurnProcessingEffect will pick this up
                } else {
                    if (!checkGameOver()) { // This will set gameOver if needed
                        addLogMessage("No living Orblings to start the battle.");
                    }
                    if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
                }
            } else {
                 if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
            }
        }, 0);
    } else {
       if (!checkGameOver()) {
          addLogMessage("Battle initialization failed.");
       }
       if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
    }
  }, [lifecycleContext, gameDataContext, toast, setIsAutoBattleEnabled, clearAllActionTimeouts, setTurnQueue, setRoundCount, addLogMessage, setCurrentTurnIndex, checkGameOver]);


  // MAIN TURN PROCESSING useEffect
  useEffect(() => {
    if (gameOverRef.current) {
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    if (!isGameLoaded || !initialBattleSetupDoneRef.current) {
        if(isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Ensure lock is off if not ready
        return;
    }
    if (isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) return;
    
    // If already processing, or no valid turn index/round, don't re-enter, unless it's to release lock for manual player turn
    if (isProcessingTurnRef.current && !(showActionButtons && activePlayerOrbling)) return;


    const actorFromQueue = (currentTurnIndex >= 0 && currentTurnIndex < turnQueue.length) ? turnQueue[currentTurnIndex] : null;
    const actorForProcessing = actorFromQueue ? getOrblingWithLatestStatsUtil(actorFromQueue, playerParty, enemyParty) : null;
    
    currentActorForDisplayRef.current = actorForProcessing;

    if (!actorForProcessing || actorForProcessing.currentHp <= 0) {
      if (!checkGameOver()) {
          advanceTurn();
      } else {
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      }
      return;
    }

    isProcessingTurnRef.current = true; // Acquire lock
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
        initiateAutoBattleAction(actorForProcessing);
      } else {
        setShowActionButtons(true);
        setIsTargeting(false);
        setSelectedTarget(null);
        isProcessingTurnRef.current = false; // Release lock for manual input
      }
    } else { // Enemy turn
      setShowActionButtons(false);
      setIsTargeting(false);
      setSelectedTarget(null);
      performEnemyTurn(actorForProcessing);
    }
  }, [
    isGameLoaded, currentTurnIndex, roundCount, turnQueue, playerParty, enemyParty, // State from store
    setActivePlayerOrbling, setShowActionButtons, setIsTargeting, setSelectedTarget, addLogMessage, // Actions from store
    advanceTurn, initiateAutoBattleAction, performEnemyTurn, checkGameOver, showActionButtons, activePlayerOrbling
  ]);


  // Effect to sync context orbling names to battle party
  useEffect(() => {
    if (!isGameLoaded || !initialBattleSetupDoneRef.current || !playerParty.length) return;
    let namesActuallyChanged = false;
    const updatedPlayerPartyData = playerParty.map(battleOrbling => {
      const contextOrbling = contextPlayerOrblings.find(co => co.id === battleOrbling.id);
      if (contextOrbling && battleOrbling.name !== contextOrbling.name) {
        namesActuallyChanged = true;
        return { ...battleOrbling, name: contextOrbling.name };
      }
      return battleOrbling;
    });

    if (namesActuallyChanged) {
      setPlayerParty(updatedPlayerPartyData); // Update store
      setTurnQueue(prevQ => prevQ.map(qo => { // Update store's turnQueue
        if (qo.isPlayer) {
          const updatedPlayer = updatedPlayerPartyData.find(p => p.id === qo.id);
          return updatedPlayer || qo;
        }
        return qo;
      }));
      // Update refs and store activePlayerOrbling if necessary
      if (currentActorForDisplayRef.current?.isPlayer) {
        const updatedActor = updatedPlayerPartyData.find(p => p.id === currentActorForDisplayRef.current?.id);
        if (updatedActor) currentActorForDisplayRef.current = updatedActor;
      }
      if (activePlayerOrbling?.isPlayer) { // activePlayerOrbling from store
        const updatedActive = updatedPlayerPartyData.find(p => p.id === activePlayerOrbling.id);
        if (updatedActive) setActivePlayerOrbling(updatedActive); // Update store
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, playerParty, activePlayerOrbling, setPlayerParty, setTurnQueue, setActivePlayerOrbling, initialBattleSetupDoneRef]);


  // Effect to handle battle outcome
  useEffect(() => {
    if (gameOverRef.current && initialBattleSetupDoneRef.current && !battleOutcome) { // battleOutcome from store
      handleBattleOutcomeLogic(lifecycleContext, gameDataContext);
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      clearAllActionTimeouts();
    }
  }, [gameOver, battleOutcome, lifecycleContext, gameDataContext, clearAllActionTimeouts, initialBattleSetupDoneRef]); // gameOver and battleOutcome from store

  const onAttackClick = useCallback(() => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isAutoBattleEnabledRef.current) return;
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      addLogMessage("Battle system is busy. Please wait."); return;
    }
    isProcessingTurnRef.current = true; // Acquire lock
    setIsTargeting(true); // Update store
    setShowActionButtons(false); // Update store
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  }, [activePlayerOrbling, isTargeting, addLogMessage, setIsTargeting, setShowActionButtons]); // activePlayerOrbling, isTargeting from store

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabledRef.current) {
      if (isTargeting && !isAutoBattleEnabledRef.current) { // isTargeting from store
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
         setShowActionButtons(true); // Update store
         setIsTargeting(false); // Update store
      }
      return;
    }
    if (!isProcessingTurnRef.current && !isAutoBattleEnabledRef.current) {
      addLogMessage("Target selection error: Not ready for action."); return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!");
      isProcessingTurnRef.current = false;
      setIsTargeting(false); // Update store
      setShowActionButtons(true); // Update store
      return;
    }
    setSelectedTarget(target); // Update store
    performAttack(activePlayerOrbling, target);
  }, [activePlayerOrbling, isTargeting, performAttack, addLogMessage, setSelectedTarget, setIsTargeting, setShowActionButtons]); // activePlayerOrbling, isTargeting from store

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName); // This updates GameDataContext
    // Name changes will be picked up by the useEffect that syncs context names
  }, [updateContextOrblingName]);

  const currentActorForUI = useMemo(() => {
    if (!initialBattleSetupDoneRef.current || !turnQueue || currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
      return null;
    }
    const actorFromQueue = turnQueue[currentTurnIndex];
    if (!actorFromQueue) return null;
    // Ensure playerParty and enemyParty are fresh from the store for this memo
    const currentParties = useBattleStateStore.getState();
    return getOrblingWithLatestStatsUtil(actorFromQueue, currentParties.playerParty, currentParties.enemyParty) || null;
  }, [turnQueue, currentTurnIndex, initialBattleSetupDoneRef, playerParty, enemyParty]); // playerParty, enemyParty from store

  const anyProcessingLockActive = isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current;
  const isBattleFullyLoadedAndActive = isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null);


  return {
    // State from store
    playerParty, enemyParty, battleLog, turnQueue,
    activePlayerOrbling, selectedTarget, isTargeting,
    gameOver, battleOutcome, showActionButtons, roundCount,
    isAutoBattleEnabled,
    // Actions/Functions
    initializeBattle: initializeBattleWrapper,
    onAttackClick, onTargetSelect,
    updateOrblingName: updateOrblingNameInBattle,
    toggleAutoBattle,
    // Derived state for UI
    currentActorForDisplay: currentActorForUI,
    isBattleReady: isBattleFullyLoadedAndActive,
    isProcessingTurn: anyProcessingLockActive,
  };
}
