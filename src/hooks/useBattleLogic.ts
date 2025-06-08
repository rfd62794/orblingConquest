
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

export type { Orbling, BattleOutcome }; // Re-export for ExplorePage

export function useBattleLogic() {
  const gameDataContext = useGameData(); // Get the whole context
  const { gameData, isGameLoaded } = gameDataContext; // Destructure what's needed
  const { toast } = useToast();

  const battleStore = useBattleStateStore();
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
  } = battleStore;

  const {
    addLogMessage, setBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
  } = battleStore;

  const isProcessingTurnRef = useRef(false);
  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver); // To have immediate access to game over state

  // Instantiate services
  const battleFlowService = useMemo(() => new BattleFlowService(battleStore), [battleStore]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(battleStore), [battleStore]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, battleStore.getState, battleStore), [actionExecutionService, battleStore]);
  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast), [gameDataContext, toast]);


  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => {
    return () => { // Cleanup timeouts on unmount
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, []);

  const initializeBattleWrapper = useCallback((): boolean => {
    if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    isProcessingTurnRef.current = false;
    gameOverRef.current = null;

    // BattleInitializationService prepares parties but doesn't touch store
    const initialPartiesResult = BattleInitializationService.initializeBattle(gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      // BattleFlowService takes these parties and sets up the store (including first turn actor)
      const battleStarted = battleFlowService.startBattle(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      if (battleStarted) {
        return true;
      } else {
        // startBattle handles setting gameOver in the store if it fails
        gameOverRef.current = battleStore.getState().gameOver; // Sync ref
        return false;
      }
    } else {
      // BattleInitializationService already toasts if it fails this early.
      // Ensure gameOver state is consistent if it was set within initializeBattle (e.g. by BattleFlowService if it fails)
      const currentStoreGameOver = battleStore.getState().gameOver;
      if (currentStoreGameOver) {
          battleStore.setGameOver(currentStoreGameOver); // This might be redundant if init already sets it.
          gameOverRef.current = currentStoreGameOver;
      } else {
          // If init service failed but didn't set game over, set a generic one.
          battleStore.setGameOver("enemy_win");
          gameOverRef.current = "enemy_win";
      }
      return false;
    }
  }, [gameData, toast, battleFlowService, battleStore]);

  // Main Turn Processing Effect
  useEffect(() => {
    if (gameOverRef.current || !currentActorId || isProcessingTurnRef.current) {
      return;
    }

    const allParties = [...battleStore.getState().playerParty, ...battleStore.getState().enemyParty];
    const actor = allParties.find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      if (!gameOverRef.current) {
         isProcessingTurnRef.current = true;
         battleFlowService.advanceTurn();
         isProcessingTurnRef.current = false;
      }
      return;
    }
    
    isProcessingTurnRef.current = true;
    // setActivePlayerOrbling is primarily for UI state for manual player turns
    setActivePlayerOrbling(actor.isPlayer && !isAutoBattleEnabled ? actor : null);
    
    // Log turn start if it hasn't been logged for this actor this round (handled by addLogMessage's duplicate check)
    addLogMessage(`${actor.isPlayer ? '' : 'Enemy '}${actor.name}'s turn.`);

    if (actor.isPlayer) {
      if (isAutoBattleEnabled) {
        setShowActionButtons(false);
        setIsTargeting(false);
        addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        // AIControllerService decides and executes attack synchronously via ActionExecutionService
        aiControllerService.processAITurn(actor, battleStore.getState().playerParty, battleStore.getState().enemyParty);
        actionTimeoutRef.current = setTimeout(() => {
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          isProcessingTurnRef.current = false;
        }, AUTO_BATTLE_ACTION_DELAY);
      } else {
        // Manual player turn
        setShowActionButtons(true);
        setIsTargeting(false);
        isProcessingTurnRef.current = false; // Release lock, wait for player input
      }
    } else { // Enemy turn
      setShowActionButtons(false);
      setIsTargeting(false);
      addLogMessage(`Enemy ${actor.name} is thinking...`);
      // AIControllerService decides and executes attack synchronously
      aiControllerService.processAITurn(actor, battleStore.getState().playerParty, battleStore.getState().enemyParty);
      actionTimeoutRef.current = setTimeout(() => {
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        isProcessingTurnRef.current = false;
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleFlowService, actionExecutionService, aiControllerService, battleStore, addLogMessage, setActivePlayerOrbling, setShowActionButtons, setIsTargeting]);

  // Handle Battle Outcome (now delegated)
  useEffect(() => {
    if (gameOver && !battleOutcome) { // Process outcome once when gameOver is set
        const currentStore = battleStore.getState();
        const outcomeResult = battleOutcomeService.processBattleConclusion(
            gameOver,
            currentStore.playerParty,
            // currentStore.enemyParty // Pass if needed by outcome service
        );
        if (outcomeResult) {
            setBattleOutcome(outcomeResult);
        }
    }
  }, [gameOver, battleOutcome, battleOutcomeService, setBattleOutcome, battleStore]);


  const onAttackClick = useCallback(() => {
    const currentActor = battleStore.getState().activePlayerOrbling; // activePlayerOrbling is the one for manual control
    if (gameOverRef.current || !currentActor || currentActor.currentHp <= 0 || isTargeting || isAutoBattleEnabled || isProcessingTurnRef.current) return;
    
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${currentActor.name}, select a target.`);
  }, [isTargeting, isAutoBattleEnabled, battleStore, addLogMessage, setIsTargeting, setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
    const currentActor = battleStore.getState().activePlayerOrbling; // Use the one for manual control
    if (gameOverRef.current || !currentActor || currentActor.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabled || isProcessingTurnRef.current) {
      if (isTargeting) {
        setIsTargeting(false);
        if (!isAutoBattleEnabled && currentActor && currentActor.currentHp > 0) setShowActionButtons(true);
      }
      return;
    }
    if (target.isPlayer === currentActor.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!");
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }

    isProcessingTurnRef.current = true;
    setShowActionButtons(false);
    setIsTargeting(false);
    
    actionExecutionService.performAttackLogic(currentActor, target);
    actionTimeoutRef.current = setTimeout(() => {
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      isProcessingTurnRef.current = false;
    }, PLAYER_ACTION_DELAY);

  }, [isTargeting, isAutoBattleEnabled, actionExecutionService, battleFlowService, battleStore, addLogMessage, setIsTargeting, setShowActionButtons]);

  const toggleAutoBattle = useCallback(() => {
    if (gameOverRef.current || isProcessingTurnRef.current) {
        addLogMessage(`Cannot toggle auto-battle now. Game over or turn processing.`);
        return;
    }
    const newAutoBattleState = !battleStore.getState().isAutoBattleEnabled;
    setIsAutoBattleEnabled(newAutoBattleState); // Update store state
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);

    // The main useEffect will pick up the change to isAutoBattleEnabled and currentActorId
    // to decide the next course of action.
    // If turning ON, and it's player's turn, main effect will trigger AI.
    // If turning OFF, and it's player's turn, main effect will show manual buttons.
  }, [battleStore, setIsAutoBattleEnabled, addLogMessage]);
  
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName); // Update in GameDataContext
    // BattleStateService reads names from GameDataContext via BattleInitializationService or on-the-fly
    // For UI consistency in battle, ensure battle parties also reflect the change if needed.
    // This might require a re-sync or for BattleStateService or OrblingBattleCard to re-fetch/re-render.
    // For now, relying on GameDataContext update being the source of truth that flows down.
    // Alternatively, directly update in battleStore as well:
    const currentStore = battleStore.getState();
    const updatedPlayerParty = currentStore.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    const updatedEnemyParty = currentStore.enemyParty.map(e => e.id === orblingId ? {...e, name: newName} : e); // Though unlikely for enemies
    const updatedTurnQueue = currentStore.turnQueue.map(o => o.id === orblingId ? {...o, name: newName} : o);
    
    battleStore.setState({ 
        playerParty: updatedPlayerParty, 
        enemyParty: updatedEnemyParty, 
        turnQueue: updatedTurnQueue 
    });

    if (currentStore.activePlayerOrbling?.id === orblingId) {
      setActivePlayerOrbling({...currentStore.activePlayerOrbling, name: newName });
    }
    if (currentStore.selectedTarget?.id === orblingId) {
      setSelectedTarget({...currentStore.selectedTarget, name: newName });
    }

  }, [gameDataContext, battleStore, setActivePlayerOrbling, setSelectedTarget]);

  const currentActorForUI = useMemo(() => {
    if (!currentActorId) return null;
    const allParties = [...playerParty, ...enemyParty]; // Use live store state for UI
    return allParties.find(o => o.id === currentActorId) || null;
  }, [currentActorId, playerParty, enemyParty]);
  
  const isBattleFullyLoadedAndActive = useMemo(() => {
    return isGameLoaded && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null);
  }, [isGameLoaded, playerParty, enemyParty, gameOver]);


  return {
    playerParty, enemyParty, battleLog, turnQueue, activePlayerOrbling,
    selectedTarget, isTargeting, gameOver, battleOutcome, showActionButtons,
    roundCount, isAutoBattleEnabled, currentActorId,
    initializeBattle: initializeBattleWrapper,
    onAttackClick, onTargetSelect,
    updateOrblingName: updateOrblingNameInBattle,
    toggleAutoBattle,
    currentActorForDisplay: currentActorForUI,
    isBattleReady: isBattleFullyLoadedAndActive,
    isProcessingTurn: isProcessingTurnRef.current,
  };
}
