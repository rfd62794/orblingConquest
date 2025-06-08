
"use client";

import { useEffect, useCallback, useMemo } from "react";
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

    currentActorForDisplayRef, isProcessingTurnRef, isHandlingActionDelayRef,
    isAutoProcessingCurrentActorRef, initialBattleSetupDoneRef, initialPlayerPartyIdsRef,
    isAutoBattleEnabledRef, gameOverRef, loggedTurnStartKeyRef,

    playerActionTimeoutRef, enemyActionTimeoutRef, autoBattleActionTimeoutRef,
    clearAllActionTimeouts,
  } = battleState;

  // Expose state setters through a stable object if needed by child components,
  // but prefer passing specific setters to utility functions.
  const battleStateSetters = useMemo(() => ({
    setPlayerParty: battleState.setPlayerParty,
    setEnemyParty: battleState.setEnemyParty,
    setBattleLog: battleState.setBattleLog,
    setTurnQueue: battleState.setTurnQueue,
    setCurrentTurnIndex: battleState.setCurrentTurnIndex,
    setRoundCount: battleState.setRoundCount,
    setGameOver: battleState.setGameOver,
    setBattleOutcome: battleState.setBattleOutcome,
    setActivePlayerOrbling: battleState.setActivePlayerOrbling,
    setSelectedTarget: battleState.setSelectedTarget,
    setIsTargeting: battleState.setIsTargeting,
    setShowActionButtons: battleState.setShowActionButtons,
    setIsAutoBattleEnabled: battleState.setIsAutoBattleEnabled,
  }), [battleState.setPlayerParty, battleState.setEnemyParty, battleState.setBattleLog, battleState.setTurnQueue,
      battleState.setCurrentTurnIndex, battleState.setRoundCount, battleState.setGameOver, battleState.setBattleOutcome,
      battleState.setActivePlayerOrbling, battleState.setSelectedTarget, battleState.setIsTargeting,
      battleState.setShowActionButtons, battleState.setIsAutoBattleEnabled]);


  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver, gameOverRef]); // gameOverRef is stable, only gameOver changes

  // --- Core Battle Logic Callbacks ---

  const addLogMessage = useCallback((message: string) => {
    addLogMessageUtil(message, battleStateSetters.setBattleLog);
  }, [battleStateSetters.setBattleLog]);

  const checkGameOver = useCallback(() => {
    return checkAndHandleGameOverLogic(battleState, gameDataContext, addLogMessage);
  }, [battleState, gameDataContext, addLogMessage]);

  const advanceTurn = useCallback(() => {
    advanceToNextActorLogic(battleState, gameDataContext, checkGameOver, addLogMessage);
  }, [battleState, gameDataContext, checkGameOver, addLogMessage]);

  const performAttack = useCallback((attacker: Orbling, target: Orbling) => {
    performPlayerAttackLogic(attacker, target, battleState, gameDataContext, advanceTurn, checkGameOver, addLogMessage);
  }, [battleState, gameDataContext, advanceTurn, checkGameOver, addLogMessage]);

  const performEnemyTurn = useCallback((enemy: Orbling) => {
    performEnemyActionLogic(enemy, battleState, gameDataContext, advanceTurn, checkGameOver, addLogMessage);
  }, [battleState, gameDataContext, advanceTurn, checkGameOver, addLogMessage]);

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
  }, [enemyParty, playerParty, performAttack, advanceTurn, checkGameOver, addLogMessage, clearAllActionTimeouts, autoBattleActionTimeoutRef]); // Refs don't need to be in deps

  const initializeBattleWrapper = useCallback(() => {
    clearAllActionTimeouts();
    isProcessingTurnRef.current = false;
    isHandlingActionDelayRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    initialBattleSetupDoneRef.current = false;
    loggedTurnStartKeyRef.current = null; // Reset for new battle
    battleStateSetters.setIsAutoBattleEnabled(false);
    isAutoBattleEnabledRef.current = false;

    const success = initializeBattleLogic(battleState, gameDataContext, toast, addLogMessage);

    if (success) {
      initialBattleSetupDoneRef.current = true;
      setTimeout(() => {
        if (!gameOverRef.current) {
          if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
            isProcessingTurnRef.current = true;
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
  }, [battleState, gameDataContext, toast, advanceTurn, addLogMessage, clearAllActionTimeouts, battleStateSetters.setIsAutoBattleEnabled]); // Refs don't need to be in deps

  // --- useEffect Hooks for Battle Flow and State Synchronization ---

  // Main Turn Processing Effect
  useEffect(() => {
    if (gameOverRef.current) {
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    if (!isGameLoaded || !initialBattleSetupDoneRef.current) return;
    if (isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) return;

    const actor = currentActorForDisplayRef.current;

    if (!actor || actor.currentHp <= 0) {
      if (!checkGameOver()) {
        if (!isProcessingTurnRef.current) isProcessingTurnRef.current = true;
        advanceTurn();
      } else {
        if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      }
      return;
    }

    if (!isProcessingTurnRef.current) isProcessingTurnRef.current = true;
    
    battleStateSetters.setActivePlayerOrbling(actor.isPlayer ? actor : null);
    const turnKey = `${roundCount}-${actor.id}`;

    if (actor.isPlayer) {
      if (loggedTurnStartKeyRef.current !== turnKey) {
        addLogMessage(`It's ${actor.name}'s turn. Select an action.`);
        loggedTurnStartKeyRef.current = turnKey;
      }
      if (isAutoBattleEnabledRef.current) {
        initiateAutoBattleAction(actor);
      } else {
        battleStateSetters.setShowActionButtons(true);
        battleStateSetters.setIsTargeting(false);
        if (isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Release lock for manual input
      }
    } else { // Enemy turn
      if (loggedTurnStartKeyRef.current !== turnKey) {
        addLogMessage(`It's enemy ${actor.name}'s turn.`);
        loggedTurnStartKeyRef.current = turnKey;
      }
      performEnemyTurn(actor); // This will handle its own delay and then call advanceTurn
    }
  }, [
    isGameLoaded,
    currentTurnIndex, // currentActorForDisplayRef is a ref, so listen to its constituents indirectly
    turnQueue, playerParty, enemyParty, roundCount, // For currentActorForUI and turnKey
    // Refs read: gameOverRef, initialBattleSetupDoneRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef, isAutoBattleEnabledRef, loggedTurnStartKeyRef
    // Callbacks:
    advanceTurn, initiateAutoBattleAction, performEnemyTurn, checkGameOver, addLogMessage,
    battleStateSetters.setActivePlayerOrbling, battleStateSetters.setShowActionButtons, battleStateSetters.setIsTargeting,
  ]);


  // Effect for Auto-Battle Side Effects (UI changes, initiating actions)
  useEffect(() => {
    isAutoBattleEnabledRef.current = isAutoBattleEnabled; // Sync ref with state
    addLogMessage(`Auto-Battle ${isAutoBattleEnabled ? 'Enabled' : 'Disabled'}.`);
    const actor = currentActorForDisplayRef.current;

    if (isAutoBattleEnabled) {
      battleStateSetters.setShowActionButtons(false);
      battleStateSetters.setIsTargeting(false);
      battleStateSetters.setSelectedTarget(null);
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          isProcessingTurnRef.current = true;
          initiateAutoBattleAction(actor);
        }
      }
    } else { // Auto-battle turned OFF
      if (isAutoProcessingCurrentActorRef.current) {
        clearAllActionTimeouts();
        isAutoProcessingCurrentActorRef.current = false;
      }
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        battleStateSetters.setShowActionButtons(true);
        battleStateSetters.setActivePlayerOrbling(actor);
        battleStateSetters.setIsTargeting(false);
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          isProcessingTurnRef.current = false;
        }
      }
    }
  }, [isAutoBattleEnabled, addLogMessage, battleStateSetters, initiateAutoBattleAction, clearAllActionTimeouts]); // Refs are not dependencies


  // Game Over Outcome Processing
  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current && !battleOutcome) {
      handleBattleOutcomeLogic(battleState, gameDataContext, addLogMessage);
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      clearAllActionTimeouts();
    }
  }, [gameOver, battleOutcome, battleState, gameDataContext, addLogMessage, clearAllActionTimeouts]);

  // Synchronize Orbling names from GameDataContext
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
        battleStateSetters.setPlayerParty(newPlayerParty);
        battleStateSetters.setTurnQueue(prevQ => prevQ.map(qo => {
          if (qo.isPlayer) {
            const newName = newPlayerParty.find(p => p.id === qo.id)?.name;
            return newName && qo.name !== newName ? { ...qo, name: newName } : qo;
          } return qo;
        }));
        if (currentActorForDisplayRef.current?.isPlayer) {
          const newName = newPlayerParty.find(p => p.id === currentActorForDisplayRef.current?.id)?.name;
          if (newName && currentActorForDisplayRef.current.name !== newName) {
            currentActorForDisplayRef.current = { ...currentActorForDisplayRef.current, name: newName };
          }
        }
        if (activePlayerOrbling?.isPlayer) {
          const newName = newPlayerParty.find(p => p.id === activePlayerOrbling.id)?.name;
          if (newName && activePlayerOrbling.name !== newName) {
            battleStateSetters.setActivePlayerOrbling(prev => prev ? { ...prev, name: newName } : null);
          }
        }
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, playerParty, activePlayerOrbling, battleStateSetters]); // Refs not in deps

  // --- UI Interaction Callbacks ---
  const onAttackClick = useCallback(() => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isAutoBattleEnabledRef.current) return;
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      addLogMessage("Battle system is busy. Please wait."); return;
    }
    isProcessingTurnRef.current = true;
    battleStateSetters.setIsTargeting(true);
    battleStateSetters.setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  }, [activePlayerOrbling, isTargeting, addLogMessage, battleStateSetters]); // Refs not in deps

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabledRef.current) {
      if (isTargeting && !isAutoBattleEnabledRef.current) {
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
         battleStateSetters.setShowActionButtons(true);
         battleStateSetters.setIsTargeting(false);
      }
      return;
    }
    if (!isProcessingTurnRef.current && !isAutoBattleEnabledRef.current) {
      addLogMessage("Target selection error: Not ready for action."); return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!");
      isProcessingTurnRef.current = false;
      battleStateSetters.setIsTargeting(false);
      battleStateSetters.setShowActionButtons(true);
      return;
    }
    battleStateSetters.setSelectedTarget(target);
    performAttack(activePlayerOrbling, target);
  }, [activePlayerOrbling, isTargeting, performAttack, addLogMessage, battleStateSetters]); // Refs not in deps

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName);
  }, [updateContextOrblingName]);

  const currentActorForUI = useMemo(() => {
    if (!initialBattleSetupDoneRef.current || !turnQueue || currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
      return null;
    }
    const actorFromQueue = turnQueue[currentTurnIndex];
    if (!actorFromQueue) return null;
    return getOrblingWithLatestStatsUtil(actorFromQueue, playerParty, enemyParty) || null;
  }, [turnQueue, currentTurnIndex, playerParty, enemyParty, initialBattleSetupDoneRef]); // initialBattleSetupDoneRef is a ref, access .current

  const isBattleFullyLoadedAndActive = isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null);
  const anyProcessingLockActive = isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current;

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
    toggleAutoBattle: battleStateSetters.setIsAutoBattleEnabled,
    isProcessingTurn: anyProcessingLockActive,
  };
}
