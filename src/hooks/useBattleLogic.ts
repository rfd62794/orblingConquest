
"use client";

import { useEffect, useCallback, useMemo } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import type { Orbling, BattleOutcome } from "./battleState";

import { useBattleState, type BattleStateReturnType } from "./battleState";
import { addLogMessageUtil, getOrblingWithLatestStatsUtil } from "./battleUtils";
import { advanceToNextActorLogic } from "./turnManager";
import { performPlayerAttackLogic, performEnemyActionLogic } from "./actionExecutor";
import { initializeBattleLogic, checkAndHandleGameOverLogic, handleBattleOutcomeLogic, mapContextOrblingToBattleOrblingUtil } from "./battleLifecycle";
import { ENEMY_ACTION_DELAY, PLAYER_ACTION_DELAY, AUTO_BATTLE_ACTION_DELAY, XP_REWARD_PER_BATTLE, RP_REWARD_PER_BATTLE } from "@/data/battleConstants";


export type { Orbling, BattleOutcome };

export function useBattleLogic() {
  const gameDataContext = useGameData();
  const { gameData, updateOrblingName: updateContextOrblingName, isGameLoaded } = gameDataContext;
  const { playerOrblings: contextPlayerOrblings } = gameData; // For initial setup and name sync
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
    battleOutcome, setBattleOutcome, // This is now part of battleState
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

  const performEnemyAction = useCallback((enemy: Orbling) => {
    performEnemyActionLogic(enemy, battleState, advanceTurn, checkGameOver);
  }, [battleState, advanceTurn, checkGameOver]);


  const initiateAutoBattleAction = useCallback((actor: Orbling) => {
    if (gameOver || actor.currentHp <= 0 || !actor.isPlayer || !isAutoBattleEnabled) {
      isProcessingTurnRef.current = false;
      isAutoProcessingCurrentActorRef.current = false;
      if (!checkGameOver()) advanceTurn();
      return;
    }

    // addLog is now called by the main useEffect before calling this
    setShowActionButtons(false);
    setIsTargeting(false);
    setSelectedTarget(null);

    const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
    if (livingEnemies.length === 0) {
      addLog("Auto-Battle: No living enemies to target.");
      isProcessingTurnRef.current = false;
      isAutoProcessingCurrentActorRef.current = false;
      if (!checkGameOver()) advanceTurn();
      return;
    }
    const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];

    clearAllActionTimeouts();
    isAutoProcessingCurrentActorRef.current = true;

    autoBattleActionTimeoutRef.current = setTimeout(() => {
      isAutoProcessingCurrentActorRef.current = false;
      const currentActorForAction = getLatestActorStats(actor);
      const currentTargetForAction = getLatestActorStats(randomEnemyTarget);

      if (currentActorForAction && currentActorForAction.currentHp > 0 &&
          currentTargetForAction && currentTargetForAction.currentHp > 0 &&
          isAutoBattleEnabled
      ) {
        performAttack(currentActorForAction, currentTargetForAction);
      } else {
        addLog(`Auto-battle for ${actor.name} aborted (actor/target no longer valid or auto-battle disabled).`);
        if (!checkGameOver()) advanceTurn();
        else isProcessingTurnRef.current = false;
      }
    }, AUTO_BATTLE_ACTION_DELAY);
  }, [
    gameOver, isAutoBattleEnabled, enemyParty, addLog, checkGameOver, advanceTurn,
    performAttack, getLatestActorStats,
    setShowActionButtons, setIsTargeting, setSelectedTarget,
    isProcessingTurnRef, isAutoProcessingCurrentActorRef, clearAllActionTimeouts, autoBattleActionTimeoutRef
  ]);

  const toggleAutoBattle = useCallback(() => {
    setIsAutoBattleEnabled(prevIsAutoBattleEnabled => {
      const newAutoBattleState = !prevIsAutoBattleEnabled;
      addLog(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);

      const currentActor = currentActorForDisplayRef.current;

      if (!newAutoBattleState) { // Turning OFF
        if (isAutoProcessingCurrentActorRef.current) {
          clearAllActionTimeouts();
          isAutoProcessingCurrentActorRef.current = false;
          if (currentActor?.isPlayer && currentActor.currentHp > 0 && !gameOver) {
            setShowActionButtons(true);
            setActivePlayerOrbling(currentActor);
            setIsTargeting(false);
          }
          // If an auto-action was pending, the main processing lock might need to be released
          // if no other action is taking place. Let main useEffect handle this.
          isProcessingTurnRef.current = false; // Tentatively release if only auto was processing
        } else if (currentActor?.isPlayer && !showActionButtons && !gameOver) {
          // Was player's turn, auto-battle was on (but no action pending), now turning off
          setShowActionButtons(true);
        }
      }
      // If turning ON, the main useEffect will react to the change in isAutoBattleEnabled
      // and initiate the action if appropriate.
      return newAutoBattleState;
    });
  }, [
    // Dependencies for toggleAutoBattle:
    setIsAutoBattleEnabled, // Stable setter
    addLog, // Stable callback
    currentActorForDisplayRef, // Stable ref
    isAutoProcessingCurrentActorRef, // Stable ref
    clearAllActionTimeouts, // Stable callback from battleState
    gameOver, // Primitive state from battleState (read via destructuring)
    setShowActionButtons, // Stable setter
    setActivePlayerOrbling, // Stable setter
    setIsTargeting, // Stable setter
    showActionButtons, // Primitive state from battleState (read via destructuring for logic when turning OFF)
    isProcessingTurnRef // Stable ref
    // initiateAutoBattleAction is NOT directly called by toggleAutoBattle anymore
  ]);


  // --- Main Turn Processing useEffect ---
  useEffect(() => {
    if (gameOver || !isGameLoaded || !initialBattleSetupDoneRef.current) return;

    // Guard against re-entry if an action's post-delay is active or if an auto-battle pre-delay is active
    if (isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      return;
    }
    // Guard against re-entry if a turn is already being processed
    if (isProcessingTurnRef.current) {
      return;
    }

    const actor = currentActorForDisplayRef.current;

    if (!actor || actor.currentHp <= 0) {
      isProcessingTurnRef.current = true; // Acquire lock before advancing
      advanceTurn();
      return;
    }

    isProcessingTurnRef.current = true; // Acquire lock: Start processing this actor's turn
    setActivePlayerOrbling(actor.isPlayer ? actor : null);

    if (actor.isPlayer) {
      if (isAutoBattleEnabled) {
        addLog(`Auto-Battle: ${actor.name} taking action...`);
        setShowActionButtons(false);
        setIsTargeting(false);
        setSelectedTarget(null);
        initiateAutoBattleAction(actor); // This will set its own timeout
      } else { // Manual player turn
        addLog(`It's ${actor.name}'s turn. Select an action.`);
        setShowActionButtons(true);
        setIsTargeting(false);
        isProcessingTurnRef.current = false; // Release lock to allow UI interaction
      }
    } else { // Enemy turn
      addLog(`It's enemy ${actor.name}'s turn.`);
      setShowActionButtons(false);
      setIsTargeting(false);
      isHandlingActionDelayRef.current = true; // Indicate enemy is "thinking"
      if (enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);
      enemyActionTimeoutRef.current = setTimeout(() => {
        isHandlingActionDelayRef.current = false; // Enemy "thinking" done
        const stillCurrentEnemy = getLatestActorStats(actor);
        if (stillCurrentEnemy?.id === actor.id && stillCurrentEnemy.currentHp > 0 && !stillCurrentEnemy.isPlayer && !gameOver) {
          performEnemyAction(stillCurrentEnemy); // This will call advanceTurn after its own delay
        } else if (!gameOver) {
          addLog(`Enemy ${actor?.name || 'N/A'} cannot act or changed. Advancing turn.`);
          if(!checkGameOver()) advanceTurn(); // advanceTurn releases isProcessingTurnRef
          else isProcessingTurnRef.current = false; // Release lock if game over
        } else {
          isProcessingTurnRef.current = false; // Release lock if game over
        }
      }, ENEMY_ACTION_DELAY / 2); // Short "thinking" delay
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    // Key state changes that should trigger re-evaluation of the current turn:
    gameOver, isGameLoaded, initialBattleSetupDoneRef.current, // Ensure .current for refs in deps if their change matters
    isAutoBattleEnabled,
    // Derived actor based on queue and index. The effect needs to run when the "logical" current actor might change.
    // Simplest way to represent this is via turnQueue and currentTurnIndex.
    turnQueue, currentTurnIndex,
    // Party changes can affect who is in the turnQueue or their stats
    playerParty, enemyParty,
    // Stable callbacks:
    advanceTurn, performEnemyAction, initiateAutoBattleAction, addLog, getLatestActorStats, checkGameOver,
    // Stable setters:
    setActivePlayerOrbling, setShowActionButtons, setIsTargeting, setSelectedTarget,
    // Refs for direct conditional checks (their object identity is stable, their .current value is read inside):
    // isProcessingTurnRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef, currentActorForDisplayRef are used for guards or logic
  ]);


  const initializeBattleWrapper = useCallback(() => {
    return initializeBattleLogic(battleState, gameDataContext, toast, advanceTurn);
  }, [battleState, gameDataContext, toast, advanceTurn]);

  const onAttackClick = useCallback(() => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoBattleEnabled) return;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLog(`${activePlayerOrbling.name}, select a target to attack.`);
  }, [gameOver, activePlayerOrbling, isTargeting, isAutoBattleEnabled, addLog, isProcessingTurnRef, isHandlingActionDelayRef, setIsTargeting, setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabled) return;

    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current) {
      addLog("Previous action still processing. Please wait."); return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLog("Cannot target your own team members for an attack!"); return;
    }
    isProcessingTurnRef.current = true; // Acquire lock for player's action
    setSelectedTarget(target);
    performAttack(activePlayerOrbling, target); // performAttack will call advanceTurn, which releases the lock
  }, [gameOver, activePlayerOrbling, isTargeting, isAutoBattleEnabled, performAttack, addLog, setSelectedTarget, isProcessingTurnRef, isHandlingActionDelayRef]);


  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName); // Update in GameDataContext first
    const nameTrimmed = newName.trim() || "Orbling"; // Default name if empty

    setPlayerParty(prev => prev.map(o => o.id === orblingId ? { ...o, name: nameTrimmed } : o));
    setTurnQueue(prev => prev.map(o => o.id === orblingId && o.isPlayer ? { ...o, name: nameTrimmed } : o));

    if (currentActorForDisplayRef.current?.id === orblingId && currentActorForDisplayRef.current.isPlayer) {
      currentActorForDisplayRef.current = { ...currentActorForDisplayRef.current, name: nameTrimmed };
    }
    if (activePlayerOrbling?.id === orblingId && activePlayerOrbling.isPlayer) {
      setActivePlayerOrbling(prev => prev ? { ...prev, name: nameTrimmed } : null);
    }
  }, [updateContextOrblingName, setPlayerParty, setTurnQueue, currentActorForDisplayRef, activePlayerOrbling, setActivePlayerOrbling]);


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
        setTurnQueue(prevQ => prevQ.map(qo => {
          if (qo.isPlayer) {
            const contextOrbling = contextPlayerOrblings.find(co => co.id === qo.id);
            return (contextOrbling && qo.name !== contextOrbling.name) ? { ...qo, name: contextOrbling.name } : qo;
          } return qo;
        }));

        if (currentActorForDisplayRef.current?.isPlayer) {
          const contextOrbling = contextPlayerOrblings.find(co => co.id === currentActorForDisplayRef.current?.id);
          if (contextOrbling && currentActorForDisplayRef.current.name !== contextOrbling.name) {
            currentActorForDisplayRef.current = { ...currentActorForDisplayRef.current, name: contextOrbling.name };
          }
        }
        if (activePlayerOrbling?.isPlayer) {
          const contextOrbling = contextPlayerOrblings.find(co => co.id === activePlayerOrbling.id);
          if (contextOrbling && activePlayerOrbling.name !== contextOrbling.name) {
            setActivePlayerOrbling(prev => prev ? { ...prev, name: contextOrbling.name } : null);
          }
        }
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, initialBattleSetupDoneRef, playerParty, setPlayerParty, setTurnQueue, activePlayerOrbling, setActivePlayerOrbling, currentActorForDisplayRef]);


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

  const isProcessingAnyAction = battleState.isProcessingTurnRef.current || battleState.isHandlingActionDelayRef.current || battleState.isAutoProcessingCurrentActorRef.current;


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
    isAutoBattleEnabled,
    toggleAutoBattle,
    isProcessingTurn: isProcessingAnyAction,
  };
}

    