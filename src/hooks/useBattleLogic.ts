
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { useBattleStateStore, type Orbling, type BattleOutcome } from "@/services/BattleStateService";
import { BattleInitializationService } from "@/services/BattleInitializationService";
import { BattleFlowService } from "@/services/BattleFlowService";
import { ActionExecutionService } from "@/services/ActionExecutionService";
import { AIControllerService } from "@/services/AIControllerService";
import { BattleOutcomeService } from "@/services/BattleOutcomeService";
import { AUTO_BATTLE_ACTION_DELAY, ENEMY_ACTION_DELAY, PLAYER_ACTION_DELAY } from "@/data/battleConstants";

export type { Orbling, BattleOutcome };

export function useBattleLogic() {
  const gameDataContext = useGameData();
  const { isGameLoaded } = gameDataContext;
  const { toast } = useToast();

  const battleStore = useBattleStateStore();
  // Destructure ALL state slices AND actions needed in this hook directly from the store
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
    isProcessingTurn, // state slice

    // ACTIONS:
    addLogMessage,
    setBattleOutcome,
    setActivePlayerOrbling,
    setSelectedTarget,
    setIsTargeting,
    setShowActionButtons,
    setIsAutoBattleEnabled,
    setIsProcessingTurn, // action from store
    updateOrblingHpInParty,
    setPlayerParty,
    setEnemyParty,
    clearBattleLog,
    setTurnQueue,
    setCurrentTurnIndex,
    setCurrentActorId,
    setRoundCount,
    setGameOver, // Note: aliased from setStoreGameOver in prev attempt, now direct
    resetBattleState,
    initializeBattleParties
  } = battleStore;


  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver); // Keep this ref to track game over for timeouts

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  // This object passes actions to services.
  // It depends on the action functions from the store, which are stable.
  const battleActionsForServices = useMemo(() => ({
    addLogMessage,
    setBattleOutcome,
    setActivePlayerOrbling,
    setSelectedTarget,
    setIsTargeting,
    setShowActionButtons,
    setIsAutoBattleEnabled,
    setIsProcessingTurn,
    updateOrblingHpInParty,
    setPlayerParty,
    setEnemyParty,
    clearBattleLog,
    setTurnQueue,
    setCurrentTurnIndex,
    setCurrentActorId,
    setRoundCount,
    setGameOver,
    resetBattleState,
    initializeBattleParties
  }), [
    addLogMessage, setBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled, setIsProcessingTurn,
    updateOrblingHpInParty, setPlayerParty, setEnemyParty, clearBattleLog,
    setTurnQueue, setCurrentTurnIndex, setCurrentActorId, setRoundCount,
    setGameOver, resetBattleState, initializeBattleParties
  ]);

  // Instantiate services with necessary dependencies
  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast), [gameDataContext, toast]);
  const battleFlowService = useMemo(() => new BattleFlowService(useBattleStateStore.getState, battleActionsForServices, battleOutcomeService), [battleActionsForServices, battleOutcomeService]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(useBattleStateStore.getState, battleActionsForServices), [battleActionsForServices]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, useBattleStateStore.getState, battleActionsForServices), [actionExecutionService, battleActionsForServices]);


  useEffect(() => {
    return () => {
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, []);

  const initializeBattleWrapper = useCallback((): boolean => {
    if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);

    // Debug log to inspect battleStore right before the problematic call
    // console.log("[useBattleLogic] initializeBattleWrapper: battleStore keys:", Object.keys(battleStore));
    // console.log("[useBattleLogic] initializeBattleWrapper: typeof battleStore.setIsProcessingTurn:", typeof battleStore.setIsProcessingTurn);
    // console.log("[useBattleLogic] initializeBattleWrapper: Direct typeof setIsProcessingTurn:", typeof setIsProcessingTurn);


    setIsProcessingTurn(false); // Use the destructured action
    gameOverRef.current = null;

    const initialPartiesResult = BattleInitializationService.initializeBattle(gameDataContext.gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      const battleStarted = battleFlowService.startBattle(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      if (!battleStarted) {
        gameOverRef.current = useBattleStateStore.getState().gameOver;
        return false;
      }
      return true;
    } else {
      return false;
    }
  }, [gameDataContext.gameData, toast, battleFlowService, setIsProcessingTurn]); // Depends on destructured setIsProcessingTurn

  useEffect(() => { // Main Turn Processing Logic
    if (gameOverRef.current || !currentActorId || isProcessingTurn) {
      return;
    }

    setIsProcessingTurn(true);

    const currentBattleState = useBattleStateStore.getState(); // Get fresh state for actor finding
    const actor = [...currentBattleState.playerParty, ...currentBattleState.enemyParty].find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      setIsProcessingTurn(false);
      return;
    }

    setActivePlayerOrbling(actor.isPlayer && !isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (isAutoBattleEnabled) {
        setShowActionButtons(false);
        setIsTargeting(false);
        addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        actionTimeoutRef.current = setTimeout(() => {
          const latestStateForAI = useBattleStateStore.getState();
          aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          setIsProcessingTurn(false);
        }, AUTO_BATTLE_ACTION_DELAY);
      } else {
        setShowActionButtons(true);
        setIsTargeting(false);
        setIsProcessingTurn(false);
      }
    } else {
      setShowActionButtons(false);
      setIsTargeting(false);
      addLogMessage(`Enemy ${actor.name} is thinking...`);
      actionTimeoutRef.current = setTimeout(() => {
        const latestStateForAI = useBattleStateStore.getState();
        aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        setIsProcessingTurn(false);
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, isAutoBattleEnabled, isProcessingTurn, // These are key reactive values
      battleFlowService, aiControllerService, // Services are stable
      // Actions are stable and don't need to be dependencies if called directly
      // Actions used: setIsProcessingTurn, setActivePlayerOrbling, setShowActionButtons, setIsTargeting, addLogMessage
      // We can add specific actions if their logic changes based on component props, but here they are called as-is.
      // For safety, let's list the actions used inside this effect if they come from props or could change.
      // Here, they come from the store and are stable, so the primary reactive values are enough.
      // For even stricter ESLint, you might add them:
      setIsProcessingTurn, setActivePlayerOrbling, setShowActionButtons, setIsTargeting, addLogMessage
    ]);

  const onAttackClick = useCallback(() => {
    // Read fresh state for checks
    const currentActive = activePlayerOrbling; // From destructured state
    const currentIsTargeting = isTargeting;
    const currentIsAutoBattle = isAutoBattleEnabled;
    const currentIsProcessing = isProcessingTurn;

    if (gameOverRef.current || !currentActive || currentActive.currentHp <= 0 || currentIsTargeting || currentIsAutoBattle || currentIsProcessing) return;

    setIsProcessingTurn(true);
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${currentActive.name}, select a target.`);
    setIsProcessingTurn(false);
  }, [activePlayerOrbling, isTargeting, isAutoBattleEnabled, isProcessingTurn, // state values
      setIsProcessingTurn, setIsTargeting, setShowActionButtons, addLogMessage // actions
    ]);

  const onTargetSelect = useCallback((target: Orbling) => {
    const currentActive = activePlayerOrbling;
    const currentIsTargeting = isTargeting;
    const currentIsAutoBattle = isAutoBattleEnabled;
    const currentIsProcessing = isProcessingTurn;

    if (gameOverRef.current || !currentActive || currentActive.currentHp <= 0 || target.currentHp <= 0 || !currentIsTargeting || currentIsAutoBattle || currentIsProcessing) {
      if (currentIsTargeting) {
        setIsTargeting(false);
        if (!currentIsAutoBattle && currentActive && currentActive.currentHp > 0) {
          setShowActionButtons(true);
        }
      }
      return;
    }
    if (target.isPlayer === currentActive.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!");
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }

    setIsProcessingTurn(true);
    setShowActionButtons(false);
    setIsTargeting(false);

    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(currentActive, target);
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      setIsProcessingTurn(false);
    }, PLAYER_ACTION_DELAY);

  }, [activePlayerOrbling, isTargeting, isAutoBattleEnabled, isProcessingTurn, // state values
      actionExecutionService, battleFlowService, // services
      addLogMessage, setIsTargeting, setShowActionButtons, setIsProcessingTurn // actions
    ]);

  const toggleAutoBattle = useCallback(() => {
    if (gameOver || isProcessingTurn) {
      addLogMessage(`Cannot toggle auto-battle now. ${gameOver ? 'Game over.' : 'Turn processing.'}`);
      return;
    }
    const newAutoBattleState = !isAutoBattleEnabled;
    setIsAutoBattleEnabled(newAutoBattleState);
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);
  }, [gameOver, isProcessingTurn, isAutoBattleEnabled, setIsAutoBattleEnabled, addLogMessage]);

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName);

    const updatedPlayerPartyArray = playerParty.map(p => p.id === orblingId ? { ...p, name: newName } : p);
    const updatedTurnQueueArray = turnQueue.map(o => o.id === orblingId && o.isPlayer ? { ...o, name: newName } : o);

    setPlayerParty(updatedPlayerPartyArray);
    setTurnQueue(updatedTurnQueueArray);

    if (activePlayerOrbling?.id === orblingId) {
      setActivePlayerOrbling({ ...activePlayerOrbling, name: newName });
    }
  }, [gameDataContext, playerParty, turnQueue, activePlayerOrbling, setPlayerParty, setTurnQueue, setActivePlayerOrbling]);

  const currentActorForUI = useMemo(() => {
    if (!currentActorId) return null;
    return [...playerParty, ...enemyParty].find(o => o.id === currentActorId) || null;
  }, [currentActorId, playerParty, enemyParty]);

  const isBattleReady = useMemo(() => {
    return isGameLoaded && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null);
  }, [isGameLoaded, playerParty, enemyParty, gameOver]);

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
    isAutoBattleEnabled,
    currentActorId,
    initializeBattle: initializeBattleWrapper,
    onAttackClick, onTargetSelect,
    updateOrblingName: updateOrblingNameInBattle,
    toggleAutoBattle,
    currentActorForDisplay: currentActorForUI,
    isBattleReady,
    isProcessingTurn,
  };
}

    