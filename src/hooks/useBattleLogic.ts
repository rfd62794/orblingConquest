
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { useBattleStateStore, type Orbling, type BattleOutcome } from "@/services/BattleStateService";
import { getOrblingWithLatestStatsUtil } from "./battleUtils";
import { advanceToNextActorLogic } from "./turnManager";
import { performPlayerAttackLogic, performEnemyActionLogic } from "./actionExecutor";
import { initializeBattleLogic, checkAndHandleGameOverLogic, handleBattleOutcomeLogic, type InitializeBattleResult } from "./battleLifecycle";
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
    const currentParties = useBattleStateStore.getState();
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
    battleStore.setIsAutoBattleEnabled(newAutoBattleState); // Update store state
    isAutoBattleEnabledRef.current = newAutoBattleState; // Sync ref

    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);

    const storeState = useBattleStateStore.getState();
    const actor = storeState.activePlayerOrbling;

    if (newAutoBattleState) {
      battleStore.setShowActionButtons(false);
      battleStore.setIsTargeting(false);
      battleStore.setSelectedTarget(null);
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
        battleStore.setShowActionButtons(true);
        // battleStore.setActivePlayerOrbling(actor); // Already set if it's their turn
        battleStore.setIsTargeting(false);
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current) {
          isProcessingTurnRef.current = false;
        }
      } else if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !storeState.activePlayerOrbling) {
        isProcessingTurnRef.current = false;
      }
    }
  }, [addLogMessage, battleStore, initiateAutoBattleAction, clearAllActionTimeouts]);


  const initializeBattleWrapper = useCallback((): boolean => {
    clearAllActionTimeouts();
    isProcessingTurnRef.current = false;
    isHandlingActionDelayRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    initialBattleSetupDoneRef.current = false;
    loggedTurnStartKeyRef.current = null;
    battleStore.setIsAutoBattleEnabled(false);

    const initialPartiesResult: InitializeBattleResult = initializeBattleLogic(lifecycleContext, gameDataContext, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      battleStore.initializeBattleParties(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      initialBattleSetupDoneRef.current = true;

      setTimeout(() => {
        if (!gameOverRef.current) { // Check gameOverRef *after* initializeBattleParties could set it via resetBattleState
          const firstTurnQueue = [...initialPartiesResult.playerParty!, ...initialPartiesResult.enemyParty!]
            .filter(o => o.currentHp > 0)
            .sort((a, b) => b.spd - a.spd);

          if (firstTurnQueue.length > 0) {
            battleStore.setTurnQueue(firstTurnQueue);
            battleStore.setRoundCount(1);
            const roundStartKey = `round-1`;
            if (loggedTurnStartKeyRef.current !== roundStartKey) {
              battleStore.addLogMessage(`Round 1 begins!`);
              loggedTurnStartKeyRef.current = roundStartKey;
            }
            battleStore.setCurrentTurnIndex(0);
          } else {
            if (!checkGameOver()) { // checkGameOver can set gameOverRef
              battleStore.addLogMessage("No living Orblings to start the battle.");
            }
             if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
          }
        } else {
             if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
        }
      }, 0);
      return true;
    } else {
      if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return false;
    }
  }, [lifecycleContext, gameDataContext, toast, battleStore, clearAllActionTimeouts, checkGameOver]);

  useEffect(() => { // mainTurnProcessingEffect
    if (gameOverRef.current) {
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    if (!isGameLoaded || !initialBattleSetupDoneRef.current) {
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    if (isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) return;
    
    const storeSnapshot = useBattleStateStore.getState();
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
    battleStore.setActivePlayerOrbling(actorForProcessing.isPlayer ? actorForProcessing : null);

    const turnKey = `${storeSnapshot.roundCount}-${actorForProcessing.id}`;
    if (loggedTurnStartKeyRef.current !== turnKey) {
      battleStore.addLogMessage(`${actorForProcessing.isPlayer ? '' : 'Enemy '}${actorForProcessing.name}'s turn.`);
      loggedTurnStartKeyRef.current = turnKey;
    }

    if (actorForProcessing.isPlayer) {
      if (isAutoBattleEnabledRef.current) {
        battleStore.setShowActionButtons(false);
        battleStore.setIsTargeting(false);
        battleStore.setSelectedTarget(null);
        initiateAutoBattleAction(actorForProcessing);
      } else {
        battleStore.setShowActionButtons(true);
        battleStore.setIsTargeting(false);
        battleStore.setSelectedTarget(null);
        isProcessingTurnRef.current = false;
      }
    } else {
      battleStore.setShowActionButtons(false);
      battleStore.setIsTargeting(false);
      battleStore.setSelectedTarget(null);
      performEnemyTurn(actorForProcessing);
    }
  }, [
    isGameLoaded, currentTurnIndex, roundCount, turnQueue, playerParty, enemyParty, gameOver, showActionButtons, activePlayerOrbling, // Store states
    battleStore, // Direct store actions
    advanceTurn, initiateAutoBattleAction, performEnemyTurn, checkGameOver // Callbacks
  ]);

  useEffect(() => { // Sync player orbling names from GameDataContext to battle state
    if (!isGameLoaded || !initialBattleSetupDoneRef.current || !battleStore.playerParty.length) return;
    let namesActuallyChanged = false;
    const updatedPlayerPartyData = battleStore.playerParty.map(battleOrbling => {
      const contextOrbling = contextPlayerOrblings.find(co => co.id === battleOrbling.id);
      if (contextOrbling && battleOrbling.name !== contextOrbling.name) {
        namesActuallyChanged = true;
        return { ...battleOrbling, name: contextOrbling.name };
      }
      return battleOrbling;
    });

    if (namesActuallyChanged) {
      battleStore.setPlayerParty(updatedPlayerPartyData);
      battleStore.setTurnQueue(prevQ => prevQ.map(qo => {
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
       const currentActivePlayer = battleStore.activePlayerOrbling;
      if (currentActivePlayer?.isPlayer) {
        const updatedActive = updatedPlayerPartyData.find(p => p.id === currentActivePlayer.id);
        if (updatedActive) battleStore.setActivePlayerOrbling(updatedActive);
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, battleStore]); // Removed playerParty, activePlayerOrbling from deps here

  useEffect(() => { // Handle battle outcome logic
    if (gameOverRef.current && initialBattleSetupDoneRef.current && !battleStore.battleOutcome) {
      handleBattleOutcomeLogic(lifecycleContext, gameDataContext);
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      clearAllActionTimeouts();
    }
  }, [gameOver, battleStore.battleOutcome, lifecycleContext, gameDataContext, clearAllActionTimeouts]);

  const onAttackClick = useCallback(() => {
    const storeState = useBattleStateStore.getState();
    if (gameOverRef.current || !storeState.activePlayerOrbling || storeState.activePlayerOrbling.currentHp <= 0 || storeState.isTargeting || isAutoBattleEnabledRef.current) return;
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      addLogMessage("Battle system is busy. Please wait."); return;
    }
    isProcessingTurnRef.current = true;
    battleStore.setIsTargeting(true);
    battleStore.setShowActionButtons(false);
    battleStore.addLogMessage(`${storeState.activePlayerOrbling.name}, select a target to attack.`);
  }, [addLogMessage, battleStore]);

  const onTargetSelect = useCallback((target: Orbling) => {
    const storeState = useBattleStateStore.getState();
    if (gameOverRef.current || !storeState.activePlayerOrbling || storeState.activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !storeState.isTargeting || isAutoBattleEnabledRef.current) {
      if (storeState.isTargeting && !isAutoBattleEnabledRef.current) {
        if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
        battleStore.setShowActionButtons(true);
        battleStore.setIsTargeting(false);
      }
      return;
    }
    
    if (target.isPlayer === storeState.activePlayerOrbling.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!");
      if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      battleStore.setIsTargeting(false);
      battleStore.setShowActionButtons(true);
      return;
    }
    battleStore.setSelectedTarget(target);
    performAttack(storeState.activePlayerOrbling, target); 
  }, [performAttack, addLogMessage, battleStore]);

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
  }, [turnQueue, currentTurnIndex, playerParty, enemyParty]);

  const anyProcessingLockActive = isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current;
  
  const isBattleFullyLoadedAndActive = useMemo(() => {
    const storeState = useBattleStateStore.getState();
    return isGameLoaded && 
           initialBattleSetupDoneRef.current && 
           (storeState.playerParty.length > 0 || storeState.enemyParty.length > 0 || storeState.gameOver !== null);
  }, [isGameLoaded, playerParty, enemyParty, gameOver]);

  return {
    playerParty: battleStore.playerParty, // Ensure direct access to store state for UI
    enemyParty: battleStore.enemyParty,
    battleLog: battleStore.battleLog,
    turnQueue: battleStore.turnQueue,
    activePlayerOrbling: battleStore.activePlayerOrbling,
    selectedTarget: battleStore.selectedTarget,
    isTargeting: battleStore.isTargeting,
    gameOver: battleStore.gameOver,
    battleOutcome: battleStore.battleOutcome,
    showActionButtons: battleStore.showActionButtons,
    roundCount: battleStore.roundCount,
    isAutoBattleEnabled: battleStore.isAutoBattleEnabled,
    initializeBattle: initializeBattleWrapper,
    onAttackClick, onTargetSelect,
    updateOrblingName: updateOrblingNameInBattle,
    toggleAutoBattle,
    currentActorForDisplay: currentActorForUI,
    isBattleReady: isBattleFullyLoadedAndActive,
    isProcessingTurn: anyProcessingLockActive,
  };
}
