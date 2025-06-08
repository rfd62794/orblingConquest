
"use client";

import { useEffect, useCallback, useMemo, useRef }
from "react";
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
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
    isProcessingTurn,
  } = battleStore;

  // Destructure actions that are directly called within this hook's callbacks
  // Actions passed to services will be via battleActionsForServices
  const {
    addLogMessage, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
    setIsProcessingTurn,
  } = battleStore;

  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver);

  const battleActionsForServices = useMemo(() => ({
    addLogMessage: battleStore.addLogMessage,
    setBattleOutcome: battleStore.setBattleOutcome,
    setActivePlayerOrbling: battleStore.setActivePlayerOrbling,
    setSelectedTarget: battleStore.setSelectedTarget,
    setIsTargeting: battleStore.setIsTargeting,
    setShowActionButtons: battleStore.setShowActionButtons,
    setIsAutoBattleEnabled: battleStore.setIsAutoBattleEnabled,
    setIsProcessingTurn: battleStore.setIsProcessingTurn,
    updateOrblingHpInParty: battleStore.updateOrblingHpInParty,
    setPlayerParty: battleStore.setPlayerParty,
    setEnemyParty: battleStore.setEnemyParty,
    clearBattleLog: battleStore.clearBattleLog,
    setTurnQueue: battleStore.setTurnQueue,
    setCurrentTurnIndex: battleStore.setCurrentTurnIndex,
    setCurrentActorId: battleStore.setCurrentActorId,
    setRoundCount: battleStore.setRoundCount,
    setGameOver: battleStore.setGameOver,
    resetBattleState: battleStore.resetBattleState,
    initializeBattleParties: battleStore.initializeBattleParties,
  }), [battleStore.addLogMessage, battleStore.setBattleOutcome, battleStore.setActivePlayerOrbling, battleStore.setSelectedTarget, battleStore.setIsTargeting, battleStore.setShowActionButtons, battleStore.setIsAutoBattleEnabled, battleStore.setIsProcessingTurn, battleStore.updateOrblingHpInParty, battleStore.setPlayerParty, battleStore.setEnemyParty, battleStore.clearBattleLog, battleStore.setTurnQueue, battleStore.setCurrentTurnIndex, battleStore.setCurrentActorId, battleStore.setRoundCount, battleStore.setGameOver, battleStore.resetBattleState, battleStore.initializeBattleParties]);


  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast), [gameDataContext, toast]);
  const battleFlowService = useMemo(() => new BattleFlowService(useBattleStateStore.getState, battleActionsForServices, battleOutcomeService), [battleActionsForServices, battleOutcomeService]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(useBattleStateStore.getState, battleActionsForServices), [battleActionsForServices]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, useBattleStateStore.getState, battleActionsForServices), [actionExecutionService, battleActionsForServices]);


  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => {
    return () => {
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, []);

  const initializeBattleWrapper = useCallback((): boolean => {
    if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    setIsProcessingTurn(false);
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
  }, [gameDataContext.gameData, toast, battleFlowService, setIsProcessingTurn]);


  useEffect(() => { // Main Turn Processing Logic
    if (gameOverRef.current || !currentActorId) {
      if (isProcessingTurn) setIsProcessingTurn(false);
      return;
    }

    // Fetch the current actor's data fresh from the store inside the effect
    const currentBattleState = useBattleStateStore.getState(); // Get latest state
    const actor = [...currentBattleState.playerParty, ...currentBattleState.enemyParty].find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      // Ensure isProcessingTurn is false if we bail out here
      if (currentBattleState.isProcessingTurn) battleActionsForServices.setIsProcessingTurn(false);
      return;
    }

    // Set activePlayerOrbling for UI, only if it's a manual player turn
    if (actor.isPlayer && !currentBattleState.isAutoBattleEnabled) {
      battleActionsForServices.setActivePlayerOrbling(actor);
    } else {
      battleActionsForServices.setActivePlayerOrbling(null);
    }

    if (actor.isPlayer) {
      if (currentBattleState.isAutoBattleEnabled) {
        if (currentBattleState.isProcessingTurn) return; // Already processing this actor's auto turn
        battleActionsForServices.setIsProcessingTurn(true);
        battleActionsForServices.setShowActionButtons(false);
        battleActionsForServices.setIsTargeting(false);
        battleActionsForServices.addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        actionTimeoutRef.current = setTimeout(() => {
          const latestStateForAI = useBattleStateStore.getState();
          aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          battleActionsForServices.setIsProcessingTurn(false);
        }, AUTO_BATTLE_ACTION_DELAY);
      } else { // Manual player turn
        battleActionsForServices.setShowActionButtons(true);
        battleActionsForServices.setIsTargeting(false);
        if (currentBattleState.isProcessingTurn) battleActionsForServices.setIsProcessingTurn(false);
      }
    } else { // Enemy turn
      if (currentBattleState.isProcessingTurn) return;
      battleActionsForServices.setIsProcessingTurn(true);
      battleActionsForServices.setShowActionButtons(false);
      battleActionsForServices.setIsTargeting(false);
      battleActionsForServices.addLogMessage(`Enemy ${actor.name} is thinking...`);
      actionTimeoutRef.current = setTimeout(() => {
        const latestStateForAI = useBattleStateStore.getState();
        aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        battleActionsForServices.setIsProcessingTurn(false);
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleFlowService, aiControllerService, battleActionsForServices]);
  // Removed isProcessingTurn, addLogMessage, setActivePlayerOrbling etc. from deps
  // State setters should not be dependencies if the effect also calls them.
  // Reactive state values like isProcessingTurn are checked inside the effect.

  const onAttackClick = useCallback(() => {
    const currentActorFromStore = useBattleStateStore.getState().activePlayerOrbling;
    const currentStoreState = useBattleStateStore.getState(); // For isTargeting, isProcessingTurn

    if (gameOverRef.current || !currentActorFromStore || currentActorFromStore.currentHp <= 0 || currentStoreState.isTargeting || currentStoreState.isAutoBattleEnabled || currentStoreState.isProcessingTurn) return;

    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${currentActorFromStore.name}, select a target.`);
  }, [addLogMessage, setIsTargeting, setShowActionButtons]);


  const onTargetSelect = useCallback((target: Orbling) => {
    const currentActorFromStore = useBattleStateStore.getState().activePlayerOrbling;
    const currentStoreState = useBattleStateStore.getState();

    if (gameOverRef.current || !currentActorFromStore || currentActorFromStore.currentHp <= 0 || target.currentHp <= 0 || !currentStoreState.isTargeting || currentStoreState.isAutoBattleEnabled || currentStoreState.isProcessingTurn) {
      if (currentStoreState.isTargeting) {
        setIsTargeting(false);
        if (!currentStoreState.isAutoBattleEnabled && currentActorFromStore && currentActorFromStore.currentHp > 0) {
          setShowActionButtons(true);
        }
      }
      return;
    }
    if (target.isPlayer === currentActorFromStore.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!");
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }

    setIsProcessingTurn(true);
    setShowActionButtons(false);
    setIsTargeting(false);

    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(currentActorFromStore, target);
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      setIsProcessingTurn(false);
    }, PLAYER_ACTION_DELAY);

  }, [actionExecutionService, battleFlowService, addLogMessage, setIsTargeting, setShowActionButtons, setIsProcessingTurn]);


  const toggleAutoBattle = useCallback(() => {
    const currentStoreState = useBattleStateStore.getState();
    if (currentStoreState.gameOver || currentStoreState.isProcessingTurn) {
      addLogMessage(`Cannot toggle auto-battle now. ${currentStoreState.gameOver ? 'Game over.' : 'Turn processing.'}`);
      return;
    }
    const newAutoBattleState = !currentStoreState.isAutoBattleEnabled;
    setIsAutoBattleEnabled(newAutoBattleState);
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);

    // If turning ON auto-battle and it's a player's turn, trigger AI processing
    if (newAutoBattleState && currentStoreState.currentActorId) {
        const actor = [...currentStoreState.playerParty, ...currentStoreState.enemyParty].find(o => o.id === currentStoreState.currentActorId);
        if (actor && actor.isPlayer && actor.currentHp > 0 && !currentStoreState.isProcessingTurn) {
            // This will be picked up by the main useEffect
        }
    }

  }, [addLogMessage, setIsAutoBattleEnabled]);


  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName);

    const store = useBattleStateStore.getState();
    const updatedPlayerParty = store.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    const updatedTurnQueue = store.turnQueue.map(o => o.id === orblingId && o.isPlayer ? {...o, name: newName} : o);

    battleActionsForServices.setPlayerParty(updatedPlayerParty);
    battleActionsForServices.setTurnQueue(updatedTurnQueue);

    if (store.activePlayerOrbling?.id === orblingId) {
      battleActionsForServices.setActivePlayerOrbling({...store.activePlayerOrbling, name: newName });
    }
  }, [gameDataContext, battleActionsForServices]);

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
    