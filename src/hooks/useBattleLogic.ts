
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

  const addLog = useCallback((message: string) => addLogMessageUtil(message, setBattleLog), [setBattleLog]);
  const getLatestActorStats = useCallback((actor: Orbling | undefined) => getOrblingWithLatestStatsUtil(actor, playerParty, enemyParty), [playerParty, enemyParty]);
  const checkGameOver = useCallback(() => checkAndHandleGameOverLogic(battleState, gameDataContext), [battleState, gameDataContext]);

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
    if (gameOver || actor.currentHp <= 0 || !actor.isPlayer || !isAutoBattleEnabledRef.current) {
      if (isAutoProcessingCurrentActorRef.current) isAutoProcessingCurrentActorRef.current = false;
      if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
         advanceTurn();
      }
      return;
    }
    addLog(`Auto-Battle: ${actor.name} taking action...`);
    const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
    if (livingEnemies.length === 0) {
      addLog("Auto-Battle: No living enemies to target.");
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
      const currentActorForAction = getLatestActorStats(actor);
      const currentTargetForAction = getLatestActorStats(randomEnemyTarget);

      if (currentActorForAction?.currentHp > 0 && currentTargetForAction?.currentHp > 0 && isAutoBattleEnabledRef.current && !gameOver) {
        performAttack(currentActorForAction, currentTargetForAction);
      } else {
        addLog(`Auto-battle for ${actor.name} aborted (actor/target invalid, auto-battle off, or game over).`);
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
           advanceTurn();
        }
      }
    }, AUTO_BATTLE_ACTION_DELAY);
  }, [gameOver, enemyParty, addLog, checkGameOver, advanceTurn, performAttack, getLatestActorStats, clearAllActionTimeouts, autoBattleActionTimeoutRef, isProcessingTurnRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef]);


  const initializeBattleWrapper = useCallback(() => {
    clearAllActionTimeouts();
    initialBattleSetupDoneRef.current = false;
    isProcessingTurnRef.current = false;
    isHandlingActionDelayRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    setIsAutoBattleEnabled(false);
    isAutoBattleEnabledRef.current = false;

    // initializeBattleLogic now only sets up state, does not call advanceTurn
    const success = initializeBattleLogic(battleState, gameDataContext, toast);

    if (success) {
      initialBattleSetupDoneRef.current = true; // Mark setup as done
      isProcessingTurnRef.current = true;    // Acquire lock before first advanceTurn
      advanceTurn();                         // Manually trigger the first turn advancement
    } else {
      initialBattleSetupDoneRef.current = true; // Still mark as "setup attempted" even on failure
      isProcessingTurnRef.current = false;   // Ensure lock is released on failure
    }
    return success;
  }, [battleState, gameDataContext, toast, advanceTurn, setIsAutoBattleEnabled, clearAllActionTimeouts]);


  useEffect(() => {
    isAutoBattleEnabledRef.current = isAutoBattleEnabled;
  }, [isAutoBattleEnabled]);

  const toggleAutoBattle = useCallback(() => {
    setIsAutoBattleEnabled(prev => !prev);
  }, [setIsAutoBattleEnabled]);

  // Effect for Auto-Battle Side Effects (UI changes, initiating action if turned ON)
  useEffect(() => {
    addLog(`Auto-Battle ${isAutoBattleEnabled ? 'Enabled' : 'Disabled'}.`);
    const actor = currentActorForDisplayRef.current;

    if (isAutoBattleEnabled) {
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOver) {
        setShowActionButtons(false);
        setIsTargeting(false);
        setSelectedTarget(null);
        // If not already processing another action (like post-action delay) or auto-action setup
        if (!isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          if (!isProcessingTurnRef.current) isProcessingTurnRef.current = true; // Acquire main lock if not held
          initiateAutoBattleAction(actor);
        }
      }
    } else { // Auto-battle turned OFF
      if (isAutoProcessingCurrentActorRef.current) {
        clearAllActionTimeouts();
        isAutoProcessingCurrentActorRef.current = false;
      }
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOver) {
        setShowActionButtons(true);
        setActivePlayerOrbling(actor);
        setIsTargeting(false);
        if (!isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          isProcessingTurnRef.current = false; // Release lock for manual input
        }
      }
    }
  }, [isAutoBattleEnabled]); // This effect reacts to the state of isAutoBattleEnabled


  // Main Turn Processing useEffect
  useEffect(() => {
    if (gameOver) {
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }

    if (!isGameLoaded || !initialBattleSetupDoneRef.current) {
      return;
    }

    if (isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      return; // Wait for pending delays to complete
    }

    // This check prevents re-processing the current actor if the effect re-runs due to other state changes
    // while the system is legitimately waiting for manual input or an auto-action to complete its pre-delay.
    if (isProcessingTurnRef.current) {
        // If processing turn is true, it means we are either:
        // 1. In an enemy turn sequence (performEnemyTurn called, waiting for its delay)
        // 2. In an auto-battle player turn sequence (initiateAutoBattleAction called, waiting for its delay)
        // 3. Or something went wrong.
        // We should not proceed if it's already true, unless it's to transition from manual to auto,
        // which is handled by the toggleAutoBattle / isAutoBattleEnabled effect.
        return;
    }


    const actor = currentActorForDisplayRef.current;

    if (!actor || actor.currentHp <= 0) {
      if (!checkGameOver()) {
        isProcessingTurnRef.current = true; // Acquire lock before advancing
        advanceTurn();
      } else {
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      }
      return;
    }

    // If we reach here, we have a valid, living actor, and no other conflicting locks are active.
    isProcessingTurnRef.current = true; // Acquire the main processing lock

    setActivePlayerOrbling(actor.isPlayer ? actor : null);

    if (actor.isPlayer) {
      if (isAutoBattleEnabledRef.current) {
        // UI changes are handled by the dedicated isAutoBattleEnabled effect
        setShowActionButtons(false);
        setIsTargeting(false);
        initiateAutoBattleAction(actor); // This will set its own pre-action delay. isProcessingTurnRef remains true.
      } else { // Manual player turn
        addLog(`It's ${actor.name}'s turn. Select an action.`);
        setShowActionButtons(true);
        setIsTargeting(false);
        isProcessingTurnRef.current = false; // CRITICAL: Release lock for manual player input
      }
    } else { // Enemy turn
      addLog(`It's enemy ${actor.name}'s turn.`);
      setShowActionButtons(false);
      setIsTargeting(false);
      performEnemyTurn(actor); // This will set its own post-action delay. isProcessingTurnRef remains true.
    }
  }, [
    currentActorForDisplayRef.current, // Reacts to the actor changing
    gameOver,
    isGameLoaded,
    // initialBattleSetupDoneRef is read, not a direct trigger for this effect's core logic pass.
    // isAutoBattleEnabledRef is read. The isAutoBattleEnabled state drives its own effect for UI changes.
    // Callbacks like advanceTurn, performEnemyTurn, initiateAutoBattleAction are stable.
  ]);

  const onAttackClick = useCallback(() => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isAutoBattleEnabledRef.current) return;
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      addLog("Battle system is busy. Please wait."); return;
    }
    isProcessingTurnRef.current = true;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLog(`${activePlayerOrbling.name}, select a target to attack.`);
  }, [gameOver, activePlayerOrbling, isTargeting, addLog, setIsTargeting, setShowActionButtons, isProcessingTurnRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef]);

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabledRef.current) {
      if (isTargeting && !isAutoBattleEnabledRef.current && isProcessingTurnRef.current) {
         isProcessingTurnRef.current = false;
         setShowActionButtons(true);
         setIsTargeting(false);
      }
      return;
    }
    if (!isProcessingTurnRef.current && !isAutoBattleEnabledRef.current) {
      addLog("Target selection error: Not ready for action.");
      return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLog("Cannot target your own team members for an attack!");
      isProcessingTurnRef.current = false;
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }
    setSelectedTarget(target);
    performAttack(activePlayerOrbling, target);
  }, [gameOver, activePlayerOrbling, isTargeting, performAttack, addLog, setSelectedTarget, setIsTargeting, setShowActionButtons, isProcessingTurnRef]);

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName);
    const nameTrimmed = newName.trim() || "Orbling";

    setPlayerParty(prev => prev.map(o => o.id === orblingId ? { ...o, name: nameTrimmed } : o));
    setTurnQueue(prev => prev.map(o => {
      if (o.id === orblingId && o.isPlayer) return { ...o, name: nameTrimmed };
      return o;
    }));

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
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      clearAllActionTimeouts();
    }
  }, [gameOver, battleState, gameDataContext, clearAllActionTimeouts]);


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
  }, [contextPlayerOrblings, isGameLoaded, playerParty, setPlayerParty, setTurnQueue, activePlayerOrbling, setActivePlayerOrbling]);


  const currentActorForUI = useMemo(() => {
    if (!turnQueue || currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length || !initialBattleSetupDoneRef.current) {
      currentActorForDisplayRef.current = null;
      return null;
    }
    const actorFromQueue = turnQueue[currentTurnIndex];
    if (!actorFromQueue) {
       currentActorForDisplayRef.current = null;
       return null;
    }
    const sourceParty = actorFromQueue.isPlayer ? playerParty : enemyParty;
    const latestActor = sourceParty.find(o => o.id === actorFromQueue.id) || actorFromQueue;
    currentActorForDisplayRef.current = latestActor; // Sync ref with the memoized value's source
    return latestActor;
  }, [turnQueue, currentTurnIndex, playerParty, enemyParty, initialBattleSetupDoneRef]);


  useEffect(() => {
    return () => clearAllActionTimeouts();
  }, [clearAllActionTimeouts]);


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
    toggleAutoBattle,
    isProcessingTurn: isProcessingAnyAction,
  };
}
