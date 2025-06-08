
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { useBattleStateStore, type Orbling, type BattleOutcome } from "@/services/BattleStateService";
import { getOrblingWithLatestStatsUtil } from "./battleUtils";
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

  const battleStore = useBattleStateStore();
  const {
    playerParty, enemyParty, battleLog, turnQueue, currentTurnIndex, roundCount,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled,
    addLogMessage, setTurnQueue, setCurrentTurnIndex, setRoundCount,
    setGameOver, setBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
    updateOrblingHpInParty, setPlayerParty, setEnemyParty, clearBattleLog, initializeBattleParties, resetBattleState,
  } = battleStore;

  const currentActorForDisplayRef = useRef<Orbling | null>(null);
  const isProcessingTurnRef = useRef(false);
  const isHandlingActionDelayRef = useRef(false);
  const isAutoProcessingCurrentActorRef = useRef(false);
  const initialBattleSetupDoneRef = useRef(false);
  const initialPlayerPartyIdsRef = useRef<number[]>([]);
  const isAutoBattleEnabledRef = useRef(isAutoBattleEnabled);
  const gameOverRef = useRef(gameOver);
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

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => {
    isAutoBattleEnabledRef.current = isAutoBattleEnabled;
  }, [isAutoBattleEnabled]);

  useEffect(() => {
    return () => clearAllActionTimeouts();
  }, [clearAllActionTimeouts]);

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
    const currentParties = useBattleStateStore.getState(); // Get latest parties for targeting
    const livingEnemies = currentParties.enemyParty.filter(o => o.currentHp > 0);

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
      const latestActorState = useBattleStateStore.getState();
      const currentActorForAction = getOrblingWithLatestStatsUtil(actor, latestActorState.playerParty, latestActorState.enemyParty);
      const currentTargetForAction = getOrblingWithLatestStatsUtil(randomEnemyTarget, latestActorState.playerParty, latestActorState.enemyParty);

      if (currentActorForAction?.currentHp > 0 && currentTargetForAction?.currentHp > 0 && isAutoBattleEnabledRef.current && !gameOverRef.current) {
        performAttack(currentActorForAction, currentTargetForAction);
      } else {
        addLogMessage(`Auto-battle for ${actor.name} aborted.`);
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
          advanceTurn();
        } else if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
          advanceTurn();
        }
      }
    }, AUTO_BATTLE_ACTION_DELAY);
  }, [performAttack, advanceTurn, checkGameOver, addLogMessage, clearAllActionTimeouts]);

  const toggleAutoBattle = useCallback(() => {
    const newAutoBattleState = !isAutoBattleEnabledRef.current;
    setIsAutoBattleEnabled(newAutoBattleState);
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);

    const storeState = useBattleStateStore.getState();
    const actor = storeState.activePlayerOrbling; // Use activePlayerOrbling from store for consistency

    if (newAutoBattleState) {
      setShowActionButtons(false);
      setIsTargeting(false);
      setSelectedTarget(null);
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          isProcessingTurnRef.current = true;
          initiateAutoBattleAction(actor);
        }
      }
    } else {
      clearAllActionTimeouts();
      isAutoProcessingCurrentActorRef.current = false;
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        setShowActionButtons(true);
        // setActivePlayerOrbling(actor); // Already set if it's their turn
        setIsTargeting(false);
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current) {
          isProcessingTurnRef.current = false;
        }
      } else if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !storeState.activePlayerOrbling) {
        isProcessingTurnRef.current = false;
      }
    }
  }, [addLogMessage, setIsAutoBattleEnabled, setShowActionButtons, setIsTargeting, setSelectedTarget, initiateAutoBattleAction, clearAllActionTimeouts]);

  const initializeBattleWrapper = useCallback(() => {
    clearAllActionTimeouts();
    isProcessingTurnRef.current = false;
    isHandlingActionDelayRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    initialBattleSetupDoneRef.current = false;
    loggedTurnStartKeyRef.current = null;
    setIsAutoBattleEnabled(false); // Default to off
    // gameOverRef is reset by initializeBattleLogic via setGameOver

    const success = initializeBattleLogic(lifecycleContext, gameDataContext, toast);

    if (success) {
      initialBattleSetupDoneRef.current = true;
      setTimeout(() => {
        if (!gameOverRef.current) {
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
          } else {
            if (!checkGameOver()) {
              addLogMessage("No living Orblings to start the battle.");
            }
            if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
          }
        } else {
          if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
        }
      }, 0);
      return true; // Propagate success
    } else {
      // initializeBattleLogic already handles logging/toasting for specific failures
      // and setting gameOver state + ref.
      // We just ensure the processing lock is off if we're not proceeding.
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return false; // Propagate failure
    }
  }, [lifecycleContext, gameDataContext, toast, setIsAutoBattleEnabled, clearAllActionTimeouts, setTurnQueue, setRoundCount, addLogMessage, setCurrentTurnIndex, checkGameOver]);

  useEffect(() => {
    if (gameOverRef.current) {
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    if (!isGameLoaded || !initialBattleSetupDoneRef.current) {
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    if (isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) return;
    
    const storeSnapshot = useBattleStateStore.getState(); // Use latest store state
    if (isProcessingTurnRef.current && !(storeSnapshot.showActionButtons && storeSnapshot.activePlayerOrbling)) return;

    const actorFromQueue = (storeSnapshot.currentTurnIndex >= 0 && storeSnapshot.currentTurnIndex < storeSnapshot.turnQueue.length) ? storeSnapshot.turnQueue[storeSnapshot.currentTurnIndex] : null;
    const actorForProcessing = actorFromQueue ? getOrblingWithLatestStatsUtil(actorFromQueue, storeSnapshot.playerParty, storeSnapshot.enemyParty) : null;
    
    currentActorForDisplayRef.current = actorForProcessing;

    if (!actorForProcessing || actorForProcessing.currentHp <= 0) {
      if (!checkGameOver()) {
        advanceTurn();
      } else {
        if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      }
      return;
    }

    isProcessingTurnRef.current = true;
    setActivePlayerOrbling(actorForProcessing.isPlayer ? actorForProcessing : null);

    const turnKey = `${storeSnapshot.roundCount}-${actorForProcessing.id}`;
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
        isProcessingTurnRef.current = false;
      }
    } else {
      setShowActionButtons(false);
      setIsTargeting(false);
      setSelectedTarget(null);
      performEnemyTurn(actorForProcessing);
    }
  }, [
    isGameLoaded, currentTurnIndex, roundCount, turnQueue, playerParty, enemyParty, gameOver, showActionButtons, activePlayerOrbling, // Store states as deps
    setActivePlayerOrbling, setShowActionButtons, setIsTargeting, setSelectedTarget, addLogMessage, // Store actions as deps
    advanceTurn, initiateAutoBattleAction, performEnemyTurn, checkGameOver // Callbacks
  ]);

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
      setPlayerParty(updatedPlayerPartyData);
      setTurnQueue(prevQ => prevQ.map(qo => {
        if (qo.isPlayer) {
          const updatedPlayer = updatedPlayerPartyData.find(p => p.id === qo.id);
          return updatedPlayer || qo;
        }
        return qo;
      }));
      if (currentActorForDisplayRef.current?.isPlayer) {
        const updatedActor = updatedPlayerPartyData.find(p => p.id === currentActorForDisplayRef.current?.id);
        if (updatedActor) currentActorForDisplayRef.current = updatedActor;
      }
      if (activePlayerOrbling?.isPlayer) {
        const updatedActive = updatedPlayerPartyData.find(p => p.id === activePlayerOrbling.id);
        if (updatedActive) setActivePlayerOrbling(updatedActive);
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, playerParty, activePlayerOrbling, setPlayerParty, setTurnQueue, setActivePlayerOrbling, initialBattleSetupDoneRef]);

  useEffect(() => {
    if (gameOverRef.current && initialBattleSetupDoneRef.current && !battleOutcome) {
      handleBattleOutcomeLogic(lifecycleContext, gameDataContext);
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      clearAllActionTimeouts();
    }
  }, [gameOver, battleOutcome, lifecycleContext, gameDataContext, clearAllActionTimeouts, initialBattleSetupDoneRef]);

  const onAttackClick = useCallback(() => {
    const storeState = useBattleStateStore.getState();
    if (gameOverRef.current || !storeState.activePlayerOrbling || storeState.activePlayerOrbling.currentHp <= 0 || storeState.isTargeting || isAutoBattleEnabledRef.current) return;
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      addLogMessage("Battle system is busy. Please wait."); return;
    }
    isProcessingTurnRef.current = true;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${storeState.activePlayerOrbling.name}, select a target to attack.`);
  }, [addLogMessage, setIsTargeting, setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
    const storeState = useBattleStateStore.getState();
    if (gameOverRef.current || !storeState.activePlayerOrbling || storeState.activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !storeState.isTargeting || isAutoBattleEnabledRef.current) {
      if (storeState.isTargeting && !isAutoBattleEnabledRef.current) {
        if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
        setShowActionButtons(true);
        setIsTargeting(false);
      }
      return;
    }
    
    if (target.isPlayer === storeState.activePlayerOrbling.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!");
      // isProcessingTurnRef.current should be released if we don't proceed with an attack
      if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }
    // No need to acquire lock here if onAttackClick already did, but ensure it's eventually released.
    // The performAttack->advanceTurn path handles releasing its locks or continuing processing.
    setSelectedTarget(target);
    performAttack(storeState.activePlayerOrbling, target); 
  }, [performAttack, addLogMessage, setSelectedTarget, setIsTargeting, setShowActionButtons]);

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName);
  }, [updateContextOrblingName]);

  const currentActorForUI = useMemo(() => {
    const storeSnapshot = useBattleStateStore.getState();
    if (!initialBattleSetupDoneRef.current || !storeSnapshot.turnQueue || storeSnapshot.currentTurnIndex < 0 || storeSnapshot.currentTurnIndex >= storeSnapshot.turnQueue.length) {
      return null;
    }
    const actorFromQueue = storeSnapshot.turnQueue[storeSnapshot.currentTurnIndex];
    if (!actorFromQueue) return null;
    return getOrblingWithLatestStatsUtil(actorFromQueue, storeSnapshot.playerParty, storeSnapshot.enemyParty) || null;
  }, [turnQueue, currentTurnIndex, initialBattleSetupDoneRef, playerParty, enemyParty]); // Depends on store values

  const anyProcessingLockActive = isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current;
  
  // Use store states for isBattleFullyLoadedAndActive decision
  const isBattleFullyLoadedAndActive = useMemo(() => {
    const storeState = useBattleStateStore.getState();
    return isGameLoaded && 
           initialBattleSetupDoneRef.current && 
           (storeState.playerParty.length > 0 || storeState.enemyParty.length > 0 || storeState.gameOver !== null);
  }, [isGameLoaded, playerParty, enemyParty, gameOver]); // Depends on store states and refs

  return {
    playerParty, enemyParty, battleLog, turnQueue,
    activePlayerOrbling, selectedTarget, isTargeting,
    gameOver, battleOutcome, showActionButtons, roundCount,
    isAutoBattleEnabled,
    initializeBattle: initializeBattleWrapper,
    onAttackClick, onTargetSelect,
    updateOrblingName: updateOrblingNameInBattle,
    toggleAutoBattle,
    currentActorForDisplay: currentActorForUI,
    isBattleReady: isBattleFullyLoadedAndActive,
    isProcessingTurn: anyProcessingLockActive,
  };
}

    