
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
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
    isProcessingTurn, 
  } = battleStore;

  // Destructure actions directly from the store for use
  const {
    addLogMessage, 
    setBattleOutcome: setStoreBattleOutcome, 
    setActivePlayerOrbling, 
    setSelectedTarget,
    setIsTargeting, 
    setShowActionButtons, 
    setIsAutoBattleEnabled,
    setIsProcessingTurn,
    updateOrblingHpInParty, 
    setPlayerParty: storeSetPlayerParty, 
    setEnemyParty: storeSetEnemyParty,
    clearBattleLog, 
    setTurnQueue: storeSetTurnQueue, 
    setCurrentTurnIndex, 
    setCurrentActorId: storeSetCurrentActorId, 
    setRoundCount,
    setGameOver: storeSetGameOver, 
    resetBattleState, 
    initializeBattleParties: storeInitializeBattleParties,
  } = battleStore;

  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver); // Ref to track game over state to prevent actions after game ends

  // Memoize an object containing all stable action functions from the store for services
   const battleActionsForServices = useMemo(() => ({
    addLogMessage, setBattleOutcome: setStoreBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled, setIsProcessingTurn,
    updateOrblingHpInParty, setPlayerParty: storeSetPlayerParty, setEnemyParty: storeSetEnemyParty,
    clearBattleLog, setTurnQueue: storeSetTurnQueue, setCurrentTurnIndex, setCurrentActorId: storeSetCurrentActorId, setRoundCount,
    setGameOver: storeSetGameOver, resetBattleState, initializeBattleParties: storeInitializeBattleParties,
  }), [
    addLogMessage, setStoreBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled, setIsProcessingTurn,
    updateOrblingHpInParty, storeSetPlayerParty, storeSetEnemyParty,
    clearBattleLog, storeSetTurnQueue, setCurrentTurnIndex, storeSetCurrentActorId, setRoundCount,
    storeSetGameOver, resetBattleState, storeInitializeBattleParties,
  ]);

  // Instantiate services with necessary dependencies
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
    gameOverRef.current = null; // Reset game over ref for new battle

    const initialPartiesResult = BattleInitializationService.initializeBattle(gameDataContext.gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      const battleStarted = battleFlowService.startBattle(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      if (!battleStarted) {
        // BattleFlowService.startBattle already sets gameOver and logs.
        // Reflect the gameOver state from the store immediately.
        gameOverRef.current = useBattleStateStore.getState().gameOver; 
        return false;
      }
      return true;
    } else {
      // BattleInitializationService already toasted if it failed.
      return false;
    }
  }, [gameDataContext.gameData, toast, battleFlowService, setIsProcessingTurn]);


  useEffect(() => { // Main Turn Processing Logic
    if (gameOverRef.current || !currentActorId) {
      if (isProcessingTurn) setIsProcessingTurn(false); // Ensure lock is released if game ends or no actor
      return;
    }

    // Actor exists and game is not over.
    const currentBattleState = useBattleStateStore.getState(); // Fresh state
    const actor = [...currentBattleState.playerParty, ...currentBattleState.enemyParty].find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      if (isProcessingTurn) setIsProcessingTurn(false); // Release lock
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      return;
    }
    
    // Set activePlayerOrbling for UI, only if it's a manual player turn
    setActivePlayerOrbling(actor.isPlayer && !isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (isAutoBattleEnabled) {
        if (isProcessingTurn) return; // Already processing an AI/auto turn, wait for it to complete
        setIsProcessingTurn(true); // Lock for this auto-battle player action
        setShowActionButtons(false);
        setIsTargeting(false);
        addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        actionTimeoutRef.current = setTimeout(() => {
          const latestStateForAI = useBattleStateStore.getState(); // Fetch fresh state for AI decision
          aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          setIsProcessingTurn(false); // Release lock AFTER AI action and turn advancement attempt
        }, AUTO_BATTLE_ACTION_DELAY);
      } else { // Manual player turn
        // System is no longer "processing" an automated action; it's waiting for player input.
        if (isProcessingTurn) setIsProcessingTurn(false); 
        setShowActionButtons(true);
        setIsTargeting(false);
      }
    } else { // Enemy turn
      if (isProcessingTurn) return; // Already processing an AI turn
      setIsProcessingTurn(true); // Lock for this enemy action
      setShowActionButtons(false);
      setIsTargeting(false);
      addLogMessage(`Enemy ${actor.name} is thinking...`);
      actionTimeoutRef.current = setTimeout(() => {
        const latestStateForAI = useBattleStateStore.getState(); // Fetch fresh state for AI decision
        aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        setIsProcessingTurn(false); // Release lock AFTER AI action and turn advancement attempt
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleFlowService, aiControllerService]);


  const onAttackClick = useCallback(() => {
    const currentActorFromStore = useBattleStateStore.getState().activePlayerOrbling; // Get latest state
    const currentIsTargeting = useBattleStateStore.getState().isTargeting;
    const currentIsAutoBattleEnabled = useBattleStateStore.getState().isAutoBattleEnabled;
    const currentIsProcessingTurn = useBattleStateStore.getState().isProcessingTurn;

    if (gameOverRef.current || !currentActorFromStore || currentActorFromStore.currentHp <= 0 || currentIsTargeting || currentIsAutoBattleEnabled || currentIsProcessingTurn) return;
    
    // No setIsProcessingTurn(true) here, as this is player input phase.
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${currentActorFromStore.name}, select a target.`);
  }, [addLogMessage, setIsTargeting, setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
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

    setIsProcessingTurn(true); // System will process this action
    setShowActionButtons(false);
    setIsTargeting(false);
    
    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(currentActorFromStore, target);
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      setIsProcessingTurn(false); // Release lock after action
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
    
    // Reflect name change in battle store if orbling is present
    const currentBattleStoreActions = useBattleStateStore.getState();
    const updatedPlayerParty = currentBattleStoreActions.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    const updatedTurnQueue = currentBattleStoreActions.turnQueue.map(o => o.id === orblingId && o.isPlayer ? {...o, name: newName} : o);
    
    storeSetPlayerParty(updatedPlayerParty); 
    storeSetTurnQueue(updatedTurnQueue);   

    if (currentBattleStoreActions.activePlayerOrbling?.id === orblingId) {
      setActivePlayerOrbling({...currentBattleStoreActions.activePlayerOrbling, name: newName });
    }
  }, [gameDataContext, setActivePlayerOrbling, storeSetPlayerParty, storeSetTurnQueue]);

  const currentActorForUI = useMemo(() => {
    if (!currentActorId) return null;
    // These state values are from the hook's top-level destructuring, ensuring reactivity.
    return [...playerParty, ...enemyParty].find(o => o.id === currentActorId) || null;
  }, [currentActorId, playerParty, enemyParty]); 
  
  const isBattleReady = useMemo(() => {
    // Uses reactive state slices directly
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

    