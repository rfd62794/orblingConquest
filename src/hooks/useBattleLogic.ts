
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import type { Orbling, BattleOutcome, BattleStateReturnType } from "./battleState"; // Ensure correct path
import { useBattleState } from "./battleState"; // Ensure correct path
import { addLogMessageUtil, getOrblingWithLatestStatsUtil } from "./battleUtils"; // Ensure correct path
import { advanceToNextActorLogic } from "./turnManager"; // Ensure correct path
import { performPlayerAttackLogic, performEnemyActionLogic } from "./actionExecutor"; // Ensure correct path
import { initializeBattleLogic, checkAndHandleGameOverLogic, handleBattleOutcomeLogic } from "./battleLifecycle"; // Ensure correct path
import { ENEMY_ACTION_DELAY, AUTO_BATTLE_ACTION_DELAY } from "@/data/battleConstants";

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
    if (isHandlingActionDelayRef.current) return; // Prevent advancing if post-action delay is active
    isProcessingTurnRef.current = true; // Acquire lock before advancing
    advanceToNextActorLogic(battleState, checkGameOver);
    // The lock is released by advanceToNextActorLogic or if game over
  }, [battleState, checkGameOver, isProcessingTurnRef, isHandlingActionDelayRef]);


  const performAttack = useCallback((attacker: Orbling, target: Orbling) => {
    performPlayerAttackLogic(attacker, target, battleState, advanceTurn, checkGameOver);
  }, [battleState, advanceTurn, checkGameOver]);

  const performEnemyTurnAction = useCallback((enemy: Orbling) => {
    performEnemyActionLogic(enemy, battleState, advanceTurn, checkGameOver);
  }, [battleState, advanceTurn, checkGameOver]);


  const initiateAutoBattleAction = useCallback((actor: Orbling) => {
    if (gameOver || actor.currentHp <= 0 || !actor.isPlayer || !isAutoBattleEnabledRef.current) {
      if (!isHandlingActionDelayRef.current && !checkGameOver()) {
         isProcessingTurnRef.current = false; // Ensure lock is released
         advanceTurn();
      }
      return;
    }

    addLog(`Auto-Battle: ${actor.name} taking action...`);
    setShowActionButtons(false);
    setIsTargeting(false);
    setSelectedTarget(null);

    const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
    if (livingEnemies.length === 0) {
      addLog("Auto-Battle: No living enemies to target.");
      if (!isHandlingActionDelayRef.current && !checkGameOver()) {
        isProcessingTurnRef.current = false; // Ensure lock is released
        advanceTurn();
      }
      return;
    }
    const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];

    clearAllActionTimeouts(); // Clear other action timeouts
    isAutoProcessingCurrentActorRef.current = true; // Lock for auto-battle specific delay

    autoBattleActionTimeoutRef.current = setTimeout(() => {
      isAutoProcessingCurrentActorRef.current = false; // Release auto-battle specific lock
      const currentActorForAction = getLatestActorStats(actor);
      const currentTargetForAction = getLatestActorStats(randomEnemyTarget);

      if (currentActorForAction && currentActorForAction.currentHp > 0 &&
          currentTargetForAction && currentTargetForAction.currentHp > 0 &&
          isAutoBattleEnabledRef.current // Check ref here
      ) {
        performAttack(currentActorForAction, currentTargetForAction);
      } else {
        addLog(`Auto-battle for ${actor.name} aborted.`);
        if (!isHandlingActionDelayRef.current && !checkGameOver()) {
          isProcessingTurnRef.current = false; // Ensure main lock is released
          advanceTurn();
        }
      }
    }, AUTO_BATTLE_ACTION_DELAY);

  }, [
    gameOver, enemyParty, addLog, checkGameOver, advanceTurn, performAttack, getLatestActorStats,
    setShowActionButtons, setIsTargeting, setSelectedTarget,
    isProcessingTurnRef, clearAllActionTimeouts, autoBattleActionTimeoutRef, isAutoProcessingCurrentActorRef,
    isHandlingActionDelayRef
  ]);

  const toggleAutoBattle = useCallback(() => {
    setIsAutoBattleEnabled(prevIsEnabled => {
      const newAutoBattleState = !prevIsEnabled;
      isAutoBattleEnabledRef.current = newAutoBattleState; // Keep ref in sync
      addLog(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);

      const actor = currentActorForDisplayRef.current;

      if (newAutoBattleState) { // Turning ON
        if (actor?.isPlayer && actor.currentHp > 0 && !gameOver && !isProcessingTurnRef.current && !isAutoProcessingCurrentActorRef.current && !isHandlingActionDelayRef.current) {
          isProcessingTurnRef.current = true; // Acquire lock to initiate auto-battle
          initiateAutoBattleAction(actor);
        } else if (showActionButtons){ // Was player's manual turn, now switching to auto
          isProcessingTurnRef.current = true; // Acquire lock
          setShowActionButtons(false); // Hide manual buttons
          if(actor) initiateAutoBattleAction(actor);
        }
      } else { // Turning OFF
        if (isAutoProcessingCurrentActorRef.current) { // If auto-battle action was pending
          clearAllActionTimeouts();
          isAutoProcessingCurrentActorRef.current = false;
        }
        // If it was this player's turn and auto-battle was on, restore manual controls
        if (actor?.isPlayer && actor.currentHp > 0 && !gameOver) {
          setShowActionButtons(true);
          setActivePlayerOrbling(actor);
          setIsTargeting(false);
           // If we were processing an auto-battle turn for this actor, and now it's off,
           // the turn processing lock should be released to allow manual interaction.
          isProcessingTurnRef.current = false;
        }
      }
      return newAutoBattleState;
    });
  }, [
    addLog, gameOver, currentActorForDisplayRef,
    initiateAutoBattleAction, clearAllActionTimeouts,
    setShowActionButtons, setActivePlayerOrbling, setIsTargeting, setIsAutoBattleEnabled,
    isProcessingTurnRef, isAutoProcessingCurrentActorRef, isHandlingActionDelayRef, showActionButtons
  ]);


  // --- Main Turn Processing useEffect ---
  useEffect(() => {
    if (gameOver || !isGameLoaded || !initialBattleSetupDoneRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current ) {
      return;
    }

    if (isProcessingTurnRef.current && currentActorForDisplayRef.current?.id !== turnQueue[currentTurnIndex]?.id) {
       // If lock is held but current actor changed (e.g. advanceTurn was called), release old lock and re-evaluate
       isProcessingTurnRef.current = false;
    }

    if (isProcessingTurnRef.current) { // If already processing THIS actor's turn, or a post-action delay is active.
      return;
    }

    const actor = turnQueue && currentTurnIndex >= 0 && currentTurnIndex < turnQueue.length
                  ? getLatestActorStats(turnQueue[currentTurnIndex])
                  : null;
    currentActorForDisplayRef.current = actor;


    if (!actor || actor.currentHp <= 0) {
      if (!checkGameOver()) {
        advanceTurn();
      }
      return;
    }

    isProcessingTurnRef.current = true; // Acquire lock: Start processing this actor's turn
    setActivePlayerOrbling(actor.isPlayer ? actor : null);

    if (actor.isPlayer) {
      if (isAutoBattleEnabledRef.current) { // Read from ref
        initiateAutoBattleAction(actor); // This will set its own timeout and eventually call advanceTurn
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
      isHandlingActionDelayRef.current = true; // Indicate enemy is "thinking" / pre-action delay
      if (enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);

      enemyActionTimeoutRef.current = setTimeout(() => {
        isHandlingActionDelayRef.current = false; // Pre-action delay done
        const stillCurrentEnemy = getLatestActorStats(actor);
        if (stillCurrentEnemy?.id === actor.id && stillCurrentEnemy.currentHp > 0 && !stillCurrentEnemy.isPlayer && !gameOver) {
          performEnemyTurnAction(stillCurrentEnemy); // This will call advanceTurn after its own post-action delay
        } else if (!gameOver) {
          addLog(`Enemy ${actor?.name || 'N/A'} cannot act or changed. Advancing turn.`);
          if (!checkGameOver()) { // Check again before advancing
            isProcessingTurnRef.current = false; // Release main lock before advancing
            advanceTurn();
          } else {
            isProcessingTurnRef.current = false; // Game over, release lock
          }
        } else {
          isProcessingTurnRef.current = false; // Game over, release lock
        }
      }, ENEMY_ACTION_DELAY / 2); // Short "thinking" delay
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    gameOver, isGameLoaded, // initialBattleSetupDoneRef.current, // isAutoBattleEnabled (via ref now)
    turnQueue, currentTurnIndex, // These define the current logical actor
    // No direct dependency on playerParty/enemyParty here to avoid loops if they change mid-effect. getLatestActorStats fetches them.
    // Stable callbacks:
    advanceTurn, performEnemyTurnAction, initiateAutoBattleAction, addLog, getLatestActorStats, checkGameOver,
    // Stable setters (used for UI updates, not primary flow control in this effect):
    setActivePlayerOrbling, setShowActionButtons, setIsTargeting,
    // Refs: isProcessingTurnRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef are guards
  ]);


  const initializeBattleWrapper = useCallback(() => {
    return initializeBattleLogic(battleState, gameDataContext, toast, advanceTurn);
  }, [battleState, gameDataContext, toast, advanceTurn]);

  const onAttackClick = useCallback(() => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoBattleEnabledRef.current) return;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLog(`${activePlayerOrbling.name}, select a target to attack.`);
  }, [gameOver, activePlayerOrbling, isTargeting, addLog, isProcessingTurnRef, isHandlingActionDelayRef, setIsTargeting, setShowActionButtons]);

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
  }, [gameOver, activePlayerOrbling, isTargeting, performAttack, addLog, setSelectedTarget, isProcessingTurnRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef]);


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
    isAutoBattleEnabled,
    toggleAutoBattle,
    isProcessingTurn: isProcessingAnyAction,
  };
}
