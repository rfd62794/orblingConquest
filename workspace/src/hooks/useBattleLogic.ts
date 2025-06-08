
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
    isProcessingTurn, // Get from store
  } = battleStore;

  const {
    addLogMessage, setBattleOutcome: setStoreBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
    setIsProcessingTurn, // Get from store
  } = battleStore;

  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver);

  // Instantiate services with necessary dependencies
  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast), [gameDataContext, toast]);
  const battleFlowService = useMemo(() => new BattleFlowService(useBattleStateStore.getState, battleStore, battleOutcomeService), [battleStore, battleOutcomeService]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(useBattleStateStore.getState, battleStore), [battleStore]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, useBattleStateStore.getState, battleStore), [actionExecutionService, battleStore]);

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
    setIsProcessingTurn(false); // Reset processing lock
    gameOverRef.current = null;

    const initialPartiesResult = BattleInitializationService.initializeBattle(gameDataContext.gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      const battleStarted = battleFlowService.startBattle(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      if (!battleStarted) {
        gameOverRef.current = useBattleStateStore.getState().gameOver; // Reflect immediate game over
        return false;
      }
      return true;
    } else {
      // BattleInitializationService already toasted if it failed.
      return false;
    }
  }, [gameDataContext.gameData, toast, battleFlowService, setIsProcessingTurn]);

  useEffect(() => { // Main Turn Processing Logic
    if (gameOverRef.current || !currentActorId || isProcessingTurn) { // Use reactive isProcessingTurn
      return;
    }

    setIsProcessingTurn(true); // Lock acquired

    const currentBattleState = useBattleStateStore.getState();
    const actor = [...currentBattleState.playerParty, ...currentBattleState.enemyParty].find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      setIsProcessingTurn(false); // Release lock
      return;
    }
    
    // Set activePlayerOrbling only for manual turns, not for auto-battle player turns
    setActivePlayerOrbling(actor.isPlayer && !currentBattleState.isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (currentBattleState.isAutoBattleEnabled) {
        setShowActionButtons(false);
        setIsTargeting(false);
        addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        actionTimeoutRef.current = setTimeout(() => {
          aiControllerService.processAITurn(actor, currentBattleState.playerParty, currentBattleState.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          setIsProcessingTurn(false); 
        }, AUTO_BATTLE_ACTION_DELAY);
      } else { // Manual player turn
        setShowActionButtons(true);
        setIsTargeting(false);
        setIsProcessingTurn(false); // Release lock, wait for player input
      }
    } else { // Enemy turn
      setShowActionButtons(false);
      setIsTargeting(false);
      addLogMessage(`Enemy ${actor.name} is thinking...`);
      actionTimeoutRef.current = setTimeout(() => {
        aiControllerService.processAITurn(actor, currentBattleState.playerParty, currentBattleState.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        setIsProcessingTurn(false);
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, isAutoBattleEnabled, playerParty, enemyParty, battleFlowService, aiControllerService, addLogMessage, setActivePlayerOrbling, setShowActionButtons, setIsTargeting, setIsProcessingTurn, isProcessingTurn]);

  const onAttackClick = useCallback(() => {
    const currentActorFromStore = useBattleStateStore.getState().activePlayerOrbling;
    if (gameOverRef.current || !currentActorFromStore || currentActorFromStore.currentHp <= 0 || useBattleStateStore.getState().isTargeting || useBattleStateStore.getState().isAutoBattleEnabled || isProcessingTurn) return;
    
    setIsProcessingTurn(true); 
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${currentActorFromStore.name}, select a target.`);
    setIsProcessingTurn(false); // Release lock, wait for target selection
  }, [addLogMessage, setIsTargeting, setShowActionButtons, setIsProcessingTurn, isProcessingTurn]);

  const onTargetSelect = useCallback((target: Orbling) => {
    const currentActorFromStore = useBattleStateStore.getState().activePlayerOrbling;
    if (gameOverRef.current || !currentActorFromStore || currentActorFromStore.currentHp <= 0 || target.currentHp <= 0 || !useBattleStateStore.getState().isTargeting || useBattleStateStore.getState().isAutoBattleEnabled || isProcessingTurn) {
      if (useBattleStateStore.getState().isTargeting) { 
        setIsTargeting(false);
        if (!useBattleStateStore.getState().isAutoBattleEnabled && currentActorFromStore && currentActorFromStore.currentHp > 0) setShowActionButtons(true);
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

  }, [actionExecutionService, battleFlowService, addLogMessage, setIsTargeting, setShowActionButtons, setIsProcessingTurn, isProcessingTurn]);
  
  const toggleAutoBattle = useCallback(() => {
    const currentStoreState = useBattleStateStore.getState(); // Get fresh state for checks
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
    
    const currentBattleStore = useBattleStateStore.getState();
    const updatedPlayerParty = currentBattleStore.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    const updatedTurnQueue = currentBattleStore.turnQueue.map(o => o.id === orblingId && o.isPlayer ? {...o, name: newName} : o);
    
    useBattleStateStore.setState({ 
        playerParty: updatedPlayerParty,
        turnQueue: updatedTurnQueue 
    });

    if (currentBattleStore.activePlayerOrbling?.id === orblingId) {
      setActivePlayerOrbling({...currentBattleStore.activePlayerOrbling, name: newName });
    }
  }, [gameDataContext, setActivePlayerOrbling]);

  const currentActorForUI = useMemo(() => {
    if (!currentActorId) return null;
    const currentBattleState = useBattleStateStore.getState();
    return [...currentBattleState.playerParty, ...currentBattleState.enemyParty].find(o => o.id === currentActorId) || null;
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
    isProcessingTurn, // Expose the reactive processing lock state
  };
}
