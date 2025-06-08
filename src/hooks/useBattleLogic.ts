
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { useBattleStateStore, type Orbling, type BattleOutcome, type FullBattleStore } from "@/services/BattleStateService";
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

  // Destructure all state and actions from the store
  const battleStore = useBattleStateStore();
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
    isProcessingTurn, // Reactive state from store
  } = battleStore;

  // Keep a ref for gameOver to use in timeouts, avoiding stale closures
  const gameOverRef = useRef(gameOver);
  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  // Ref for action timeouts
  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  useEffect(() => {
    // Cleanup timeout on unmount
    return () => {
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, []);

  // Memoize service instances
  // Services get the full battleStore instance to call actions
  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast, battleStore), [gameDataContext, toast, battleStore]);
  const battleFlowService = useMemo(() => new BattleFlowService(useBattleStateStore.getState, battleStore, battleOutcomeService), [battleStore, battleOutcomeService]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(useBattleStateStore.getState, battleStore), [battleStore]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, useBattleStateStore.getState, battleStore), [actionExecutionService, battleStore]);


  const initializeBattleWrapper = useCallback((): boolean => {
    console.log("[useBattleLogic] initializeBattleWrapper called.");
    console.log("[useBattleLogic] battleStore object from hook:", battleStore);
    if (battleStore && typeof battleStore.setIsProcessingTurn === 'function') {
        console.log("[useBattleLogic] typeof battleStore.setIsProcessingTurn from hook's battleStore:", typeof battleStore.setIsProcessingTurn);
    } else {
        console.error("[useBattleLogic] CRITICAL from hook: battleStore.setIsProcessingTurn is UNDEFINED or battleStore is not as expected.");
    }
    if (typeof useBattleStateStore.getState().setIsProcessingTurn === 'function') {
        console.log("[useBattleLogic] typeof useBattleStateStore.getState().setIsProcessingTurn from fresh getState():", typeof useBattleStateStore.getState().setIsProcessingTurn);
    } else {
        console.error("[useBattleLogic] CRITICAL from getState: useBattleStateStore.getState().setIsProcessingTurn is UNDEFINED.");
    }


    if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    
    // Attempt to call the action using fresh getState() to be absolutely sure
    const currentStoreActions = useBattleStateStore.getState();
    if (typeof currentStoreActions.setIsProcessingTurn === 'function') {
      console.log("[useBattleLogic] Calling setIsProcessingTurn(false) via fresh getState()");
      currentStoreActions.setIsProcessingTurn(false);
    } else {
      console.error("[useBattleLogic CRITICAL] setIsProcessingTurn is UNDEFINED on store.getState() in initializeBattleWrapper!");
    }
    
    gameOverRef.current = null; // Reset gameOverRef for the new battle

    const initialPartiesResult = BattleInitializationService.initializeBattle(gameDataContext.gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      const battleStarted = battleFlowService.startBattle(
        initialPartiesResult.playerParty,
        initialPartiesResult.enemyParty
      );
      if (!battleStarted) {
        // startBattle should handle setting gameOver in the store if it fails early
        gameOverRef.current = useBattleStateStore.getState().gameOver;
        return false;
      }
      return true;
    } else {
      // BattleInitializationService should have toasted if it failed.
      return false;
    }
  }, [gameDataContext.gameData, toast, battleFlowService, battleStore]); // battleStore is a dependency for accessing actions


  // Main Turn Processing Logic
  useEffect(() => {
    console.log(`[BattleLogic] Main Turn Effect START: actorId=${currentActorId}, current IsProcessing=${isProcessingTurn}, gameOver=${gameOverRef.current}`);

    if (actionTimeoutRef.current) {
      clearTimeout(actionTimeoutRef.current);
      actionTimeoutRef.current = null;
      console.log("[BattleLogic] Main Turn Effect: Cleared pending actionTimeoutRef.");
    }

    if (gameOverRef.current || !currentActorId) {
      if (isProcessingTurn) {
        console.log("[BattleLogic] Main Turn Effect: Game over or no current actor. Releasing processing lock if held.");
        battleStore.setIsProcessingTurn(false);
      }
      return;
    }

    if (isProcessingTurn) {
      console.log("[BattleLogic] Main Turn Effect: Bailing out because reactive isProcessingTurn is already true (action likely pending).");
      return;
    }

    // --- Processing for the current actor starts here ---
    // Acquire lock: This indicates the system is now actively processing this actor's turn.
    console.log("[BattleLogic] Main Turn Effect: Acquiring processing lock.");
    battleStore.setIsProcessingTurn(true);

    const currentBattleStateFromStore = useBattleStateStore.getState(); // Get fresh state
    const actor = [...currentBattleStateFromStore.playerParty, ...currentBattleStateFromStore.enemyParty].find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      console.log(`[BattleLogic] Main Turn Effect: Actor ${currentActorId} not found or defeated. Advancing turn.`);
      // No need to acquire lock if actor is invalid or defeated.
      // Release lock if it was acquired before this check (though it shouldn't be if guard above works).
      battleStore.setIsProcessingTurn(false); 
      if (!gameOverRef.current) battleFlowService.advanceTurn(); // advanceTurn will check for game over
      return;
    }
    
    battleStore.setActivePlayerOrbling(actor.isPlayer && !currentBattleStateFromStore.isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (currentBattleStateFromStore.isAutoBattleEnabled) {
        battleStore.setShowActionButtons(false);
        battleStore.setIsTargeting(false);
        battleStore.addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        // Lock is already true. It will be released in the setTimeout.
        actionTimeoutRef.current = setTimeout(() => {
          console.log(`[BattleLogic] Timeout: Auto-battle action for ${actor.name}`);
          const latestStateForAI = useBattleStateStore.getState();
          aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          battleStore.setIsProcessingTurn(false); // Release lock AFTER action
          console.log("[BattleLogic] Main Turn Effect: Released lock (auto-battle player turn completed).");
        }, AUTO_BATTLE_ACTION_DELAY);
      } else { // Manual player turn
        console.log(`[BattleLogic] Main Turn Effect: Manual turn for ${actor.name}. System waiting for input.`);
        battleStore.setShowActionButtons(true);
        battleStore.setIsTargeting(false);
        battleStore.setIsProcessingTurn(false); // Release lock, system is now WAITING for player.
      }
    } else { // Enemy turn
      battleStore.setShowActionButtons(false);
      battleStore.setIsTargeting(false);
      battleStore.addLogMessage(`Enemy ${actor.name} is contemplating their move...`);
      // Lock is already true. It will be released in the setTimeout.
      actionTimeoutRef.current = setTimeout(() => {
        console.log(`[BattleLogic] Timeout: Enemy action for ${actor.name}`);
        const latestStateForAI = useBattleStateStore.getState();
        aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        battleStore.setIsProcessingTurn(false); // Release lock AFTER action
        console.log("[BattleLogic] Main Turn Effect: Released lock (enemy turn completed).");
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleFlowService, aiControllerService]); // Removed battleStore from deps


  const onAttackClick = useCallback(() => {
    // Read fresh state for conditions
    const currentStoreState = useBattleStateStore.getState();
    if (currentStoreState.gameOver || !currentStoreState.activePlayerOrbling || currentStoreState.activePlayerOrbling.currentHp <= 0 || currentStoreState.isTargeting || currentStoreState.isAutoBattleEnabled || currentStoreState.isProcessingTurn) return;
    
    // No setIsProcessingTurn(true) here as this is a UI state change, not an automated sequence start.
    battleStore.setIsTargeting(true);
    battleStore.setShowActionButtons(false);
    battleStore.addLogMessage(`${currentStoreState.activePlayerOrbling.name}, select a target.`);
  }, [battleStore]); // Depends on battleStore for actions

  const onTargetSelect = useCallback((target: Orbling) => {
    const currentStoreState = useBattleStateStore.getState();
    const currentActivePlayerOrbling = currentStoreState.activePlayerOrbling; // Get from fresh state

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

    battleStore.setIsProcessingTurn(true); // Acquire lock for the attack action sequence
    battleStore.setShowActionButtons(false);
    battleStore.setIsTargeting(false);
    
    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(currentActivePlayerOrbling, target);
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      battleStore.setIsProcessingTurn(false); // Release lock after attack sequence & advanceTurn attempt
    }, PLAYER_ACTION_DELAY);

  }, [actionExecutionService, battleFlowService, battleStore]); // Depends on services and battleStore
  
  const toggleAutoBattle = useCallback(() => {
    const currentStoreState = useBattleStateStore.getState(); 
    if (currentStoreState.gameOver || currentStoreState.isProcessingTurn) { 
        battleStore.addLogMessage(`Cannot toggle auto-battle now. ${currentStoreState.gameOver ? 'Game over.' : 'Turn processing.'}`);
        return;
    }
    const newAutoBattleState = !currentStoreState.isAutoBattleEnabled;
    battleStore.setIsAutoBattleEnabled(newAutoBattleState); 
    battleStore.addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);
    // The main useEffect will pick up the change to isAutoBattleEnabled and adjust behavior.
  }, [battleStore]); 
  
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName); 
    
    // Sync battleStore state if needed, gameDataContext is source of truth for names
    const currentBattleStoreState = useBattleStateStore.getState();
    const updatedPlayerParty = currentBattleStoreState.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    // No need to update enemyParty names this way
    const updatedTurnQueue = currentBattleStoreState.turnQueue.map(o => {
        if (o.id === orblingId && o.isPlayer) return {...o, name: newName };
        return o;
    });
    
    // Update local battle store representation
    battleStore.setPlayerParty(updatedPlayerParty);
    battleStore.setTurnQueue(updatedTurnQueue);

    if (currentBattleStoreState.activePlayerOrbling?.id === orblingId) {
      battleStore.setActivePlayerOrbling({...currentBattleStoreState.activePlayerOrbling, name: newName });
    }
  }, [gameDataContext, battleStore]);

  // Memoized selector for UI display of current actor
  const currentActorForDisplay = useMemo(() => {
    if (!currentActorId) return null;
    // Read directly from the reactive state values for this memo
    return [...playerParty, ...enemyParty].find(o => o.id === currentActorId) || null;
  }, [currentActorId, playerParty, enemyParty]); 
  
  // Memoized selector for battle readiness
  const isBattleReady = useMemo(() => {
    // Read directly from the reactive state values for this memo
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
    isProcessingTurn, // Expose reactive state

    initializeBattle: initializeBattleWrapper,
    onAttackClick, 
    onTargetSelect,
    updateOrblingName: updateOrblingNameInBattle,
    toggleAutoBattle,
    currentActorForDisplay, // Use the memoized selector
    isBattleReady,  // Use the memoized selector
  };
}
