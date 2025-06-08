
"use client";

import { useEffect, useCallback, useMemo, useRef }
from "react";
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
  
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
    isProcessingTurn,
  } = battleStore;

  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  const gameOverRef = useRef(gameOver);
  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast, battleStore), [gameDataContext, toast, battleStore]);
  const battleFlowService = useMemo(() => new BattleFlowService(useBattleStateStore.getState, battleStore, battleOutcomeService), [battleStore, battleOutcomeService]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(useBattleStateStore.getState, battleStore), [battleStore]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, useBattleStateStore.getState, battleStore), [actionExecutionService, battleStore]);

  useEffect(() => {
    return () => {
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, []);

  const initializeBattleWrapper = useCallback((): boolean => {
    console.log("[useBattleLogic] initializeBattleWrapper called.");
    
    console.log("[useBattleLogic] battleStore object from hook:", battleStore);
    console.log("[useBattleLogic] typeof battleStore.setIsProcessingTurn from hook's battleStore:", typeof battleStore.setIsProcessingTurn);
    
    const freshGetState = useBattleStateStore.getState();
    console.log("[useBattleLogic] typeof useBattleStateStore.getState().setIsProcessingTurn from fresh getState():", typeof freshGetState.setIsProcessingTurn);


    if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    
    if (typeof freshGetState.setIsProcessingTurn === 'function') {
      console.log("[useBattleLogic] Calling setIsProcessingTurn(false) via fresh getState()");
      freshGetState.setIsProcessingTurn(false);
    } else {
      console.error("[useBattleLogic] CRITICAL: setIsProcessingTurn is undefined on fresh getState() in initializeBattleWrapper!");
      battleStore.resetBattleState();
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


  useEffect(() => {
    console.log(`[BattleLogic] Main Turn Effect START: actorId=${currentActorId}, current IsProcessing=${isProcessingTurn}, gameOver=${gameOverRef.current}`);

    if (actionTimeoutRef.current) {
      clearTimeout(actionTimeoutRef.current);
      actionTimeoutRef.current = null;
      console.log("[BattleLogic] Main Turn Effect: Cleared pending actionTimeoutRef.");
    }

    if (gameOverRef.current) {
      if (isProcessingTurn) {
        console.log("[BattleLogic] Main Turn Effect: Game over. Releasing processing lock if held.");
        battleStore.setIsProcessingTurn(false);
      }
      return;
    }
    
    if (!currentActorId) {
        if (isProcessingTurn) {
            battleStore.setIsProcessingTurn(false);
        }
        // If no actor but game not over, something might be wrong, or battle just ended.
        // BattleFlowService.checkGameOverConditions() should handle this if called after an action.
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
      return; 
    }
    
    battleStore.setIsProcessingTurn(true); 
    console.log("[BattleLogic] Main Turn Effect: Acquired processing lock.");

    const newActivePlayerOrbling = actor.isPlayer && !currentBattleStateFromStore.isAutoBattleEnabled ? actor : null;
    if (currentBattleStateFromStore.activePlayerOrbling?.id !== newActivePlayerOrbling?.id ||
        (currentBattleStateFromStore.activePlayerOrbling && !newActivePlayerOrbling) ||
        (!currentBattleStateFromStore.activePlayerOrbling && newActivePlayerOrbling)
    ) {
        console.log("[BattleLogic] Main Turn Effect: Updating active player orbling.", newActivePlayerOrbling);
        battleStore.setActivePlayerOrbling(newActivePlayerOrbling);
    }


    if (actor.isPlayer) {
      if (currentBattleStateFromStore.isAutoBattleEnabled) {
        if (currentBattleStateFromStore.showActionButtons) battleStore.setShowActionButtons(false);
        if (currentBattleStateFromStore.isTargeting) battleStore.setIsTargeting(false);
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
        console.log(`[BattleLogic] Main Turn Effect: Manual turn for ${actor.name}. Showing buttons.`);
        if (!currentBattleStateFromStore.showActionButtons) battleStore.setShowActionButtons(true);
        if (currentBattleStateFromStore.isTargeting) battleStore.setIsTargeting(false);
        battleStore.setIsProcessingTurn(false); 
        console.log("[BattleLogic] Main Turn Effect: Released processing lock (manual player turn setup).");
      }
    } else { // Enemy turn
      if (currentBattleStateFromStore.showActionButtons) battleStore.setShowActionButtons(false);
      if (currentBattleStateFromStore.isTargeting) battleStore.setIsTargeting(false);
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
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleFlowService, aiControllerService, battleStore]); 


  const onAttackClick = useCallback(() => {
    const currentStoreState = useBattleStateStore.getState();
    if (currentStoreState.gameOver || !currentStoreState.activePlayerOrbling || currentStoreState.activePlayerOrbling.currentHp <= 0 || currentStoreState.isTargeting || currentStoreState.isAutoBattleEnabled || currentStoreState.isProcessingTurn) return;
    
    battleStore.setIsTargeting(true);
    if (currentStoreState.showActionButtons) battleStore.setShowActionButtons(false);
    battleStore.addLogMessage(`${currentStoreState.activePlayerOrbling.name}, select a target.`);
  }, [battleStore]);

  const onTargetSelect = useCallback((target: Orbling) => {
    const currentStoreState = useBattleStateStore.getState();
    const currentActivePlayerOrbling = currentStoreState.activePlayerOrbling;

    if (currentStoreState.gameOver || !currentActivePlayerOrbling || currentActivePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !currentStoreState.isTargeting || currentStoreState.isAutoBattleEnabled || currentStoreState.isProcessingTurn) {
      if (currentStoreState.isTargeting) { 
        battleStore.setIsTargeting(false); 
        if (!currentStoreState.isAutoBattleEnabled && currentActivePlayerOrbling && currentActivePlayerOrbling.currentHp > 0 && !currentStoreState.showActionButtons) {
          battleStore.setShowActionButtons(true);
        }
      }
      return;
    }
    if (target.isPlayer === currentActivePlayerOrbling.isPlayer) {
      battleStore.addLogMessage("Cannot target your own team members for an attack!");
      battleStore.setIsTargeting(false); 
      if(!currentStoreState.showActionButtons) battleStore.setShowActionButtons(true); 
      return;
    }

    battleStore.setIsProcessingTurn(true); 
    if (currentStoreState.showActionButtons) battleStore.setShowActionButtons(false);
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
    const currentParties = useBattleStateStore.getState();
    return [...currentParties.playerParty, ...currentParties.enemyParty].find(o => o.id === currentActorId) || null;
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

    
