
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
  
  const battleStore = useBattleStateStore();
  // Destructure all state and actions needed
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
    isProcessingTurn, // Reactive state from store
  } = battleStore;

  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver); // Ref for use in timeouts to avoid stale closures

  // Memoize service instances, passing the battleStore instance for actions
  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast, battleStore), [gameDataContext, toast, battleStore]);
  const battleFlowService = useMemo(() => new BattleFlowService(useBattleStateStore.getState, battleStore, battleOutcomeService), [battleStore, battleOutcomeService]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(useBattleStateStore.getState, battleStore), [battleStore]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, useBattleStateStore.getState, battleStore), [actionExecutionService, battleStore]);

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => {
    // Cleanup timeout on unmount
    return () => {
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, []);

  const initializeBattleWrapper = useCallback((): boolean => {
    console.log("[useBattleLogic] initializeBattleWrapper called.");
    // Critical: Ensure actions are available on the store object.
    // The console logs from the previous step confirmed they are functions.
    
    if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    
    // Directly use the store's action.
    // The previous console logs confirmed this function exists on the store.
    useBattleStateStore.getState().setIsProcessingTurn(false); 
    console.log("[useBattleLogic] Called setIsProcessingTurn(false) via fresh getState() in initializeBattleWrapper.");
    
    gameOverRef.current = null; // Reset gameOverRef for the new battle

    const initialPartiesResult = BattleInitializationService.initializeBattle(gameDataContext.gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      const battleStarted = battleFlowService.startBattle(
        initialPartiesResult.playerParty,
        initialPartiesResult.enemyParty
      );
      if (!battleStarted) {
        gameOverRef.current = useBattleStateStore.getState().gameOver; // Reflect immediate game over
        return false;
      }
      return true;
    } else {
      // BattleInitializationService should have toasted if it failed.
      return false;
    }
  }, [gameDataContext.gameData, toast, battleFlowService, battleStore]); // battleStore needed for service instantiation


  // Main Turn Processing Logic
  useEffect(() => {
    console.log(`[BattleLogic] Main Turn Effect START: actorId=${currentActorId}, current IsProcessing=${isProcessingTurn}, gameOver=${gameOverRef.current}`);

    if (actionTimeoutRef.current) {
      clearTimeout(actionTimeoutRef.current);
      actionTimeoutRef.current = null;
      console.log("[BattleLogic] Main Turn Effect: Cleared pending actionTimeoutRef.");
    }

    if (gameOverRef.current || !currentActorId) {
      if (isProcessingTurn) { // If game ends or no actor while processing, release lock
        console.log("[BattleLogic] Main Turn Effect: Game over or no current actor. Releasing processing lock if held.");
        battleStore.setIsProcessingTurn(false);
      }
      return;
    }

    // Guard: If already processing an async action for this turn, bail out.
    if (isProcessingTurn) {
      console.log("[BattleLogic] Main Turn Effect: Bailing out because reactive isProcessingTurn is already true (action likely pending).");
      return;
    }

    const currentBattleStateFromStore = useBattleStateStore.getState(); // Get fresh state for actor
    const actor = [...currentBattleStateFromStore.playerParty, ...currentBattleStateFromStore.enemyParty].find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      console.log(`[BattleLogic] Main Turn Effect: Actor ${currentActorId} not found or defeated. Advancing turn.`);
      // No lock acquired yet, so no need to release here.
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      return;
    }
    
    battleStore.setActivePlayerOrbling(actor.isPlayer && !currentBattleStateFromStore.isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (currentBattleStateFromStore.isAutoBattleEnabled) {
        battleStore.setShowActionButtons(false);
        battleStore.setIsTargeting(false);
        battleStore.addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        
        battleStore.setIsProcessingTurn(true); // Acquire lock FOR THIS ASYNC ACTION
        console.log("[BattleLogic] Main Turn Effect: Acquired lock (auto-battle player turn starting).");

        actionTimeoutRef.current = setTimeout(() => {
          console.log(`[BattleLogic] Timeout: Auto-battle action for ${actor.name}`);
          const latestStateForAI = useBattleStateStore.getState(); // Fetch fresh state for AI
          aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          battleStore.setIsProcessingTurn(false); // Release lock AFTER action
          console.log("[BattleLogic] Main Turn Effect: Released lock (auto-battle player turn completed).");
        }, AUTO_BATTLE_ACTION_DELAY);

      } else { // Manual player turn
        console.log(`[BattleLogic] Main Turn Effect: Manual turn for ${actor.name}. Setting up UI, ensuring no lock.`);
        battleStore.setShowActionButtons(true);
        battleStore.setIsTargeting(false);
        // Ensure lock is released if it somehow got here (e.g., from a previous AI turn that just finished)
        // This path itself does not require a lock as it's waiting for user.
        battleStore.setIsProcessingTurn(false); 
      }
    } else { // Enemy turn
      battleStore.setShowActionButtons(false);
      battleStore.setIsTargeting(false);
      battleStore.addLogMessage(`Enemy ${actor.name} is contemplating their move...`);

      battleStore.setIsProcessingTurn(true); // Acquire lock FOR THIS ASYNC ACTION
      console.log("[BattleLogic] Main Turn Effect: Acquired lock (enemy turn starting).");

      actionTimeoutRef.current = setTimeout(() => {
        console.log(`[BattleLogic] Timeout: Enemy action for ${actor.name}`);
        const latestStateForAI = useBattleStateStore.getState(); // Fetch fresh state for AI
        aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        battleStore.setIsProcessingTurn(false); // Release lock AFTER action
        console.log("[BattleLogic] Main Turn Effect: Released lock (enemy turn completed).");
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleFlowService, aiControllerService, battleStore]); // battleStore for actions


  const onAttackClick = useCallback(() => {
    const currentStoreState = useBattleStateStore.getState();
    if (currentStoreState.gameOver || !currentStoreState.activePlayerOrbling || currentStoreState.activePlayerOrbling.currentHp <= 0 || currentStoreState.isTargeting || currentStoreState.isAutoBattleEnabled || currentStoreState.isProcessingTurn) return;
    
    // No setIsProcessingTurn(true) here - this is a UI state change, not an automated sequence.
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

    battleStore.setIsProcessingTurn(true); // Acquire lock for the attack action sequence
    console.log("[BattleLogic] onTargetSelect: Acquired lock (player attack sequence).");
    battleStore.setShowActionButtons(false);
    battleStore.setIsTargeting(false);
    
    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(currentActivePlayerOrbling, target);
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      battleStore.setIsProcessingTurn(false); // Release lock after attack sequence & advanceTurn attempt
      console.log("[BattleLogic] onTargetSelect: Released lock (player attack sequence completed).");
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
    // The main useEffect will pick up the change to isAutoBattleEnabled and adjust behavior.
    // If turning on auto-battle and it's a player's manual turn, the effect should trigger the AI.
  }, [battleStore]); 
  
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName); 
    
    const currentBattleStoreState = useBattleStateStore.getState();
    const updatedPlayerParty = currentBattleStoreState.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    const updatedTurnQueue = currentBattleStoreState.turnQueue.map(o => {
        if (o.id === orblingId && o.isPlayer) return {...o, name: newName };
        return o;
    });
    
    battleStore.setPlayerParty(updatedPlayerParty);
    battleStore.setTurnQueue(updatedTurnQueue);

    if (currentBattleStoreState.activePlayerOrbling?.id === orblingId) {
      battleStore.setActivePlayerOrbling({...currentBattleStoreState.activePlayerOrbling, name: newName });
    }
  }, [gameDataContext, battleStore]);

  const currentActorForDisplay = useMemo(() => {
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
    currentActorForDisplay,
    isBattleReady,
  };
}

