
"use client";

import { useEffect, useCallback, useMemo } from "react";
import { useGameData, type GameDataContextType } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import type { Orbling, BattleOutcome } from "./battleState"; // Ensure types are correctly defined/imported in battleState

import { useBattleState, type BattleStateReturnType } from "./battleState";
import { addLogMessageUtil, getOrblingWithLatestStatsUtil } from "./battleUtils";
import { advanceToNextActorLogic } from "./turnManager";
import { performPlayerAttackLogic, performEnemyActionLogic } from "./actionExecutor";
import { initializeBattleLogic, checkAndHandleGameOverLogic, handleBattleOutcomeLogic } from "./battleLifecycle";
import { AUTO_BATTLE_ACTION_DELAY, ENEMY_ACTION_DELAY } from "@/data/battleConstants";


export type { Orbling, BattleOutcome }; // Re-export types for pages that use useBattleLogic

export function useBattleLogic() {
  const gameDataContext = useGameData();
  const { gameData, updateOrblingName: updateContextOrblingName, isGameLoaded } = gameDataContext;
  const { playerOrblings: contextPlayerOrblings } = gameData;
  const { toast } = useToast();

  const battleState = useBattleState();
  const {
    playerParty, setPlayerParty,
    enemyParty, // Assuming enemyParty is part of battleState
    battleLog, // Assuming battleLog is part of battleState
    turnQueue, setTurnQueue,
    currentTurnIndex, setCurrentTurnIndex,
    roundCount, setRoundCount, // Assuming roundCount is part of battleState
    gameOver, setGameOver, // Assuming gameOver is part of battleState
    battleOutcome, // Assuming battleOutcome is part of battleState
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
    // initialPlayerPartyIdsRef, // Managed by battleLifecycle
    playerActionTimeoutRef, // Managed by battleState
    enemyActionTimeoutRef,  // Managed by battleState
    autoBattleActionTimeoutRef, // Managed by battleState
    clearAllActionTimeouts, // From battleState
  } = battleState;

  // --- Memoized Utility Wrappers ---
  const addLog = useCallback((message: string) => addLogMessageUtil(message, battleState.setBattleLog), [battleState.setBattleLog]);
  const getLatestActorStats = useCallback((actor: Orbling | undefined) =>
    getOrblingWithLatestStatsUtil(actor, playerParty, enemyParty), [playerParty, enemyParty]);

  // --- Memoized Core Logic Function Wrappers ---
  const checkGameOver = useCallback(() =>
    checkAndHandleGameOverLogic(battleState, isGameLoaded), [battleState, isGameLoaded]);

  const advanceTurn = useCallback(() =>
    advanceToNextActorLogic(battleState, checkGameOver), [battleState, checkGameOver]);

  const initializeBattle = useCallback(() =>
    initializeBattleLogic(battleState, gameDataContext, toast, advanceTurn),
    [battleState, gameDataContext, toast, advanceTurn]
  );

  const performAttack = useCallback((attacker: Orbling, target: Orbling) =>
    performPlayerAttackLogic(attacker, target, battleState, advanceTurn, checkGameOver),
    [battleState, advanceTurn, checkGameOver]
  );

  const performEnemyTurnAction = useCallback((enemy: Orbling) =>
    performEnemyActionLogic(enemy, battleState, advanceTurn, checkGameOver),
    [battleState, advanceTurn, checkGameOver]
  );

  // --- Auto-Battle Specific Logic ---
  const initiateAutoBattleAction = useCallback((actor: Orbling) => {
    if (gameOver || actor.currentHp <= 0 || !actor.isPlayer || !isAutoBattleEnabled) {
      isProcessingTurnRef.current = false; // Release lock if cannot proceed
      isAutoProcessingCurrentActorRef.current = false;
      if (!checkGameOver()) advanceTurn();
      return;
    }

    addLog(`Auto-Battle: ${actor.name} is taking action...`);
    setShowActionButtons(false);
    setIsTargeting(false);
    setSelectedTarget(null);

    const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
    if (livingEnemies.length === 0) {
      addLog("Auto-Battle: No living enemies to target.");
      isProcessingTurnRef.current = false; // Release lock
      isAutoProcessingCurrentActorRef.current = false;
      if (!checkGameOver()) advanceTurn();
      return;
    }
    const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];

    clearAllActionTimeouts(); // Clear any other pending action timeouts
    isAutoProcessingCurrentActorRef.current = true;

    autoBattleActionTimeoutRef.current = setTimeout(() => {
      isAutoProcessingCurrentActorRef.current = false; // This actor's auto pre-delay is done
      const currentActorForAction = getLatestActorStats(actor);
      const currentTargetForAction = getLatestActorStats(randomEnemyTarget);

      if (currentActorForAction && currentActorForAction.currentHp > 0 &&
          currentTargetForAction && currentTargetForAction.currentHp > 0 &&
          isAutoBattleEnabled // Re-check in case toggled off during delay
      ) {
        performAttack(currentActorForAction, currentTargetForAction);
        // performAttack will call advanceTurn, which releases isProcessingTurnRef
      } else {
        addLog(`Auto-battle for ${actor.name} aborted.`);
        if (!checkGameOver()) advanceTurn(); // Ensure turn advances
        else isProcessingTurnRef.current = false; // Release lock if game over
      }
    }, AUTO_BATTLE_ACTION_DELAY);
  }, [
    gameOver, isAutoBattleEnabled, enemyParty, addLog, checkGameOver, advanceTurn,
    performAttack, getLatestActorStats, battleState // Pass full battleState for its refs/setters
  ]);


  // --- Main Turn Processing useEffect ---
  useEffect(() => {
    if (gameOver || !isGameLoaded || !initialBattleSetupDoneRef.current) return;
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current) return;

    const actor = currentActorForDisplayRef.current;

    if (!actor || actor.currentHp <= 0) {
      isProcessingTurnRef.current = true; advanceTurn(); return;
    }

    isProcessingTurnRef.current = true;
    addLog(`It's ${actor.name}'s turn.`);
    setActivePlayerOrbling(actor.isPlayer ? actor : null);

    if (actor.isPlayer) {
      if (isAutoBattleEnabled) {
        initiateAutoBattleAction(actor);
      } else {
        setShowActionButtons(true); setIsTargeting(false);
        isProcessingTurnRef.current = false; // Allow UI interaction
      }
    } else { // Enemy turn
      setShowActionButtons(false); setIsTargeting(false);
      isHandlingActionDelayRef.current = true;
      if (enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);
      enemyActionTimeoutRef.current = setTimeout(() => {
        isHandlingActionDelayRef.current = false;
        const stillCurrentEnemy = getLatestActorStats(actor);
        if (stillCurrentEnemy?.id === actor.id && stillCurrentEnemy.currentHp > 0 && !stillCurrentEnemy.isPlayer && !gameOver) {
          performEnemyTurnAction(stillCurrentEnemy);
        } else if (!gameOver) {
          addLog(`Enemy ${actor?.name || 'N/A'} cannot act. Advancing.`);
          if(!checkGameOver()) advanceTurn(); else isProcessingTurnRef.current = false;
        } else {
          isProcessingTurnRef.current = false;
        }
      }, ENEMY_ACTION_DELAY / 2);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    // Key triggers for re-evaluation:
    currentActorForDisplayRef.current, // Effectively, when the actor pointer changes
    gameOver, isGameLoaded, isAutoBattleEnabled,
    // Stable callbacks:
    advanceTurn, performEnemyTurnAction, initiateAutoBattleAction, addLog,
    getLatestActorStats, checkGameOver,
    // Include turnQueue and currentTurnIndex to ensure re-evaluation if the queue/index changes from outside
    turnQueue, currentTurnIndex
  ]);


  // --- UI Interaction Callbacks ---
  const onAttackClick = useCallback(() => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoBattleEnabled) return;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLog(`${activePlayerOrbling.name}, select a target to attack.`);
  }, [gameOver, activePlayerOrbling, isTargeting, isAutoBattleEnabled, addLog, battleState]);

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabled) return;
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current) {
      addLog("Previous action still processing. Please wait."); return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLog("Cannot target your own team members for an attack!"); return;
    }
    isProcessingTurnRef.current = true;
    setSelectedTarget(target);
    performAttack(activePlayerOrbling, target);
  }, [gameOver, activePlayerOrbling, isTargeting, isAutoBattleEnabled, performAttack, addLog, battleState]);

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName);
    const nameTrimmed = newName.trim() || "Orbling";
    setPlayerParty(prev => prev.map(o => o.id === orblingId ? { ...o, name: nameTrimmed } : o));
    setTurnQueue(prev => prev.map(o => o.id === orblingId ? { ...o, name: nameTrimmed } : o));
    if (currentActorForDisplayRef.current?.id === orblingId) {
      currentActorForDisplayRef.current = { ...currentActorForDisplayRef.current, name: nameTrimmed };
    }
    if (activePlayerOrbling?.id === orblingId) {
      setActivePlayerOrbling(prev => prev ? { ...prev, name: nameTrimmed } : null);
    }
  }, [updateContextOrblingName, battleState]);

  const toggleAutoBattle = useCallback(() => {
    const newAutoBattleState = !isAutoBattleEnabled;
    setIsAutoBattleEnabled(newAutoBattleState);
    addLog(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);

    if (newAutoBattleState) {
      const currentActor = currentActorForDisplayRef.current;
      if (currentActor?.isPlayer && currentActor.currentHp > 0 && showActionButtons &&
          !isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !isAutoProcessingCurrentActorRef.current && !gameOver) {
        isProcessingTurnRef.current = true;
        initiateAutoBattleAction(currentActor);
      }
    } else { // Turning OFF
      if (isAutoProcessingCurrentActorRef.current) {
        clearAllActionTimeouts(); // Clear pending auto-battle action
        isAutoProcessingCurrentActorRef.current = false;
        const currentActor = currentActorForDisplayRef.current;
        if (currentActor?.isPlayer && currentActor.currentHp > 0 && !gameOver) {
          setShowActionButtons(true); setActivePlayerOrbling(currentActor); setIsTargeting(false);
          addLog(`${currentActor.name}, select an action.`);
        }
        isProcessingTurnRef.current = false; // Release lock for manual control
      } else if (isProcessingTurnRef.current && activePlayerOrbling?.isPlayer && !isHandlingActionDelayRef.current) {
         // If it was player's turn, processing was true, but no auto-action was pending.
         setShowActionButtons(true); setIsTargeting(false);
         isProcessingTurnRef.current = false; // Release for manual.
      }
    }
  }, [isAutoBattleEnabled, showActionButtons, gameOver, initiateAutoBattleAction, addLog, battleState]);

  // --- Context Synchronization & Battle Outcome Effects ---
  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current) {
      handleBattleOutcomeLogic(battleState, gameDataContext);
    }
  }, [gameOver, battleState, gameDataContext]);

  useEffect(() => {
    if (isGameLoaded && initialBattleSetupDoneRef.current) {
      let nameChangedInBattle = false;
      const updatedPlayerParty = playerParty.map(bo => {
        const co = contextPlayerOrblings.find(c => c.id === bo.id);
        if (co && bo.name !== co.name) { nameChangedInBattle = true; return { ...bo, name: co.name };}
        return bo;
      });
      if (nameChangedInBattle) setPlayerParty(updatedPlayerParty);

      setTurnQueue(prevQ => prevQ.map(qo => {
        if (qo.isPlayer) {
          const co = contextPlayerOrblings.find(c => c.id === qo.id);
          return (co && qo.name !== co.name) ? { ...qo, name: co.name } : qo;
        } return qo;
      }));
      if (currentActorForDisplayRef.current?.isPlayer) {
        const co = contextPlayerOrblings.find(c => c.id === currentActorForDisplayRef.current?.id);
        if (co && currentActorForDisplayRef.current.name !== co.name) {
          currentActorForDisplayRef.current = { ...currentActorForDisplayRef.current, name: co.name };
        }
      }
      if (activePlayerOrbling?.isPlayer) {
        const co = contextPlayerOrblings.find(c => c.id === activePlayerOrbling.id);
        if (co && activePlayerOrbling.name !== co.name) {
          setActivePlayerOrbling(prev => prev ? { ...prev, name: co.name } : null);
        }
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, battleState]);


  // Memoized value for the current actor to pass to UI
  const currentActorForUI = useMemo(() => {
    return currentActorForDisplayRef.current;
  }, [turnQueue, currentTurnIndex, playerParty, enemyParty]);

  return {
    playerParty, enemyParty, battleLog, turnQueue,
    activePlayerOrbling, selectedTarget, isTargeting, gameOver, battleOutcome,
    showActionButtons, roundCount,
    initializeBattle,
    onAttackClick, onTargetSelect,
    currentActorForDisplay: currentActorForUI,
    updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null),
    isAutoBattleEnabled, toggleAutoBattle,
    isProcessingTurn: isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoProcessingCurrentActorRef.current,
  };
}
