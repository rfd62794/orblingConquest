
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { useBattleStateStore, type Orbling, type BattleOutcome, type BattleStateActions, type FullBattleStore } from "@/services/BattleStateService";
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

  // Destructure all needed state and actions from the store
  const battleStore = useBattleStateStore();
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
    isProcessingTurn, // Reactive state slice
  } = battleStore;

  // Note: Individual action functions from battleStore are stable,
  // so they don't need to be listed as dependencies for useCallback/useEffect
  // if battleStore itself is stable (which it is from useBattleStateStore()).

  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver); // Ref to track game over for timeouts

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => {
    return () => {
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, []);

  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast, battleStore), [gameDataContext, toast, battleStore]);
  const battleFlowService = useMemo(() => new BattleFlowService(useBattleStateStore.getState, battleStore, battleOutcomeService), [battleStore, battleOutcomeService]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(useBattleStateStore.getState, battleStore), [battleStore]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, useBattleStateStore.getState, battleStore), [actionExecutionService, battleStore]);


  const initializeBattleWrapper = useCallback((): boolean => {
    console.log("[useBattleLogic] initializeBattleWrapper called.");
    console.log("[useBattleLogic] battleStore object from hook:", battleStore);
    // Check the type of setIsProcessingTurn directly from the store instance captured by the hook
    console.log("[useBattleLogic] typeof battleStore.setIsProcessingTurn from hook's battleStore:", typeof battleStore.setIsProcessingTurn);
    // Also check directly from a fresh getState() call for comparison
    console.log("[useBattleLogic] typeof useBattleStateStore.getState().setIsProcessingTurn from fresh getState():", typeof useBattleStateStore.getState().setIsProcessingTurn);

    if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    
    // Attempt to call the action. This is the problematic line.
    // Ensure battleStore is the up-to-date instance from useBattleStateStore()
    const currentStoreActions = useBattleStateStore.getState();
    if (typeof currentStoreActions.setIsProcessingTurn === 'function') {
      console.log("[useBattleLogic] Calling setIsProcessingTurn(false) via fresh getState()");
      currentStoreActions.setIsProcessingTurn(false);
    } else {
      console.error("[useBattleLogic CRITICAL] setIsProcessingTurn is UNDEFINED on store.getState() in initializeBattleWrapper!");
    }
    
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
    console.log(`[BattleLogic] Main Turn Effect START: actorId=${currentActorId}, current IsProcessing=${isProcessingTurn}, gameOver=${gameOverRef.current}`);

    if (actionTimeoutRef.current) {
      clearTimeout(actionTimeoutRef.current);
      actionTimeoutRef.current = null;
      console.log("[BattleLogic] Cleared pending actionTimeoutRef from previous effect run.");
    }

    if (gameOverRef.current || !currentActorId) {
      if (isProcessingTurn) { // If processing was true from a previous step, release lock
        console.log("[BattleLogic] Main Turn Effect: Game over or no current actor. Releasing processing lock.");
        battleStore.setIsProcessingTurn(false);
      }
      return; // Exit if game over or no actor
    }

    // Guard against re-entry if THIS turn's processing has already started
    if (isProcessingTurn) {
      console.log("[BattleLogic] Main Turn Effect: Bailing out because isProcessingTurn is already true.");
      return;
    }

    // Acquire lock FOR THIS TURN's processing sequence
    console.log("[BattleLogic] Main Turn Effect: Acquiring processing lock.");
    battleStore.setIsProcessingTurn(true);

    // It's crucial that setIsProcessingTurn(true) doesn't cause this effect to re-run in a loop.
    // The dependencies of this useEffect are key.

    const currentBattleState = useBattleStateStore.getState(); // Get fresh state for actor
    const actor = [...currentBattleState.playerParty, ...currentBattleState.enemyParty].find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      console.log(`[BattleLogic] Main Turn Effect: Actor ${currentActorId} not found or defeated. Advancing turn.`);
      if (!gameOverRef.current) battleFlowService.advanceTurn(); // advanceTurn will check for game over
      battleStore.setIsProcessingTurn(false); // Release lock
      return;
    }
    
    battleStore.setActivePlayerOrbling(actor.isPlayer && !currentBattleState.isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (currentBattleState.isAutoBattleEnabled) {
        battleStore.setShowActionButtons(false);
        battleStore.setIsTargeting(false);
        battleStore.addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        actionTimeoutRef.current = setTimeout(() => {
          console.log(`[BattleLogic] Timeout: Auto-battle action for ${actor.name}`);
          const latestStateForAI = useBattleStateStore.getState();
          aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          battleStore.setIsProcessingTurn(false); 
          console.log("[BattleLogic] Main Turn Effect: Released lock (auto-battle player turn completed).");
        }, AUTO_BATTLE_ACTION_DELAY);
      } else { // Manual player turn
        console.log(`[BattleLogic] Main Turn Effect: Manual turn for ${actor.name}. Releasing lock.`);
        battleStore.setShowActionButtons(true);
        battleStore.setIsTargeting(false);
        battleStore.setIsProcessingTurn(false); // Release lock, wait for player input
      }
    } else { // Enemy turn
      battleStore.setShowActionButtons(false);
      battleStore.setIsTargeting(false);
      battleStore.addLogMessage(`Enemy ${actor.name} is contemplating their move...`);
      actionTimeoutRef.current = setTimeout(() => {
        console.log(`[BattleLogic] Timeout: Enemy action for ${actor.name}`);
        const latestStateForAI = useBattleStateStore.getState();
        aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        battleStore.setIsProcessingTurn(false); // Release lock
        console.log("[BattleLogic] Main Turn Effect: Released lock (enemy turn completed).");
      }, ENEMY_ACTION_DELAY);
    }
  // Critical: Dependency array should only include values that, when changed,
  // require the turn logic to re-evaluate. isProcessingTurn is NOT one of them.
  // battleStore object reference should be stable from Zustand.
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleStore, battleFlowService, aiControllerService]);


  const onAttackClick = useCallback(() => {
    const currentStoreState = useBattleStateStore.getState();
    if (currentStoreState.gameOver || !currentStoreState.activePlayerOrbling || currentStoreState.activePlayerOrbling.currentHp <= 0 || currentStoreState.isTargeting || currentStoreState.isAutoBattleEnabled || currentStoreState.isProcessingTurn) return;
    
    // No need to set isProcessingTurn true here for a UI state change,
    // only when starting an automated (timeout-based) action.
    battleStore.setIsTargeting(true);
    battleStore.setShowActionButtons(false);
    battleStore.addLogMessage(`${currentStoreState.activePlayerOrbling.name}, select a target.`);
  }, [battleStore]); 

  const onTargetSelect = useCallback((target: Orbling) => {
    const currentStoreState = useBattleStateStore.getState();
    const currentActivePlayerOrbling = currentStoreState.activePlayerOrbling;

    if (currentStoreState.gameOver || !currentActivePlayerOrbling || currentActivePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !currentStoreState.isTargeting || currentStoreState.isAutoBattleEnabled || currentStoreState.isProcessingTurn) {
      if (currentStoreState.isTargeting) { 
        battleStore.setIsTargeting(false); 
        if (!currentStoreState.isAutoBattleEnabled && currentActivePlayerOrbling && currentActivePlayerOrbling.currentHp > 0) {
          battleStore.setShowActionButtons(true);
        }
      }
      return;
    }
    if (target.isPlayer === currentActivePlayerOrbling.isPlayer) {
      battleStore.addLogMessage("Cannot target your own team members for an attack!");
      battleStore.setIsTargeting(false); 
      battleStore.setShowActionButtons(true); 
      return;
    }

    battleStore.setIsProcessingTurn(true); // Acquire lock for action execution
    battleStore.setShowActionButtons(false);
    battleStore.setIsTargeting(false);
    
    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(currentActivePlayerOrbling, target);
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      battleStore.setIsProcessingTurn(false); // Release lock
    }, PLAYER_ACTION_DELAY);

  }, [actionExecutionService, battleFlowService, battleStore]); 
  
  const toggleAutoBattle = useCallback(() => {
    const currentStoreState = useBattleStateStore.getState(); 
    if (currentStoreState.gameOver || currentStoreState.isProcessingTurn) { 
        battleStore.addLogMessage(`Cannot toggle auto-battle now. ${currentStoreState.gameOver ? 'Game over.' : 'Turn processing.'}`);
        return;
    }
    const newAutoBattleState = !currentStoreState.isAutoBattleEnabled;
    battleStore.setIsAutoBattleEnabled(newAutoBattleState); 
    battleStore.addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);
  }, [battleStore]); 
  
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName); 
    
    const currentBattleStoreState = useBattleStateStore.getState();
    const updatedPlayerParty = currentBattleStoreState.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    const updatedTurnQueue = currentBattleStoreState.turnQueue.map(o => o.id === orblingId && o.isPlayer ? {...o, name: newName} : o);
    
    battleStore.setPlayerParty(updatedPlayerParty);
    battleStore.setTurnQueue(updatedTurnQueue);

    if (currentBattleStoreState.activePlayerOrbling?.id === orblingId) {
      battleStore.setActivePlayerOrbling({...currentBattleStoreState.activePlayerOrbling, name: newName });
    }
  }, [gameDataContext, battleStore]);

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
    isProcessingTurn, 

    initializeBattle: initializeBattleWrapper,
    onAttackClick, 
    onTargetSelect,
    updateOrblingName: updateOrblingNameInBattle,
    toggleAutoBattle,
    currentActorForDisplay: currentActorForUI,
    isBattleReady, 
  };
}
