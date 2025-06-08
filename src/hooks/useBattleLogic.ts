
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { useBattleStateStore, type Orbling, type BattleOutcome, type BattleStateActions, type BattleState } from "@/services/BattleStateService";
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

  const battleStore = useBattleStateStore(); // Get the whole store object

  // Destructure state values for direct use in guard clauses or simple reads
  const {
    currentActorId, gameOver, isAutoBattleEnabled,
    isProcessingTurn // State slice
  } = battleStore;

  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver); // Ref to track game over for timeouts

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  // Services are memoized and receive the battleStore instance to call actions
  // The battleStore instance from useBattleStateStore() is stable for its methods.
  const battleOutcomeService = useMemo(() => new BattleOutcomeService(
    gameDataContext,
    toast,
    battleStore // Pass store for actions
  ), [gameDataContext, toast, battleStore]);

  const battleFlowService = useMemo(() => new BattleFlowService(
    useBattleStateStore.getState, // For reading state non-reactively if needed
    battleStore, // For calling actions reactively/directly
    battleOutcomeService // Pass the already created instance
  ), [battleStore, battleOutcomeService]);

  const actionExecutionService = useMemo(() => new ActionExecutionService(
    useBattleStateStore.getState,
    battleStore
  ), [battleStore]);

  const aiControllerService = useMemo(() => new AIControllerService(
    actionExecutionService,
    useBattleStateStore.getState,
    battleStore
  ), [actionExecutionService, battleStore]);


  const initializeBattleWrapper = useCallback((): boolean => {
    console.log("[useBattleLogic] initializeBattleWrapper called.");
    // Log the battleStore object itself to inspect its properties in the console
    console.log("[useBattleLogic] battleStore object:", battleStore);
    console.log("[useBattleLogic] typeof battleStore.setIsProcessingTurn:", typeof battleStore.setIsProcessingTurn);
    // And try logging the direct call from getState as well for comparison
    console.log("[useBattleLogic] typeof useBattleStateStore.getState().setIsProcessingTurn:", typeof useBattleStateStore.getState().setIsProcessingTurn);


    if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    
    // Direct call to setIsProcessingTurn via getState()
    useBattleStateStore.getState().setIsProcessingTurn(false); // LINE 112 (approx)
    
    gameOverRef.current = null;

    const initialPartiesResult = BattleInitializationService.initializeBattle(gameDataContext.gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      const battleStarted = battleFlowService.startBattle(
        initialPartiesResult.playerParty,
        initialPartiesResult.enemyParty
      );
      if (!battleStarted) {
        gameOverRef.current = useBattleStateStore.getState().gameOver;
        return false;
      }
      return true;
    } else {
      return false;
    }
  }, [gameDataContext.gameData, toast, battleFlowService, battleStore]); // battleStore is a dependency

  // Main Turn Processing Logic
  useEffect(() => {
    if (gameOverRef.current || !battleStore.currentActorId || battleStore.isProcessingTurn) {
      return;
    }

    battleStore.setIsProcessingTurn(true);

    const currentBattleState = useBattleStateStore.getState(); // Fresh state for actor
    const actor = [...currentBattleState.playerParty, ...currentBattleState.enemyParty].find(o => o.id === currentBattleState.currentActorId);

    if (!actor || actor.currentHp <= 0) {
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      battleStore.setIsProcessingTurn(false);
      return;
    }
    
    battleStore.setActivePlayerOrbling(actor.isPlayer && !currentBattleState.isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (currentBattleState.isAutoBattleEnabled) {
        battleStore.setShowActionButtons(false);
        battleStore.setIsTargeting(false);
        battleStore.addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        actionTimeoutRef.current = setTimeout(() => {
          const latestStateForAI = useBattleStateStore.getState();
          aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          battleStore.setIsProcessingTurn(false); 
        }, AUTO_BATTLE_ACTION_DELAY);
      } else { 
        battleStore.setShowActionButtons(true);
        battleStore.setIsTargeting(false);
        battleStore.setIsProcessingTurn(false); 
      }
    } else { 
      battleStore.setShowActionButtons(false);
      battleStore.setIsTargeting(false);
      battleStore.addLogMessage(`Enemy ${actor.name} is thinking...`);
      actionTimeoutRef.current = setTimeout(() => {
        const latestStateForAI = useBattleStateStore.getState();
        aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        battleStore.setIsProcessingTurn(false);
      }, ENEMY_ACTION_DELAY);
    }
  }, [battleStore.currentActorId, battleStore.gameOver, battleStore.isAutoBattleEnabled, battleFlowService, aiControllerService, battleStore]);

  const onAttackClick = useCallback(() => {
    if (battleStore.gameOver || !battleStore.activePlayerOrbling || battleStore.activePlayerOrbling.currentHp <= 0 || battleStore.isTargeting || battleStore.isAutoBattleEnabled || battleStore.isProcessingTurn) return;
    
    battleStore.setIsProcessingTurn(true); 
    battleStore.setIsTargeting(true);
    battleStore.setShowActionButtons(false);
    battleStore.addLogMessage(`${battleStore.activePlayerOrbling.name}, select a target.`);
    battleStore.setIsProcessingTurn(false);
  }, [battleStore]);

  const onTargetSelect = useCallback((target: Orbling) => {
    const currentActivePlayerOrbling = battleStore.activePlayerOrbling;
    if (battleStore.gameOver || !currentActivePlayerOrbling || currentActivePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !battleStore.isTargeting || battleStore.isAutoBattleEnabled || battleStore.isProcessingTurn) {
      if (battleStore.isTargeting) { 
        battleStore.setIsTargeting(false);
        if (!battleStore.isAutoBattleEnabled && currentActivePlayerOrbling && currentActivePlayerOrbling.currentHp > 0) battleStore.setShowActionButtons(true);
      }
      return;
    }
    if (target.isPlayer === currentActivePlayerOrbling.isPlayer) {
      battleStore.addLogMessage("Cannot target your own team members for an attack!");
      battleStore.setIsTargeting(false);
      battleStore.setShowActionButtons(true);
      return;
    }

    battleStore.setIsProcessingTurn(true); 
    battleStore.setShowActionButtons(false);
    battleStore.setIsTargeting(false);
    
    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(currentActivePlayerOrbling, target);
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      battleStore.setIsProcessingTurn(false); 
    }, PLAYER_ACTION_DELAY);

  }, [actionExecutionService, battleFlowService, battleStore]);
  
  const toggleAutoBattle = useCallback(() => {
    if (battleStore.gameOver || battleStore.isProcessingTurn) { 
        battleStore.addLogMessage(`Cannot toggle auto-battle now. ${battleStore.gameOver ? 'Game over.' : 'Turn processing.'}`);
        return;
    }
    const newAutoBattleState = !battleStore.isAutoBattleEnabled;
    battleStore.setIsAutoBattleEnabled(newAutoBattleState); 
    battleStore.addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);
  }, [battleStore]);
  
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName); 
    
    const currentStoreState = useBattleStateStore.getState();
    const updatedPlayerParty = currentStoreState.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    const updatedTurnQueue = currentStoreState.turnQueue.map(o => o.id === orblingId && o.isPlayer ? {...o, name: newName} : o);
    
    battleStore.setPlayerParty(updatedPlayerParty);
    battleStore.setTurnQueue(updatedTurnQueue);

    if (currentStoreState.activePlayerOrbling?.id === orblingId) {
      battleStore.setActivePlayerOrbling({...currentStoreState.activePlayerOrbling, name: newName });
    }
  }, [gameDataContext, battleStore]);

  const currentActorForUI = useMemo(() => {
    // Use direct state from battleStore for consistency if other parts of memo depend on it
    if (!battleStore.currentActorId) return null;
    return [...battleStore.playerParty, ...battleStore.enemyParty].find(o => o.id === battleStore.currentActorId) || null;
  }, [battleStore.currentActorId, battleStore.playerParty, battleStore.enemyParty]); 
  
  const isBattleReady = useMemo(() => {
    return isGameLoaded && (battleStore.playerParty.length > 0 || battleStore.enemyParty.length > 0 || battleStore.gameOver !== null);
  }, [isGameLoaded, battleStore.playerParty, battleStore.enemyParty, battleStore.gameOver]);

  useEffect(() => {
    return () => {
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, []);

  // Expose reactive state slices directly from battleStore for UI consumption
  return {
    playerParty: battleStore.playerParty, 
    enemyParty: battleStore.enemyParty,
    battleLog: battleStore.battleLog,
    turnQueue: battleStore.turnQueue,
    activePlayerOrbling: battleStore.activePlayerOrbling,
    selectedTarget: battleStore.selectedTarget,
    isTargeting: battleStore.isTargeting,
    gameOver: battleStore.gameOver,
    battleOutcome: battleStore.battleOutcome,
    showActionButtons: battleStore.showActionButtons,
    roundCount: battleStore.roundCount,
    isAutoBattleEnabled: battleStore.isAutoBattleEnabled,
    currentActorId: battleStore.currentActorId,
    isProcessingTurn: battleStore.isProcessingTurn, // Expose the reactive state

    initializeBattle: initializeBattleWrapper,
    onAttackClick, 
    onTargetSelect,
    updateOrblingName: updateOrblingNameInBattle,
    toggleAutoBattle,
    currentActorForDisplay: currentActorForUI,
    isBattleReady, 
  };
}

    