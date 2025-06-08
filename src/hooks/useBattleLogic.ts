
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
  
  // Destructure all state and actions needed from the store
  const battleStore = useBattleStateStore();
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
    isProcessingTurn, 
  } = battleStore;

  // Action timeout ref
  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Ref for gameOver to use in timeouts/callbacks to avoid stale closures
  const gameOverRef = useRef(gameOver);
  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  // Memoize service instances, passing the full battleStore for actions
  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast, battleStore), [gameDataContext, toast, battleStore]);
  const battleFlowService = useMemo(() => new BattleFlowService(useBattleStateStore.getState, battleStore, battleOutcomeService), [battleStore, battleOutcomeService]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(useBattleStateStore.getState, battleStore), [battleStore]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, useBattleStateStore.getState, battleStore), [actionExecutionService, battleStore]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, []);

  const initializeBattleWrapper = useCallback((): boolean => {
    console.log("[useBattleLogic] initializeBattleWrapper called.");
    
    console.log("[useBattleLogic] battleStore object from hook:", battleStore);
    // Check if setIsProcessingTurn exists on the battleStore object obtained from the hook
    console.log("[useBattleLogic] typeof battleStore.setIsProcessingTurn from hook's battleStore:", typeof battleStore.setIsProcessingTurn);
    // Check if setIsProcessingTurn exists on a freshly obtained store state
    console.log("[useBattleLogic] typeof useBattleStateStore.getState().setIsProcessingTurn from fresh getState():", typeof useBattleStateStore.getState().setIsProcessingTurn);

    if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    
    // Ensure setIsProcessingTurn is called correctly
    if (typeof useBattleStateStore.getState().setIsProcessingTurn === 'function') {
      console.log("[useBattleLogic] Calling setIsProcessingTurn(false) via fresh getState()");
      useBattleStateStore.getState().setIsProcessingTurn(false);
    } else {
      console.error("[useBattleLogic] CRITICAL: setIsProcessingTurn is undefined on fresh getState() in initializeBattleWrapper!");
      // Fallback or alternative handling if critical
      battleStore.resetBattleState(); // Reset all to initial, which includes isProcessingTurn: false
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
  }, [gameDataContext.gameData, toast, battleFlowService, battleStore]);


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

    const currentBattleStateFromStore = useBattleStateStore.getState();
    const actor = [...currentBattleStateFromStore.playerParty, ...currentBattleStateFromStore.enemyParty].find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      console.log(`[BattleLogic] Main Turn Effect: Actor ${currentActorId} not found or defeated. Advancing turn.`);
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      return; // No lock acquired, no need to release
    }
    
    // Determine the potential new active player orbling
    const potentialNewActivePlayerOrbling = actor.isPlayer && !currentBattleStateFromStore.isAutoBattleEnabled ? actor : null;
    // Only set if it's actually different to prevent loops
    if (currentBattleStateFromStore.activePlayerOrbling?.id !== potentialNewActivePlayerOrbling?.id ||
        (currentBattleStateFromStore.activePlayerOrbling && !potentialNewActivePlayerOrbling) ||
        (!currentBattleStateFromStore.activePlayerOrbling && potentialNewActivePlayerOrbling)
    ) {
        console.log("[BattleLogic] Main Turn Effect: Setting active player orbling.", potentialNewActivePlayerOrbling);
        battleStore.setActivePlayerOrbling(potentialNewActivePlayerOrbling);
    }


    if (actor.isPlayer) {
      if (currentBattleStateFromStore.isAutoBattleEnabled) {
        console.log(`[BattleLogic] Main Turn Effect: Player auto-battle for ${actor.name}. Acquiring lock.`);
        battleStore.setIsProcessingTurn(true); 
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
        console.log(`[BattleLogic] Main Turn Effect: Manual turn for ${actor.name}. System is waiting. Ensuring no lock.`);
        battleStore.setShowActionButtons(true);
        battleStore.setIsTargeting(false);
        // If a lock was somehow acquired before reaching here for a manual turn, release it.
        // This branch represents an idle state waiting for user input.
        if (isProcessingTurn) {
             battleStore.setIsProcessingTurn(false);
        }
      }
    } else { // Enemy turn
      console.log(`[BattleLogic] Main Turn Effect: Enemy turn for ${actor.name}. Acquiring lock.`);
      battleStore.setIsProcessingTurn(true); 
      battleStore.setShowActionButtons(false);
      battleStore.setIsTargeting(false);
      battleStore.addLogMessage(`Enemy ${actor.name} is contemplating their move...`);

      actionTimeoutRef.current = setTimeout(() => {
        console.log(`[BattleLogic] Timeout: Enemy action for ${actor.name}`);
        const latestStateForAI = useBattleStateStore.getState();
        aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        battleStore.setIsProcessingTurn(false); 
        console.log("[BattleLogic] Main Turn Effect: Released lock (enemy turn completed).");
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleFlowService, aiControllerService, battleStore, isProcessingTurn]); // isProcessingTurn added back here carefully.


  const onAttackClick = useCallback(() => {
    const currentStoreState = useBattleStateStore.getState();
    if (currentStoreState.gameOver || !currentStoreState.activePlayerOrbling || currentStoreState.activePlayerOrbling.currentHp <= 0 || currentStoreState.isTargeting || currentStoreState.isAutoBattleEnabled || currentStoreState.isProcessingTurn) return;
    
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
    // Ensure we get the freshest party data from the store for this memo
    const currentParties = useBattleStateStore.getState();
    return [...currentParties.playerParty, ...currentParties.enemyParty].find(o => o.id === currentActorId) || null;
  }, [currentActorId, playerParty, enemyParty]); // Depend on playerParty and enemyParty from store for reactivity
  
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
    isProcessingTurn, // Expose reactive isProcessingTurn

    initializeBattle: initializeBattleWrapper,
    onAttackClick, 
    onTargetSelect,
    updateOrblingName: updateOrblingNameInBattle,
    toggleAutoBattle,
    currentActorForDisplay,
    isBattleReady,
  };
}

    
