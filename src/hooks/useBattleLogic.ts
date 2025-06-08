
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData, type PlayerOrbling as ContextPlayerOrbling } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import type { Orbling, BattleOutcome, BattleStateReturnType } from "./battleState";
import { useBattleState } from "./battleState";
import { addLogMessageUtil, getOrblingWithLatestStatsUtil } from "./battleUtils";
import { advanceToNextActorLogic } from "./turnManager";
import { performPlayerAttackLogic, performEnemyActionLogic } from "./actionExecutor";
import { initializeBattleLogic, checkAndHandleGameOverLogic, handleBattleOutcomeLogic, mapContextOrblingToBattleOrblingUtil } from "./battleLifecycle";
import { AUTO_BATTLE_ACTION_DELAY, ENEMY_ACTION_DELAY, PLAYER_ACTION_DELAY } from "@/data/battleConstants";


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
    isAutoBattleEnabled, setIsAutoBattleEnabled, // Keep actual state for Switch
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

  // Ref to hold the auto-battle state, used by logic that shouldn't re-run just for this toggle
  const isAutoBattleEnabledRef = useRef(isAutoBattleEnabled);

  // Effect to keep the ref in sync with the state
  useEffect(() => {
    isAutoBattleEnabledRef.current = isAutoBattleEnabled;
  }, [isAutoBattleEnabled]);


  const addLog = useCallback((message: string) => {
    addLogMessageUtil(message, setBattleLog);
  }, [setBattleLog]);

  const getLatestActorStats = useCallback((actor: Orbling | undefined) => {
    return getOrblingWithLatestStatsUtil(actor, playerParty, enemyParty);
  }, [playerParty, enemyParty]);


  const checkGameOver = useCallback(() => {
    return checkAndHandleGameOverLogic(battleState, isGameLoaded);
  }, [battleState, isGameLoaded]);

  const advanceTurn = useCallback(() => {
    advanceToNextActorLogic(battleState, checkGameOver);
  }, [battleState, checkGameOver]);


  const performAttack = useCallback((attacker: Orbling, target: Orbling) => {
    performPlayerAttackLogic(attacker, target, battleState, advanceTurn, checkGameOver);
  }, [battleState, advanceTurn, checkGameOver]);

  const performEnemyTurnAction = useCallback((enemy: Orbling) => {
    performEnemyActionLogic(enemy, battleState, advanceTurn, checkGameOver);
  }, [battleState, advanceTurn, checkGameOver]);


  const initiateAutoBattleAction = useCallback((actor: Orbling) => {
    if (gameOver || actor.currentHp <= 0 || !actor.isPlayer || !isAutoBattleEnabledRef.current) {
      if (!isHandlingActionDelayRef.current && !checkGameOver() && !isAutoProcessingCurrentActorRef.current) {
        isProcessingTurnRef.current = false;
        advanceTurn();
      }
      return;
    }

    addLog(`Auto-Battle: ${actor.name} taking action...`);
    // UI updates are now primarily handled by the new useEffect reacting to isAutoBattleEnabled state changes

    const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
    if (livingEnemies.length === 0) {
      addLog("Auto-Battle: No living enemies to target.");
      if (!isHandlingActionDelayRef.current && !checkGameOver() && !isAutoProcessingCurrentActorRef.current) {
        isProcessingTurnRef.current = false;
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

      if (currentActorForAction?.currentHp > 0 && currentTargetForAction?.currentHp > 0 && isAutoBattleEnabledRef.current) {
        performAttack(currentActorForAction, currentTargetForAction);
      } else {
        addLog(`Auto-battle for ${actor.name} aborted.`);
        if (!isHandlingActionDelayRef.current && !checkGameOver()) {
          isProcessingTurnRef.current = false;
          advanceTurn();
        }
      }
    }, AUTO_BATTLE_ACTION_DELAY);
  }, [
    gameOver, enemyParty, addLog, checkGameOver, advanceTurn, performAttack, getLatestActorStats,
    clearAllActionTimeouts, autoBattleActionTimeoutRef, isAutoProcessingCurrentActorRef,
    isHandlingActionDelayRef, isProcessingTurnRef
  ]);


  const toggleAutoBattle = useCallback(() => {
    setIsAutoBattleEnabled(prevIsEnabled => {
      const newAutoBattleState = !prevIsEnabled;
      isAutoBattleEnabledRef.current = newAutoBattleState; // Keep ref in sync immediately
      // Side effects will be handled by the new useEffect dedicated to isAutoBattleEnabled changes
      return newAutoBattleState;
    });
  }, [setIsAutoBattleEnabled]);


  // New useEffect to handle side effects of isAutoBattleEnabled changing
  useEffect(() => {
    addLog(`Auto-Battle ${isAutoBattleEnabled ? 'Enabled' : 'Disabled'}.`);
    const actor = currentActorForDisplayRef.current; // Get current actor from ref

    if (isAutoBattleEnabled) { // Logic for turning ON auto-battle
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOver) {
        setShowActionButtons(false);
        setIsTargeting(false);
        setSelectedTarget(null);
        // Check if it's appropriate to start an auto-battle action
        if (!isProcessingTurnRef.current && !isAutoProcessingCurrentActorRef.current && !isHandlingActionDelayRef.current) {
          isProcessingTurnRef.current = true; // Acquire lock before initiating
          initiateAutoBattleAction(actor);
        }
      }
    } else { // Logic for turning OFF auto-battle
      if (isAutoProcessingCurrentActorRef.current) { // If an auto-battle action was pending
        clearAllActionTimeouts();
        isAutoProcessingCurrentActorRef.current = false;
      }
      // If it was this player's turn, restore manual controls
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOver) {
        setShowActionButtons(true);
        setActivePlayerOrbling(actor);
        setIsTargeting(false);
        // If no other delay/processing is active, ensure the main turn processing lock is released
        if (!isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
            isProcessingTurnRef.current = false;
        }
      }
    }
  // Dependencies: isAutoBattleEnabled (the state), gameOver.
  // Other dependencies like addLog, setShowActionButtons, etc., are stable.
  // initiateAutoBattleAction is stable.
  // currentActorForDisplayRef.current is read inside, so not a direct dep for the effect to run,
  // but its value is crucial when the effect *does* run.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAutoBattleEnabled, gameOver]);
  // Note: addLog, setShowActionButtons, setIsTargeting, setSelectedTarget, initiateAutoBattleAction, clearAllActionTimeouts, setActivePlayerOrbling are stable due to useCallback or being setters.


  // --- Main Turn Processing useEffect ---
  useEffect(() => {
    if (gameOver || !isGameLoaded || !initialBattleSetupDoneRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      return;
    }
    // If a turn is already being processed for the current actor, or if current actor has changed since lock was acquired, re-evaluate.
    if (isProcessingTurnRef.current && currentActorForDisplayRef.current?.id !== turnQueue[currentTurnIndex]?.id) {
       isProcessingTurnRef.current = false; // Release lock, current actor changed or no longer matches queue.
    }
    if (isProcessingTurnRef.current) { // If lock is still held for the current actor (e.g. by a previous step in this effect)
      return;
    }

    const actor = turnQueue?.[currentTurnIndex] ? getLatestActorStats(turnQueue[currentTurnIndex]) : null;
    currentActorForDisplayRef.current = actor; // Update the ref with the logical current actor

    if (!actor || actor.currentHp <= 0) { // Actor is not valid or defeated
      if (!checkGameOver()) { // If game is not over
        advanceTurn(); // Try to move to the next actor
      }
      return; // Stop further processing for this actor
    }

    isProcessingTurnRef.current = true; // Acquire lock: Start processing this actor's turn
    setActivePlayerOrbling(actor.isPlayer ? actor : null);

    if (actor.isPlayer) {
      if (isAutoBattleEnabledRef.current) { // Auto-battle is ON (checked via ref)
        // UI changes for auto-battle (like hiding buttons) are now handled by the useEffect watching `isAutoBattleEnabled` state.
        initiateAutoBattleAction(actor); // This will set its own timeout and eventually call advanceTurn
      } else { // Manual player turn
        addLog(`It's ${actor.name}'s turn. Select an action.`);
        setShowActionButtons(true);
        setIsTargeting(false);
        isProcessingTurnRef.current = false; // Release lock to allow UI interaction
      }
    } else { // Enemy turn
      addLog(`It's enemy ${actor.name}'s turn.`);
      setShowActionButtons(false); // Ensure manual buttons are hidden
      setIsTargeting(false);
      performEnemyTurnAction(actor); // This will set its own delays and eventually call advanceTurn
    }
  // Key dependencies for deciding *whose* turn it is and *if* the game is in a state to process a turn.
  // isAutoBattleEnabledRef is read internally, so not a direct dependency for this effect to re-run.
  // isProcessingTurnRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef are guards.
  }, [
    gameOver, isGameLoaded, initialBattleSetupDoneRef, turnQueue, currentTurnIndex,
    getLatestActorStats, checkGameOver, advanceTurn, setActivePlayerOrbling,
    addLog, initiateAutoBattleAction, performEnemyTurnAction,
    setShowActionButtons, setIsTargeting
    // Removed refs from dependencies: isProcessingTurnRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef
  ]);


  const initializeBattleWrapper = useCallback(() => {
    // Reset auto-battle state on new battle initialization
    setIsAutoBattleEnabled(false); // Set the state
    isAutoBattleEnabledRef.current = false; // And the ref
    return initializeBattleLogic(battleState, gameDataContext, toast, advanceTurn);
  }, [battleState, gameDataContext, toast, advanceTurn, setIsAutoBattleEnabled /* add setIsAutoBattleEnabled */]);

  const onAttackClick = useCallback(() => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current || isAutoBattleEnabledRef.current) return;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLog(`${activePlayerOrbling.name}, select a target to attack.`);
  }, [gameOver, activePlayerOrbling, isTargeting, addLog, setIsTargeting, setShowActionButtons]); // Removed refs from deps

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabledRef.current) return;
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      addLog("Previous action still processing. Please wait."); return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLog("Cannot target your own team members for an attack!"); return;
    }

    isProcessingTurnRef.current = true; // Acquire lock for player's action
    setSelectedTarget(target);
    performAttack(activePlayerOrbling, target); // performAttack will call advanceTurn after its own delay
  }, [gameOver, activePlayerOrbling, isTargeting, performAttack, addLog, setSelectedTarget]); // Removed refs from deps


  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName); // Update in GameDataContext first
    const nameTrimmed = newName.trim() || "Orbling"; // Default name if empty

    setPlayerParty(prev => prev.map(o => o.id === orblingId ? { ...o, name: nameTrimmed } : o));
    setTurnQueue(prev => prev.map(o => o.id === orblingId && o.isPlayer ? { ...o, name: nameTrimmed } : o));

    // Update refs directly if the current actor's name changed
    if (currentActorForDisplayRef.current?.id === orblingId && currentActorForDisplayRef.current.isPlayer) {
      currentActorForDisplayRef.current = { ...currentActorForDisplayRef.current, name: nameTrimmed };
    }
    // Update activePlayerOrbling state if its name changed
    if (activePlayerOrbling?.id === orblingId && activePlayerOrbling.isPlayer) {
      setActivePlayerOrbling(prev => prev ? { ...prev, name: nameTrimmed } : null);
    }
  }, [updateContextOrblingName, setPlayerParty, setTurnQueue, activePlayerOrbling, setActivePlayerOrbling /* currentActorForDisplayRef not needed as dep */]);


  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current) {
      handleBattleOutcomeLogic(battleState, gameDataContext);
    }
  }, [gameOver, battleState, gameDataContext, initialBattleSetupDoneRef]);


  useEffect(() => {
    if (isGameLoaded && initialBattleSetupDoneRef.current && playerParty.length > 0) {
      let anyChange = false;
      const newPlayerParty = playerParty.map(battleOrbling => {
        const contextOrbling = contextPlayerOrblings.find(co => co.id === battleOrbling.id);
        if (contextOrbling && battleOrbling.name !== contextOrbling.name) {
          anyChange = true;
          return { ...battleOrbling, name: contextOrbling.name };
        }
        return battleOrbling;
      });

      if (anyChange) {
        setPlayerParty(newPlayerParty);
        // Update turnQueue if names changed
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
  }, [contextPlayerOrblings, isGameLoaded, initialBattleSetupDoneRef, playerParty, setPlayerParty, setTurnQueue, activePlayerOrbling, setActivePlayerOrbling /* currentActorForDisplayRef not needed as dep */]);


  const currentActorForUI = useMemo(() => {
    if (!turnQueue || currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
      return null;
    }
    const actorFromQueue = turnQueue[currentTurnIndex];
    // Ensure we return the version from the party state if it exists, for latest HP etc.
    const sourceParty = actorFromQueue.isPlayer ? playerParty : enemyParty;
    return sourceParty.find(o => o.id === actorFromQueue.id) || actorFromQueue;
  }, [turnQueue, currentTurnIndex, playerParty, enemyParty]);


  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      clearAllActionTimeouts();
    };
  }, [clearAllActionTimeouts]);

  const isProcessingAnyAction = isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current;

  return {
    playerParty,
    enemyParty,
    battleLog,
    turnQueue,
    activePlayerOrbling,
    selectedTarget,
    isTargeting,
    gameOver,
    battleOutcome,
    showActionButtons,
    roundCount,
    initializeBattle: initializeBattleWrapper,
    onAttackClick,
    onTargetSelect,
    currentActorForDisplay: currentActorForUI,
    updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null),
    isAutoBattleEnabled, // This is the state for the Switch component
    toggleAutoBattle,    // This is the callback for the Switch component
    isProcessingTurn: isProcessingAnyAction,
  };
}

    