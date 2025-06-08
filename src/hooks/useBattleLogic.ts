
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData, type GameDataContextType } from "@/contexts/GameDataContext";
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
    setPlayerParty, setEnemyParty, setBattleLog, setTurnQueue, setCurrentTurnIndex, setRoundCount,
    setGameOver, setBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
    currentActorForDisplayRef, isProcessingTurnRef, isHandlingActionDelayRef,
    isAutoProcessingCurrentActorRef, initialBattleSetupDoneRef, initialPlayerPartyIdsRef,
    isAutoBattleEnabledRef, gameOverRef, loggedTurnStartKeyRef,
    playerActionTimeoutRef, enemyActionTimeoutRef, autoBattleActionTimeoutRef,
    clearAllActionTimeouts,
  } = battleState;


  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver, gameOverRef]);

  useEffect(() => {
    isAutoBattleEnabledRef.current = isAutoBattleEnabled;
  }, [isAutoBattleEnabled, isAutoBattleEnabledRef]);

  const addLogMessage = useCallback((message: string) => {
    addLogMessageUtil(message, setBattleLog);
  }, [setBattleLog]);

  const checkGameOver = useCallback(() => {
    return checkAndHandleGameOverLogic(battleState, gameDataContext);
  }, [battleState, gameDataContext]);

  const advanceTurn = useCallback(() => {
    advanceToNextActorLogic(battleState, checkGameOver, gameOverRef);
  }, [battleState, checkGameOver, gameOverRef]);

  const performAttack = useCallback((attacker: Orbling, target: Orbling) => {
    performPlayerAttackLogic(attacker, target, battleState, advanceTurn, checkGameOver);
  }, [battleState, advanceTurn, checkGameOver]);

  const performEnemyTurn = useCallback((enemy: Orbling) => {
    performEnemyActionLogic(enemy, battleState, advanceTurn, checkGameOver);
  }, [battleState, advanceTurn, checkGameOver]);

  const initiateAutoBattleAction = useCallback((actor: Orbling) => {
    if (gameOverRef.current || actor.currentHp <= 0 || !actor.isPlayer || !isAutoBattleEnabledRef.current) {
      if (isAutoProcessingCurrentActorRef.current) isAutoProcessingCurrentActorRef.current = false;
      if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
        // isProcessingTurnRef should be false already if player turn for auto battle,
        // but if it got stuck, advance.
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
    isAutoProcessingCurrentActorRef.current = true; // Lock for this specific auto-action's delay

    autoBattleActionTimeoutRef.current = setTimeout(() => {
      isAutoProcessingCurrentActorRef.current = false; // Release this specific lock
      const currentActorForAction = getOrblingWithLatestStatsUtil(actor, playerParty, enemyParty);
      const currentTargetForAction = getOrblingWithLatestStatsUtil(randomEnemyTarget, playerParty, enemyParty);

      if (currentActorForAction?.currentHp > 0 && currentTargetForAction?.currentHp > 0 && isAutoBattleEnabledRef.current && !gameOverRef.current) {
        performAttack(currentActorForAction, currentTargetForAction); // performAttack handles its own post-action delay & advanceTurn
      } else {
        addLogMessage(`Auto-battle for ${actor.name} aborted.`);
        // If the auto-attack didn't happen, and no other delay is active,
        // release the main processing lock (if held) and try to advance.
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()) {
            advanceTurn();
        } else if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !checkGameOver()){
            // If main lock was not held (e.g. toggled off then on quickly), still advance
            advanceTurn();
        }
      }
    }, AUTO_BATTLE_ACTION_DELAY);
  }, [enemyParty, playerParty, performAttack, advanceTurn, checkGameOver, addLogMessage, clearAllActionTimeouts, autoBattleActionTimeoutRef, isAutoProcessingCurrentActorRef, isProcessingTurnRef, isHandlingActionDelayRef]);


  const toggleAutoBattle = useCallback(() => {
    const newAutoBattleState = !isAutoBattleEnabledRef.current;
    setIsAutoBattleEnabled(newAutoBattleState); // This updates state and ref via useEffect
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);

    const actor = currentActorForDisplayRef.current;

    if (newAutoBattleState) { // Turning ON
      setShowActionButtons(false);
      setIsTargeting(false);
      setSelectedTarget(null);
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        if (!isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current) {
          isProcessingTurnRef.current = true; // Acquire main lock for auto-battle initiation
          initiateAutoBattleAction(actor);
        }
      }
    } else { // Turning OFF
      clearAllActionTimeouts(); // Clears autoBattleActionTimeoutRef among others
      isAutoProcessingCurrentActorRef.current = false; // Ensure this specific lock is off
      if (actor?.isPlayer && actor.currentHp > 0 && !gameOverRef.current) {
        setShowActionButtons(true);
        setActivePlayerOrbling(actor);
        setIsTargeting(false);
        // Release the main processing lock if it was held by the auto-battle system
        // and no other post-action delay is active.
        if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current) {
           isProcessingTurnRef.current = false;
        }
      } else if (isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !activePlayerOrbling) {
         isProcessingTurnRef.current = false;
      }
    }
  }, [
    addLogMessage, setIsAutoBattleEnabled,
    setShowActionButtons, setIsTargeting, setSelectedTarget, setActivePlayerOrbling,
    initiateAutoBattleAction, clearAllActionTimeouts, activePlayerOrbling
  ]);

  const initializeBattleWrapper = useCallback(() => {
    clearAllActionTimeouts();
    isProcessingTurnRef.current = false;
    isHandlingActionDelayRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    initialBattleSetupDoneRef.current = false;
    loggedTurnStartKeyRef.current = null;
    setIsAutoBattleEnabled(false);
    gameOverRef.current = null;

    const success = initializeBattleLogic(battleState, gameDataContext, toast);
    initialBattleSetupDoneRef.current = true;

    if (success) {
      setTimeout(() => {
        if (!gameOverRef.current) {
          // Directly set up for the first turn
          const currentBattleState = battleState; // Capture current state
          const firstTurnQueue = [...currentBattleState.playerParty, ...currentBattleState.enemyParty]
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
            // The mainTurnProcessingEffect will now pick this up.
            // No need to set isProcessingTurnRef.current = true here; the effect will do it.
          } else {
            // No one is alive to start the battle
            if (!checkGameOver()) {
                addLogMessage("No living Orblings to start the battle.");
            }
             if(isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Ensure lock is off if battle ends here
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
  }, [battleState, gameDataContext, toast, checkGameOver, addLogMessage, setTurnQueue, setRoundCount, setCurrentTurnIndex, clearAllActionTimeouts, setIsAutoBattleEnabled]);


  // MAIN TURN PROCESSING useEffect
  const mainTurnProcessingEffect = useEffect(() => {
    if (gameOverRef.current) {
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    if (!isGameLoaded || !initialBattleSetupDoneRef.current) return;
    if (isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) return;
    if (isProcessingTurnRef.current && currentTurnIndex !== -1 && roundCount > 0) return;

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

    isProcessingTurnRef.current = true;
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
    isGameLoaded, currentTurnIndex, turnQueue, playerParty, enemyParty, roundCount,
    setActivePlayerOrbling, setShowActionButtons, setIsTargeting, setSelectedTarget,
    advanceTurn, initiateAutoBattleAction, performEnemyTurn, checkGameOver, addLogMessage
  ]);


  useEffect(() => {
    if (!isGameLoaded || !initialBattleSetupDoneRef.current || !playerParty.length) return;
    let namesActuallyChanged = false;
    const updatedPlayerParty = playerParty.map(battleOrbling => {
      const contextOrbling = contextPlayerOrblings.find(co => co.id === battleOrbling.id);
      if (contextOrbling && battleOrbling.name !== contextOrbling.name) {
        namesActuallyChanged = true;
        return { ...battleOrbling, name: contextOrbling.name };
      }
      return battleOrbling;
    });

    if (namesActuallyChanged) {
      setPlayerParty(updatedPlayerParty);
      setTurnQueue(prevQ => prevQ.map(qo => {
        if (qo.isPlayer) {
          const updatedPlayer = updatedPlayerParty.find(p => p.id === qo.id);
          return updatedPlayer || qo;
        }
        return qo;
      }));
      if (currentActorForDisplayRef.current?.isPlayer) {
        const updatedActor = updatedPlayerParty.find(p => p.id === currentActorForDisplayRef.current?.id);
        if (updatedActor) currentActorForDisplayRef.current = updatedActor;
      }
      if (activePlayerOrbling?.isPlayer) {
        const updatedActive = updatedPlayerParty.find(p => p.id === activePlayerOrbling.id);
        if (updatedActive) setActivePlayerOrbling(updatedActive);
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, playerParty, activePlayerOrbling, setPlayerParty, setTurnQueue, setActivePlayerOrbling, initialBattleSetupDoneRef, currentActorForDisplayRef]);


  useEffect(() => {
    if (gameOverRef.current && initialBattleSetupDoneRef.current && !battleOutcome) {
      handleBattleOutcomeLogic(battleState, gameDataContext);
      if (isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      clearAllActionTimeouts();
    }
  }, [gameOver, battleOutcome, battleState, gameDataContext, clearAllActionTimeouts, initialBattleSetupDoneRef]);

  const onAttackClick = useCallback(() => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isAutoBattleEnabledRef.current) return;
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current) {
      addLogMessage("Battle system is busy. Please wait."); return;
    }
    isProcessingTurnRef.current = true;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  }, [activePlayerOrbling, isTargeting, addLogMessage, setIsTargeting, setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabledRef.current) {
      if (isTargeting && !isAutoBattleEnabledRef.current) {
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
         setShowActionButtons(true);
         setIsTargeting(false);
      }
      return;
    }
    if (!isProcessingTurnRef.current && !isAutoBattleEnabledRef.current) {
      addLogMessage("Target selection error: Not ready for action."); return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!");
      isProcessingTurnRef.current = false;
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }
    setSelectedTarget(target);
    performAttack(activePlayerOrbling, target);
  }, [activePlayerOrbling, isTargeting, performAttack, addLogMessage, setSelectedTarget, setIsTargeting, setShowActionButtons]);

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
  }, [turnQueue, currentTurnIndex, playerParty, enemyParty, initialBattleSetupDoneRef]);

  const anyProcessingLockActive = isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current;
  const isBattleFullyLoadedAndActive = isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null);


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
    toggleAutoBattle,
    isProcessingTurn: anyProcessingLockActive,
  };
}
