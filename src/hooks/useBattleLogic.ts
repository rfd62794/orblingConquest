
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
  
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
    isProcessingTurn,
    // Actions:
    addLogMessage, 
    setBattleOutcome: setStoreBattleOutcome, 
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
    setCurrentActorId: setStoreCurrentActorId, // Renamed to avoid conflict
    setRoundCount,
    setGameOver: setStoreGameOver, // Renamed to avoid conflict
    resetBattleState, 
    initializeBattleParties: storeInitializeBattleParties, // Renamed
  } = useBattleStateStore();

  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver);

  // Memoize an object containing all stable action functions from the store
  const battleActionsForServices = useMemo(() => ({
    addLogMessage, setBattleOutcome: setStoreBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
    setIsProcessingTurn, updateOrblingHpInParty, setPlayerParty, setEnemyParty,
    clearBattleLog, setTurnQueue, setCurrentTurnIndex, setCurrentActorId: setStoreCurrentActorId, setRoundCount,
    setGameOver: setStoreGameOver, resetBattleState, initializeBattleParties: storeInitializeBattleParties,
  }), [
    addLogMessage, setStoreBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
    setIsProcessingTurn, updateOrblingHpInParty, setPlayerParty, setEnemyParty,
    clearBattleLog, setTurnQueue, setCurrentTurnIndex, setStoreCurrentActorId, setRoundCount,
    setStoreGameOver, resetBattleState, storeInitializeBattleParties,
  ]);

  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast), [gameDataContext, toast]);
  
  const battleFlowService = useMemo(() => new BattleFlowService(
    useBattleStateStore.getState, 
    battleActionsForServices, 
    battleOutcomeService
  ), [battleActionsForServices, battleOutcomeService]);

  const actionExecutionService = useMemo(() => new ActionExecutionService(
    useBattleStateStore.getState, 
    battleActionsForServices
  ), [battleActionsForServices]);
  
  const aiControllerService = useMemo(() => new AIControllerService(
    actionExecutionService, 
    useBattleStateStore.getState, 
    battleActionsForServices
  ), [actionExecutionService, battleActionsForServices]);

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
      // Use storeInitializeBattleParties which is the action from the store
      storeInitializeBattleParties(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      const battleStarted = battleFlowService.startBattle(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      if (!battleStarted) {
        gameOverRef.current = useBattleStateStore.getState().gameOver;
        return false;
      }
      return true;
    } else {
      return false;
    }
  }, [gameDataContext.gameData, toast, battleFlowService, setIsProcessingTurn, storeInitializeBattleParties]);


  useEffect(() => {
    if (gameOverRef.current || !currentActorId || isProcessingTurn) {
      return;
    }

    setIsProcessingTurn(true); 

    const currentBattleState = useBattleStateStore.getState();
    const actor = [...currentBattleState.playerParty, ...currentBattleState.enemyParty].find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      setIsProcessingTurn(false); 
      return;
    }
    
    setActivePlayerOrbling(actor.isPlayer && !currentBattleState.isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (currentBattleState.isAutoBattleEnabled) {
        setShowActionButtons(false);
        setIsTargeting(false);
        addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        actionTimeoutRef.current = setTimeout(() => {
          const latestStateForAI = useBattleStateStore.getState(); // Fetch fresh state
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
        const latestStateForAI = useBattleStateStore.getState(); // Fetch fresh state
        aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        setIsProcessingTurn(false);
      }, ENEMY_ACTION_DELAY);
    }
  // Refined dependency array
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleFlowService, aiControllerService, addLogMessage, setActivePlayerOrbling, setShowActionButtons, setIsTargeting, setIsProcessingTurn]);

  const onAttackClick = useCallback(() => {
    // Read fresh state for checks
    const currentActorFromStore = useBattleStateStore.getState().activePlayerOrbling;
    const currentIsTargeting = useBattleStateStore.getState().isTargeting;
    const currentIsAutoBattleEnabled = useBattleStateStore.getState().isAutoBattleEnabled;
    const currentIsProcessingTurn = useBattleStateStore.getState().isProcessingTurn;

    if (gameOverRef.current || !currentActorFromStore || currentActorFromStore.currentHp <= 0 || currentIsTargeting || currentIsAutoBattleEnabled || currentIsProcessingTurn) return;
    
    setIsProcessingTurn(true); 
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${currentActorFromStore.name}, select a target.`);
    setIsProcessingTurn(false); 
  }, [addLogMessage, setIsTargeting, setShowActionButtons, setIsProcessingTurn]);

  const onTargetSelect = useCallback((target: Orbling) => {
    // Read fresh state for checks
    const currentActorFromStore = useBattleStateStore.getState().activePlayerOrbling;
    const currentIsTargeting = useBattleStateStore.getState().isTargeting;
    const currentIsAutoBattleEnabled = useBattleStateStore.getState().isAutoBattleEnabled;
    const currentIsProcessingTurn = useBattleStateStore.getState().isProcessingTurn;

    if (gameOverRef.current || !currentActorFromStore || currentActorFromStore.currentHp <= 0 || target.currentHp <= 0 || !currentIsTargeting || currentIsAutoBattleEnabled || currentIsProcessingTurn) {
      if (currentIsTargeting) { 
        setIsTargeting(false);
        if (!currentIsAutoBattleEnabled && currentActorFromStore && currentActorFromStore.currentHp > 0) setShowActionButtons(true);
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
  }, [setIsAutoBattleEnabled, addLogMessage]); 
  
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName); 
    
    const currentBattleStoreActions = useBattleStateStore.getState();
    const updatedPlayerParty = currentBattleStoreActions.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    const updatedTurnQueue = currentBattleStoreActions.turnQueue.map(o => o.id === orblingId && o.isPlayer ? {...o, name: newName} : o);
    
    // Directly update the store if necessary.
    setPlayerParty(updatedPlayerParty); // Use the action from store
    setTurnQueue(updatedTurnQueue);   // Use the action from store

    if (currentBattleStoreActions.activePlayerOrbling?.id === orblingId) {
      setActivePlayerOrbling({...currentBattleStoreActions.activePlayerOrbling, name: newName });
    }
  }, [gameDataContext, setActivePlayerOrbling, setPlayerParty, setTurnQueue]);

  const currentActorForUI = useMemo(() => {
    if (!currentActorId) return null;
    // These state values are from the hook's top-level destructuring, so they are reactive.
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

