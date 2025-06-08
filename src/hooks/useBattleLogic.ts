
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
    // No longer directly passes gameDataContext if turnManager doesn't need it for its primary task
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
      // If auto-battle action is aborted, ensure processing lock is released if appropriate.
      // This should lead to advancing the turn if the actor is invalid.
      if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
         advanceTurn(); // Actor is invalid, try to move to next. advanceTurn won't release the lock. The main loop will.
      }
      return;
    }
    addLog(`Auto-Battle: ${actor.name} taking action...`);
    const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
    if (livingEnemies.length === 0) {
      addLog("Auto-Battle: No living enemies to target.");
      if (isAutoProcessingCurrentActorRef.current) isAutoProcessingCurrentActorRef.current = false;
      if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
        advanceTurn(); // No targets, try to move to next.
      }
      return;
    }
    const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];

    clearAllActionTimeouts(); // Clear other action timeouts
    isAutoProcessingCurrentActorRef.current = true; // Lock for this specific auto-battle action's delay

    autoBattleActionTimeoutRef.current = setTimeout(() => {
      isAutoProcessingCurrentActorRef.current = false; // Release this specific lock
      // isHandlingActionDelayRef.current is set by performAttack's post-action delay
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

  // This effect synchronizes the ref with the state for external reads.
  useEffect(() => {
    isAutoBattleEnabledRef.current = isAutoBattleEnabled;
  }, [isAutoBattleEnabled]);

  // Effect for handling direct side-effects of isAutoBattleEnabled state changes (e.g., UI updates, initiating first auto action)
  useEffect(() => {
    addLog(`Auto-Battle ${isAutoBattleEnabled ? 'Enabled' : 'Disabled'}.`);
    const actor = currentActorForDisplayRef.current;

    if (isAutoBattleEnabled) {
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOver) {
        setShowActionButtons(false);
        setIsTargeting(false);
        setSelectedTarget(null);
        // If not already processing a turn (e.g. manual player was waiting), and no delays active,
        // and this actor is the current one, then initiate auto-battle.
        if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          isProcessingTurnRef.current = true; // Acquire main lock
          initiateAutoBattleAction(actor);
        } else if (isProcessingTurnRef.current && showActionButtons && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          // Case: Transitioning from manual (buttons shown, lock was false) to auto. Main lock is now true.
          initiateAutoBattleAction(actor);
        }
      }
    } else { // Auto-battle turned OFF
      if (isAutoProcessingCurrentActorRef.current) {
        clearAllActionTimeouts(); // Clear pending auto-battle action specifically
        isAutoProcessingCurrentActorRef.current = false;
      }
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOver) {
        setShowActionButtons(true); // Restore manual controls
        setActivePlayerOrbling(actor);
        setIsTargeting(false);
        // If no other delays are active, release main processing lock for manual input.
        if (!isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
           isProcessingTurnRef.current = false;
        }
      }
    }
  }, [isAutoBattleEnabled]); // Only depends on isAutoBattleEnabled state

  // Main Turn Processing useEffect
  useEffect(() => {
    if (gameOver) {
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    if (!isGameLoaded || !initialBattleSetupDoneRef.current) return;

    // If a post-action delay is active, or an auto-battle pre-action delay is active, wait.
    if (isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      return;
    }

    // This check is to prevent re-processing the same actor if the effect re-runs for other reasons
    // while isProcessingTurnRef is true for this actor.
    if (isProcessingTurnRef.current && activePlayerOrbling && activePlayerOrbling.id === currentActorForDisplayRef.current?.id && !showActionButtons) {
       // Already processing this player actor (likely auto or enemy was just processed)
       // and not waiting for manual input. So, system is busy.
       return;
    }
    if (isProcessingTurnRef.current && !activePlayerOrbling && currentActorForDisplayRef.current && !currentActorForDisplayRef.current.isPlayer) {
        // Already processing this enemy actor. System is busy.
        return;
    }


    const actor = currentActorForDisplayRef.current;

    if (!actor || actor.currentHp <= 0) {
      if (!checkGameOver()) {
         // isProcessingTurnRef is not set to false here. advanceTurn will be called,
         // and this effect will re-evaluate with the new currentActorForDisplayRef.
         advanceTurn();
      } else {
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Game ended, release lock
      }
      return;
    }

    // If we've reached here, we are about to process a valid, living actor.
    // Acquire the lock if it's not already held (e.g., if it was released for manual input previously)
    if (!isProcessingTurnRef.current) {
       isProcessingTurnRef.current = true;
    }

    setActivePlayerOrbling(actor.isPlayer ? actor : null);

    if (actor.isPlayer) {
      if (isAutoBattleEnabledRef.current) {
        // UI (hiding buttons) is handled by the dedicated isAutoBattleEnabled effect.
        // This effect's job is to ensure the action happens.
        setShowActionButtons(false); // Ensure buttons are hidden for auto
        setIsTargeting(false);
        initiateAutoBattleAction(actor); // This sets its own pre-action delay. isProcessingTurnRef remains true.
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
      performEnemyTurn(actor); // This will set its own post-action delay (isHandlingActionDelayRef). isProcessingTurnRef remains true.
    }
  }, [
    // Key dependencies that signify a change in whose turn it is or game state relevant to processing that turn
    currentActorForDisplayRef.current, // This ref changing is the primary trigger
    gameOver,
    isGameLoaded,
    initialBattleSetupDoneRef,
    // Other dependencies are mostly stable callbacks or refs read internally
    // isAutoBattleEnabled is NOT here; its ref is read. Side effects are in a separate useEffect.
  ]);

  const initializeBattleWrapper = useCallback(() => {
    clearAllActionTimeouts();
    initialBattleSetupDoneRef.current = false;
    isProcessingTurnRef.current = false; // Explicitly false before init
    isHandlingActionDelayRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    setIsAutoBattleEnabled(false); // Default auto-battle to OFF (state and ref)
    isAutoBattleEnabledRef.current = false;

    const success = initializeBattleLogic(battleState, gameDataContext, toast, advanceTurn);

    if (success) {
      initialBattleSetupDoneRef.current = true;
      // isProcessingTurnRef will be set to true by the main useEffect when it processes the first actor.
    } else {
      initialBattleSetupDoneRef.current = true; // Still mark as "setup attempted"
      isProcessingTurnRef.current = false; // Failed to init, ensure lock is released
    }
    return success;
  }, [battleState, gameDataContext, toast, advanceTurn, setIsAutoBattleEnabled, clearAllActionTimeouts, initialBattleSetupDoneRef, isProcessingTurnRef]);

  const onAttackClick = useCallback(() => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isAutoBattleEnabledRef.current) return;
    // If system is busy with another automated step or already targeting, don't proceed.
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      addLog("Battle system is busy. Please wait."); return;
    }
    // About to start a manual action sequence
    isProcessingTurnRef.current = true; // Acquire lock for player's manual targeting sequence
    setIsTargeting(true);
    setShowActionButtons(false);
    addLog(`${activePlayerOrbling.name}, select a target to attack.`);
  }, [gameOver, activePlayerOrbling, isTargeting, addLog, setIsTargeting, setShowActionButtons, isProcessingTurnRef, isHandlingActionDelayRef, isAutoProcessingCurrentActorRef]);

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabledRef.current) {
      // If targeting was active for manual player and is now aborted (e.g., target invalid), release lock.
      if (isTargeting && !isAutoBattleEnabledRef.current && isProcessingTurnRef.current) {
         isProcessingTurnRef.current = false;
         setShowActionButtons(true); // Show buttons again
         setIsTargeting(false);
      }
      return;
    }
    // isProcessingTurnRef.current should already be true if onAttackClick successfully initiated targeting.
    if (!isProcessingTurnRef.current && !isAutoBattleEnabledRef.current) {
      addLog("Target selection error: Not ready for action.");
      return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLog("Cannot target your own team members for an attack!");
      isProcessingTurnRef.current = false; // Release lock, invalid action
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }
    setSelectedTarget(target);
    // performAttack will set its own post-action delay (isHandlingActionDelayRef).
    // isProcessingTurnRef remains true through performAttack and its delay.
    // advanceTurn called by performAttack will then lead to main useEffect evaluating next actor.
    performAttack(activePlayerOrbling, target);
  }, [gameOver, activePlayerOrbling, isTargeting, performAttack, addLog, setSelectedTarget, setIsTargeting, setShowActionButtons, isProcessingTurnRef]);

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName); // Update in GameDataContext
    const nameTrimmed = newName.trim() || "Orbling"; // Ensure name isn't empty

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
  }, [gameOver, initialBattleSetupDoneRef, battleState, gameDataContext, clearAllActionTimeouts, isProcessingTurnRef]);

  // Sync local battle party names if context names change (e.g., edited on Orblings page)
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
        // Also update refs/state if the current/active actor's name changed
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


  // Memoized value for the current actor, derived from turnQueue and party states
  const currentActorForUI = useMemo(() => {
    if (!turnQueue || currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length || !initialBattleSetupDoneRef.current) {
      return null;
    }
    const actorFromQueue = turnQueue[currentTurnIndex];
    if (!actorFromQueue) return null;

    // Always get the most up-to-date version from the playerParty or enemyParty state
    const sourceParty = actorFromQueue.isPlayer ? playerParty : enemyParty;
    return sourceParty.find(o => o.id === actorFromQueue.id) || actorFromQueue; // Fallback to queue version if somehow not in party state (should not happen)
  }, [turnQueue, currentTurnIndex, playerParty, enemyParty, initialBattleSetupDoneRef]);

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => clearAllActionTimeouts();
  }, [clearAllActionTimeouts]);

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
    currentActorForDisplay: currentActorForUI, // Use the memoized value for UI
    updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null),
    isAutoBattleEnabled,
    toggleAutoBattle: toggleAutoBattleCallback,
    isProcessingTurn: isProcessingAnyAction, // This is passed to the Switch's disabled prop
  };
}
