
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import type { Orbling, BattleOutcome } from "./battleState"; // Assuming these are correctly defined/exported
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
    playerParty, setPlayerParty,
    enemyParty, setEnemyParty,
    battleLog, setBattleLog,
    turnQueue, setTurnQueue,
    currentTurnIndex, setCurrentTurnIndex,
    roundCount, setRoundCount,
    gameOver, setGameOver,
    battleOutcome, setBattleOutcome,
    activePlayerOrbling, setActivePlayerOrbling,
    selectedTarget, setSelectedTarget,
    isTargeting, setIsTargeting,
    showActionButtons, setShowActionButtons,
    isAutoBattleEnabled, setIsAutoBattleEnabled,
    currentActorForDisplayRef,
    isProcessingTurnRef,
    isHandlingActionDelayRef,
    isAutoProcessingCurrentActorRef,
    initialBattleSetupDoneRef,
    initialPlayerPartyIdsRef,
    playerActionTimeoutRef,
    enemyActionTimeoutRef,
    autoBattleActionTimeoutRef,
    clearAllActionTimeouts,
  } = battleState;

  const isAutoBattleEnabledRef = useRef(isAutoBattleEnabled);

  useEffect(() => {
    isAutoBattleEnabledRef.current = isAutoBattleEnabled;
  }, [isAutoBattleEnabled]);

  const addLog = useCallback((message: string) => addLogMessageUtil(message, setBattleLog), [setBattleLog]);

  const getLatestActorStats = useCallback((actor: Orbling | undefined) => getOrblingWithLatestStatsUtil(actor, playerParty, enemyParty), [playerParty, enemyParty]);

  const checkGameOver = useCallback(() => checkAndHandleGameOverLogic(battleState, gameDataContext), [battleState, gameDataContext]);

  const advanceTurn = useCallback(() => {
    advanceToNextActorLogic(battleState, gameDataContext, checkGameOver);
    // CRITICAL CHANGE: isProcessingTurnRef.current = false is NO LONGER CALLED HERE by default.
    // It's managed by the main useEffect, gameOver effect, or initializeBattle.
  }, [battleState, gameDataContext, checkGameOver]);

  const performAttack = useCallback((attacker: Orbling, target: Orbling) => {
    performPlayerAttackLogic(attacker, target, battleState, gameDataContext, advanceTurn, checkGameOver);
  }, [battleState, gameDataContext, advanceTurn, checkGameOver]);

  const performEnemyAction = useCallback((enemy: Orbling) => {
    performEnemyActionLogic(enemy, battleState, gameDataContext, advanceTurn, checkGameOver);
  }, [battleState, gameDataContext, advanceTurn, checkGameOver]);

  const initiateAutoBattleAction = useCallback((actor: Orbling) => {
    if (gameOver || actor.currentHp <= 0 || !actor.isPlayer || !isAutoBattleEnabledRef.current) {
      if (!isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current && !checkGameOver()) {
        // If auto-battle action is aborted, ensure processing lock is released if appropriate
        // This situation should ideally be handled by advanceTurn if actor is invalid
        if (isProcessingTurnRef.current) {
            // isProcessingTurnRef.current = false; // Let advanceTurn handle this
            advanceTurn();
        }
      }
      return;
    }
    addLog(`Auto-Battle: ${actor.name} taking action...`);
    const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
    if (livingEnemies.length === 0) {
      addLog("Auto-Battle: No living enemies to target.");
      if (!isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current && !checkGameOver()) {
         if (isProcessingTurnRef.current) {
            // isProcessingTurnRef.current = false; // Let advanceTurn handle this
            advanceTurn();
        }
      }
      return;
    }
    const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];
    clearAllActionTimeouts();
    isAutoProcessingCurrentActorRef.current = true;
    autoBattleActionTimeoutRef.current = setTimeout(() => {
      isAutoProcessingCurrentActorRef.current = false;
      const currentActorForAction = getLatestActorStats(actor);
      const currentTargetForAction = getLatestActorStats(randomEnemyTarget);
      if (currentActorForAction?.currentHp > 0 && currentTargetForAction?.currentHp > 0 && isAutoBattleEnabledRef.current) {
        performAttack(currentActorForAction, currentTargetForAction);
      } else {
        addLog(`Auto-battle for ${actor.name} aborted (actor/target invalid or auto-battle off).`);
        if (!isHandlingActionDelayRef.current && !checkGameOver()) {
            if (isProcessingTurnRef.current) {
                // isProcessingTurnRef.current = false; // Let advanceTurn handle this
                advanceTurn();
            }
        }
      }
    }, AUTO_BATTLE_ACTION_DELAY);
  }, [gameOver, enemyParty, addLog, checkGameOver, advanceTurn, performAttack, getLatestActorStats, clearAllActionTimeouts, autoBattleActionTimeoutRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef, isProcessingTurnRef]);

  const initializeBattleWrapper = useCallback(() => {
    clearAllActionTimeouts();
    initialBattleSetupDoneRef.current = false; // Mark as not setup
    setIsAutoBattleEnabled(false); // Default auto-battle to OFF
    isAutoBattleEnabledRef.current = false;
    isProcessingTurnRef.current = true; // Acquire lock: Battle initialization is a process

    const success = initializeBattleLogic(battleState, gameDataContext, toast, advanceTurn);

    if (success) {
        initialBattleSetupDoneRef.current = true; // Mark setup as done
        // advanceTurn is called by initializeBattleLogic, which will manage isProcessingTurnRef based on the first actor.
        // No need to set isProcessingTurnRef.current = false here directly.
    } else {
        isProcessingTurnRef.current = false; // Failed to init, release lock
        initialBattleSetupDoneRef.current = true; // Still mark as "setup attempted"
    }
    return success;
  }, [battleState, gameDataContext, toast, advanceTurn, setIsAutoBattleEnabled, clearAllActionTimeouts, initialBattleSetupDoneRef, isProcessingTurnRef]);


  // Effect for handling side-effects of isAutoBattleEnabled changes
  useEffect(() => {
    addLog(`Auto-Battle ${isAutoBattleEnabled ? 'Enabled' : 'Disabled'}.`);
    const actor = currentActorForDisplayRef.current;

    if (isAutoBattleEnabled) {
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOver) {
        setShowActionButtons(false);
        setIsTargeting(false);
        setSelectedTarget(null);
        if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          isProcessingTurnRef.current = true; // Acquire lock
          initiateAutoBattleAction(actor);
        } else if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current && showActionButtons) {
          // If processing lock is already held (e.g. main useEffect set it for player's turn)
          // and we are transitioning from manual (showActionButtons=true) to auto.
          initiateAutoBattleAction(actor);
        }
      }
    } else { // Auto-battle turned OFF
      if (isAutoProcessingCurrentActorRef.current) {
        clearAllActionTimeouts(); // Clear pending auto-battle action
        isAutoProcessingCurrentActorRef.current = false;
      }
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOver) {
        setShowActionButtons(true);
        setActivePlayerOrbling(actor);
        setIsTargeting(false);
        // If no other delays are active, and we are truly idle for manual input, release main lock.
        if (!isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
            isProcessingTurnRef.current = false;
        }
      }
    }
  }, [isAutoBattleEnabled, gameOver, setShowActionButtons, setIsTargeting, setSelectedTarget, setActivePlayerOrbling, addLog, initiateAutoBattleAction, clearAllActionTimeouts]);


  // Main Turn Processing useEffect
  useEffect(() => {
    if (gameOver || !isGameLoaded || !initialBattleSetupDoneRef.current) {
      if (isProcessingTurnRef.current && gameOver) isProcessingTurnRef.current = false; // Ensure lock released on game over
      return;
    }
    if (isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      return; // An action or its delay is already being handled
    }
    // If a turn is already being processed for the current actor, return.
    // This check might be redundant if isProcessingTurnRef is managed perfectly, but can prevent re-entry.
    if (isProcessingTurnRef.current && currentActorForDisplayRef.current?.id === turnQueue[currentTurnIndex]?.id && turnQueue[currentTurnIndex]?.currentHp > 0) {
        return;
    }


    const actor = currentActorForDisplayRef.current;

    if (!actor || actor.currentHp <= 0) {
      if (!checkGameOver()) {
        // isProcessingTurnRef.current = false; // Let advanceTurn manage the lock
        advanceTurn();
      }
      return;
    }

    // If we've reached here, we are about to process a valid, living actor.
    // Acquire the lock if it's not already held (e.g. by auto-battle toggle effect)
    if (!isProcessingTurnRef.current) {
        isProcessingTurnRef.current = true;
    }

    setActivePlayerOrbling(actor.isPlayer ? actor : null);

    if (actor.isPlayer) {
      if (isAutoBattleEnabledRef.current) {
        // UI state for auto-battle (hiding buttons etc.) is handled by the dedicated effect for isAutoBattleEnabled.
        // This just ensures the action is initiated.
        initiateAutoBattleAction(actor);
      } else { // Manual player turn
        addLog(`It's ${actor.name}'s turn. Select an action.`);
        setShowActionButtons(true);
        setIsTargeting(false);
        isProcessingTurnRef.current = false; // Release lock: ready for manual player input
      }
    } else { // Enemy turn
      addLog(`It's enemy ${actor.name}'s turn.`);
      setShowActionButtons(false);
      setIsTargeting(false);
      performEnemyAction(actor); // This will handle its own delays and then call advanceTurn.
                                 // isProcessingTurnRef remains true during enemy action.
    }
  }, [
    gameOver, isGameLoaded, initialBattleSetupDoneRef, turnQueue, currentTurnIndex, // Core state for whose turn
    // Refs read inside: isAutoBattleEnabledRef, currentActorForDisplayRef (though its change drives this)
    // Refs mutated: isProcessingTurnRef,
    // Stable Callbacks: checkGameOver, advanceTurn, setActivePlayerOrbling, addLog, initiateAutoBattleAction, performEnemyAction,
    // State Setters: setShowActionButtons, setIsTargeting
    // isHandlingActionDelayRef, isAutoProcessingCurrentActorRef (guards)
    // Simplified dependencies - relies on currentActorForDisplayRef being updated correctly by advanceTurn
    // and this effect re-running when currentActorForDisplayRef logically points to a new actor.
    // The direct dependencies are things that define the *state* for making a decision for the *current* actor.
    // Explicitly depending on currentActorForDisplayRef.current is not standard for useEffect.
    // Instead, it relies on `turnQueue` and `currentTurnIndex` changing, which updates `currentActorForDisplayRef`.
    // This effect should run when the "logical current actor" changes or game state relevant to processing that actor changes.
  ]);


  const onAttackClick = useCallback(() => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isAutoBattleEnabledRef.current) return;
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
        addLog("Battle system is busy. Please wait."); return;
    }
    isProcessingTurnRef.current = true; // Acquire lock for player's manual action sequence
    setIsTargeting(true);
    setShowActionButtons(false);
    addLog(`${activePlayerOrbling.name}, select a target to attack.`);
  }, [gameOver, activePlayerOrbling, isTargeting, addLog, setIsTargeting, setShowActionButtons, isProcessingTurnRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef]);

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabledRef.current) {
      if (isTargeting && !isAutoBattleEnabledRef.current) isProcessingTurnRef.current = false; // Release lock if targeting aborted
      return;
    }
    // isProcessingTurnRef.current should already be true if onAttackClick was successful
    if (!isProcessingTurnRef.current && !isAutoBattleEnabledRef.current) {
        // This case should ideally not happen if onAttackClick sets the lock
        addLog("Target selection error: Not ready for action.");
        return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLog("Cannot target your own team members for an attack!");
      isProcessingTurnRef.current = false; // Release lock
      setIsTargeting(false); // Reset targeting
      setShowActionButtons(true); // Show buttons again
      return;
    }
    setSelectedTarget(target);
    performAttack(activePlayerOrbling, target); // performAttack will handle its delay and then advanceTurn
                                                // isProcessingTurnRef remains true through performAttack and its delay.
                                                // advanceTurn will then manage it.
  }, [gameOver, activePlayerOrbling, isTargeting, performAttack, addLog, setSelectedTarget, setIsTargeting, setShowActionButtons, isProcessingTurnRef]);

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName);
    const nameTrimmed = newName.trim() || "Orbling";
    setPlayerParty(prev => prev.map(o => o.id === orblingId ? { ...o, name: nameTrimmed } : o));
    setTurnQueue(prev => prev.map(o => o.id === orblingId && o.isPlayer ? { ...o, name: nameTrimmed } : o));
    if (currentActorForDisplayRef.current?.id === orblingId && currentActorForDisplayRef.current.isPlayer) {
      currentActorForDisplayRef.current = { ...currentActorForDisplayRef.current, name: nameTrimmed };
    }
    if (activePlayerOrbling?.id === orblingId && activePlayerOrbling.isPlayer) {
      setActivePlayerOrbling(prev => prev ? { ...prev, name: nameTrimmed } : null);
    }
  }, [updateContextOrblingName, setPlayerParty, setTurnQueue, activePlayerOrbling, setActivePlayerOrbling]);

  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current) {
      handleBattleOutcomeLogic(battleState, gameDataContext);
      isProcessingTurnRef.current = false; // Release lock when game is truly over and rewards processed
      clearAllActionTimeouts(); // Ensure all pending actions are cleared
    }
  }, [gameOver, initialBattleSetupDoneRef, battleState, gameDataContext, clearAllActionTimeouts, isProcessingTurnRef]);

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
        setTurnQueue(prevQ => prevQ.map(qo => {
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
            setActivePlayerOrbling(prev => prev ? { ...prev, name: newName } : null);
          }
        }
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, initialBattleSetupDoneRef, playerParty, setPlayerParty, setTurnQueue, activePlayerOrbling, setActivePlayerOrbling]);

  const currentActorForUI = useMemo(() => {
    if (!turnQueue || currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length || !initialBattleSetupDoneRef.current) {
      return null;
    }
    const actorFromQueue = turnQueue[currentTurnIndex];
    if (!actorFromQueue) return null;
    const sourceParty = actorFromQueue.isPlayer ? playerParty : enemyParty;
    return sourceParty.find(o => o.id === actorFromQueue.id) || actorFromQueue;
  }, [turnQueue, currentTurnIndex, playerParty, enemyParty, initialBattleSetupDoneRef]);

  useEffect(() => clearAllActionTimeouts, [clearAllActionTimeouts]);

  const toggleAutoBattleCallback = useCallback(() => {
    setIsAutoBattleEnabled(prev => !prev);
  }, [setIsAutoBattleEnabled]);

  const isProcessingAnyAction = isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current;

  return {
    playerParty, enemyParty, battleLog, turnQueue,
    activePlayerOrbling, selectedTarget, isTargeting,
    gameOver, battleOutcome, showActionButtons, roundCount,
    initializeBattle: initializeBattleWrapper,
    onAttackClick, onTargetSelect,
    currentActorForDisplay: currentActorForUI,
    updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null),
    isAutoBattleEnabled,
    toggleAutoBattle: toggleAutoBattleCallback,
    isProcessingTurn: isProcessingAnyAction,
  };
}
