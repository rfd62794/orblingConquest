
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
  // The battleStore object itself is stable, but destructuring actions ensures stable references for callbacks if needed
  const battleStore = useBattleStateStore();
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
    isProcessingTurn, // Reactive state slice
  } = battleStore;

  // Action functions have stable identities from Zustand
  const {
    setPlayerParty, setEnemyParty, addLogMessage, clearBattleLog,
    setTurnQueue, setCurrentTurnIndex, setCurrentActorId, setRoundCount,
    setGameOver: setStoreGameOver, // aliased to avoid conflict with local gameOver
    setBattleOutcome: setStoreBattleOutcome,
    setActivePlayerOrbling, setSelectedTarget, setIsTargeting,
    setShowActionButtons, setIsAutoBattleEnabled,
    setIsProcessingTurn: setStoreIsProcessingTurn, // aliased
    initializeBattleParties, resetBattleState, updateOrblingHpInParty,
  } = battleStore;


  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver); // Ref to track game over for timeouts to prevent actions after game end

  // Update ref whenever gameOver state changes
  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, []);

  // Memoize service instances
  // Pass the full battleStore instance for actions, and getState for non-reactive reads if services need it.
  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast, battleStore), [gameDataContext, toast, battleStore]);
  const battleFlowService = useMemo(() => new BattleFlowService(useBattleStateStore.getState, battleStore, battleOutcomeService), [battleStore, battleOutcomeService]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(useBattleStateStore.getState, battleStore), [battleStore]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, useBattleStateStore.getState, battleStore), [actionExecutionService, battleStore]);


  const initializeBattleWrapper = useCallback((): boolean => {
    console.log("[useBattleLogic] initializeBattleWrapper called.");
    // Log the battleStore object itself to inspect its properties in the console
    console.log("[useBattleLogic] battleStore object from hook:", battleStore);
    console.log("[useBattleLogic] typeof battleStore.setIsProcessingTurn from hook:", typeof battleStore.setIsProcessingTurn);
    // And try logging the direct call from getState as well for comparison
    console.log("[useBattleLogic] typeof useBattleStateStore.getState().setIsProcessingTurn from getState():", typeof useBattleStateStore.getState().setIsProcessingTurn);


    if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    
    // Directly call the action from the store instance (battleStore)
    // This was the line causing "setIsProcessingTurn is not a function" previously.
    // If the logs above show it's undefined on battleStore, there's a fundamental issue.
    // The defensive call:
    const storeActions = useBattleStateStore.getState();
    if (typeof storeActions.setIsProcessingTurn === 'function') {
      storeActions.setIsProcessingTurn(false);
    } else {
      console.error("[useBattleLogic CRITICAL] setIsProcessingTurn is UNDEFINED on store.getState() in initializeBattleWrapper!");
    }
    
    gameOverRef.current = null; // Reset game over ref for the new battle

    const initialPartiesResult = BattleInitializationService.initializeBattle(gameDataContext.gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      const battleStarted = battleFlowService.startBattle(
        initialPartiesResult.playerParty,
        initialPartiesResult.enemyParty
      );
      if (!battleStarted) {
        // startBattle would have set gameOver if it failed due to no living combatants
        gameOverRef.current = useBattleStateStore.getState().gameOver;
        return false;
      }
      return true;
    } else {
      // BattleInitializationService should have toasted the error if it failed.
      return false;
    }
  }, [gameDataContext.gameData, toast, battleFlowService, battleStore]); // battleStore is a dependency for its actions

  // Main Turn Processing Logic
  useEffect(() => {
    console.log(`[BattleLogic] Main Turn Effect ENTER: actorId=${currentActorId}, gameOver=${gameOverRef.current}, isProcessing=${isProcessingTurn}, autoBattle=${isAutoBattleEnabled}`);
    if (actionTimeoutRef.current) {
      clearTimeout(actionTimeoutRef.current);
      actionTimeoutRef.current = null;
      console.log("[BattleLogic] Cleared pending actionTimeoutRef.");
    }

    if (gameOverRef.current || !currentActorId) {
      if (isProcessingTurn) { // If processing was true, release lock
        console.log("[BattleLogic] Main Turn Effect: Game over or no actor. Releasing processing lock if held.");
        battleStore.setIsProcessingTurn(false);
      }
      return;
    }

    // If already processing a turn (e.g., an async part of a previous invocation), don't start another.
    // This guard is crucial.
    if (isProcessingTurn) {
      console.log("[BattleLogic] Main Turn Effect: Bailing out because isProcessingTurn is already true.");
      return;
    }

    battleStore.setIsProcessingTurn(true); // Acquire lock for this turn processing sequence
    console.log("[BattleLogic] Main Turn Effect: Acquired processing lock.");

    const currentBattleState = useBattleStateStore.getState(); // Get fresh state for actor
    const actor = [...currentBattleState.playerParty, ...currentBattleState.enemyParty].find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      console.log(`[BattleLogic] Main Turn Effect: Actor ${currentActorId} not found or defeated. Advancing turn.`);
      if (!gameOverRef.current) battleFlowService.advanceTurn(); // advanceTurn will check for game over
      battleStore.setIsProcessingTurn(false); // Release lock
      console.log("[BattleLogic] Main Turn Effect: Released processing lock (actor not found/defeated).");
      return;
    }
    
    // Set activePlayerOrbling only for manual turns
    battleStore.setActivePlayerOrbling(actor.isPlayer && !isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (isAutoBattleEnabled) {
        battleStore.setShowActionButtons(false);
        battleStore.setIsTargeting(false);
        battleStore.addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        actionTimeoutRef.current = setTimeout(() => {
          console.log(`[BattleLogic] Timeout: Auto-battle action for ${actor.name}`);
          const latestStateForAI = useBattleStateStore.getState(); // Fetch fresh state for AI action
          aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          battleStore.setIsProcessingTurn(false); 
          console.log("[BattleLogic] Main Turn Effect: Released processing lock (auto-battle player turn completed).");
        }, AUTO_BATTLE_ACTION_DELAY);
      } else { // Manual player turn
        console.log(`[BattleLogic] Main Turn Effect: Manual turn for ${actor.name}. Showing buttons.`);
        battleStore.setShowActionButtons(true);
        battleStore.setIsTargeting(false);
        battleStore.setIsProcessingTurn(false); // Release lock, wait for player input
        console.log("[BattleLogic] Main Turn Effect: Released processing lock (manual player turn setup).");
      }
    } else { // Enemy turn
      battleStore.setShowActionButtons(false);
      battleStore.setIsTargeting(false);
      battleStore.addLogMessage(`Enemy ${actor.name} is thinking...`);
      actionTimeoutRef.current = setTimeout(() => {
        console.log(`[BattleLogic] Timeout: Enemy action for ${actor.name}`);
        const latestStateForAI = useBattleStateStore.getState(); // Fetch fresh state for AI action
        aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        battleStore.setIsProcessingTurn(false); // Release lock
        console.log("[BattleLogic] Main Turn Effect: Released processing lock (enemy turn completed).");
      }, ENEMY_ACTION_DELAY);
    }
  // Key Change: isProcessingTurn is NOT in the dependency array.
  // The effect runs when primary conditions (currentActorId, gameOver, isAutoBattleEnabled) change.
  // It then uses the current value of isProcessingTurn (from the store) for its internal logic.
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleStore, battleFlowService, aiControllerService]);


  const onAttackClick = useCallback(() => {
    // Read fresh state for guards
    const currentStoreState = useBattleStateStore.getState();
    if (currentStoreState.gameOver || !currentStoreState.activePlayerOrbling || currentStoreState.activePlayerOrbling.currentHp <= 0 || currentStoreState.isTargeting || currentStoreState.isAutoBattleEnabled || currentStoreState.isProcessingTurn) return;
    
    battleStore.setIsProcessingTurn(true); // Momentarily lock for UI update consistency
    battleStore.setIsTargeting(true);
    battleStore.setShowActionButtons(false);
    battleStore.addLogMessage(`${currentStoreState.activePlayerOrbling.name}, select a target.`);
    battleStore.setIsProcessingTurn(false); // Release lock, wait for target selection
  }, [battleStore]); // battleStore contains all needed actions

  const onTargetSelect = useCallback((target: Orbling) => {
    const currentStoreState = useBattleStateStore.getState();
    const currentActivePlayerOrbling = currentStoreState.activePlayerOrbling;

    if (currentStoreState.gameOver || !currentActivePlayerOrbling || currentActivePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !currentStoreState.isTargeting || currentStoreState.isAutoBattleEnabled || currentStoreState.isProcessingTurn) {
      if (currentStoreState.isTargeting) { 
        battleStore.setIsTargeting(false); // Reset targeting state
        if (!currentStoreState.isAutoBattleEnabled && currentActivePlayerOrbling && currentActivePlayerOrbling.currentHp > 0) {
          battleStore.setShowActionButtons(true); // Re-show buttons if it was a manual turn aborted
        }
      }
      return;
    }
    if (target.isPlayer === currentActivePlayerOrbling.isPlayer) {
      battleStore.addLogMessage("Cannot target your own team members for an attack!");
      battleStore.setIsTargeting(false); // Reset targeting
      battleStore.setShowActionButtons(true); // Show buttons again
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

  }, [actionExecutionService, battleFlowService, battleStore]); // battleStore contains all needed actions
  
  const toggleAutoBattle = useCallback(() => {
    const currentStoreState = useBattleStateStore.getState(); // Get fresh state
    if (currentStoreState.gameOver || currentStoreState.isProcessingTurn) { 
        battleStore.addLogMessage(`Cannot toggle auto-battle now. ${currentStoreState.gameOver ? 'Game over.' : 'Turn processing.'}`);
        return;
    }
    const newAutoBattleState = !currentStoreState.isAutoBattleEnabled;
    battleStore.setIsAutoBattleEnabled(newAutoBattleState); 
    battleStore.addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);
    // If enabling auto-battle and it's currently a player's manual turn, the main useEffect will pick it up.
    // If disabling, the main useEffect will also adapt.
  }, [battleStore]); // battleStore contains all needed actions
  
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName); 
    
    // Update battle store state reactively if needed (e.g. for display names in battle UI)
    const currentBattleStoreState = useBattleStateStore.getState();
    const updatedPlayerParty = currentBattleStoreState.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    const updatedTurnQueue = currentBattleStoreState.turnQueue.map(o => o.id === orblingId && o.isPlayer ? {...o, name: newName} : o);
    
    // Use the store's own actions to update its state
    battleStore.setPlayerParty(updatedPlayerParty);
    battleStore.setTurnQueue(updatedTurnQueue);

    if (currentBattleStoreState.activePlayerOrbling?.id === orblingId) {
      battleStore.setActivePlayerOrbling({...currentBattleStoreState.activePlayerOrbling, name: newName });
    }
  }, [gameDataContext, battleStore]); // battleStore contains all needed actions

  const currentActorForUI = useMemo(() => {
    if (!currentActorId) return null;
    // Use reactive values from the hook's scope (which come from battleStore)
    return [...playerParty, ...enemyParty].find(o => o.id === currentActorId) || null;
  }, [currentActorId, playerParty, enemyParty]); 
  
  const isBattleReady = useMemo(() => {
    // Use reactive values
    return isGameLoaded && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null);
  }, [isGameLoaded, playerParty, enemyParty, gameOver]);

  // Return all destructured state slices and memoized/stable callbacks/actions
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
    isProcessingTurn, // Expose the reactive processing lock state

    initializeBattle: initializeBattleWrapper,
    onAttackClick, 
    onTargetSelect,
    updateOrblingName: updateOrblingNameInBattle,
    toggleAutoBattle,
    currentActorForDisplay: currentActorForUI,
    isBattleReady, 
  };
}


    