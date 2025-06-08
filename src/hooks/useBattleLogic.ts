
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData, type PlayerOrbling as ContextPlayerOrbling } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { useBattleStateStore, type Orbling, type BattleOutcome, type BattleState, type BattleStateActions } from "@/services/BattleStateService";
import { BattleInitializationService, type InitializeBattleResult } from "@/services/BattleInitializationService";
import { BattleFlowService } from "@/services/BattleFlowService";
import { ActionExecutionService } from "@/services/ActionExecutionService";
import { AIControllerService } from "@/services/AIControllerService";
import { BattleOutcomeService } from "@/services/BattleOutcomeService"; // Import this
import { AUTO_BATTLE_ACTION_DELAY, ENEMY_ACTION_DELAY, PLAYER_ACTION_DELAY } from "@/data/battleConstants";

export type { Orbling, BattleOutcome };

export function useBattleLogic() {
  const gameDataContext = useGameData();
  const { gameData, isGameLoaded } = gameDataContext;
  const { toast } = useToast();
  const battleStore = useBattleStateStore();

  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
  } = battleStore;

  const {
    addLogMessage, setBattleOutcome: setStoreBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
  } = battleStore;

  const isProcessingTurnRef = useRef(false);
  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver); // Ref to track gameOver to prevent issues in async callbacks

  // Instantiate services with necessary dependencies
  // Pass useBattleStateStore.getState for services needing direct state access,
  // and the battleStore object for actions.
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
    isProcessingTurnRef.current = false;
    gameOverRef.current = null; // Reset gameOverRef

    const initialPartiesResult = BattleInitializationService.initializeBattle(gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      const battleStarted = battleFlowService.startBattle(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      if (!battleStarted) {
         // BattleFlowService.startBattle would have set gameOver and logged if it failed internally
         // Update gameOverRef to reflect this immediate game over state
        gameOverRef.current = useBattleStateStore.getState().gameOver;
        return false;
      }
      return true;
    } else {
      // BattleInitializationService already toasted if it failed.
      return false;
    }
  }, [gameData, toast, battleFlowService]);


  useEffect(() => { // Main Turn Processing Logic
    if (gameOverRef.current || !currentActorId || isProcessingTurnRef.current) {
      return;
    }

    isProcessingTurnRef.current = true; // Lock acquired

    const currentBattleState = useBattleStateStore.getState(); // Get fresh state
    const actor = [...currentBattleState.playerParty, ...currentBattleState.enemyParty].find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      isProcessingTurnRef.current = false; // Release lock
      return;
    }
    
    setActivePlayerOrbling(actor.isPlayer && !currentBattleState.isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (currentBattleState.isAutoBattleEnabled) {
        setShowActionButtons(false);
        setIsTargeting(false);
        addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        actionTimeoutRef.current = setTimeout(() => {
          aiControllerService.processAITurn(actor, currentBattleState.playerParty, currentBattleState.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          isProcessingTurnRef.current = false; // Release lock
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
      actionTimeoutRef.current = setTimeout(() => {
        aiControllerService.processAITurn(actor, currentBattleState.playerParty, currentBattleState.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        isProcessingTurnRef.current = false; // Release lock
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, battleFlowService, actionExecutionService, aiControllerService, addLogMessage, setActivePlayerOrbling, setShowActionButtons, setIsTargeting, isAutoBattleEnabled]); // Added isAutoBattleEnabled to dependencies

  // Removed the useEffect for battleOutcome as BattleFlowService now triggers BattleOutcomeService

  const onAttackClick = useCallback(() => {
    const currentActorFromStore = useBattleStateStore.getState().activePlayerOrbling;
    if (gameOverRef.current || !currentActorFromStore || currentActorFromStore.currentHp <= 0 || useBattleStateStore.getState().isTargeting || useBattleStateStore.getState().isAutoBattleEnabled || isProcessingTurnRef.current) return;
    
    isProcessingTurnRef.current = true; // Lock acquired for player action initiation
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${currentActorFromStore.name}, select a target.`);
    isProcessingTurnRef.current = false; // Release lock, wait for target selection
  }, [addLogMessage, setIsTargeting, setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
    const currentActorFromStore = useBattleStateStore.getState().activePlayerOrbling;
    if (gameOverRef.current || !currentActorFromStore || currentActorFromStore.currentHp <= 0 || target.currentHp <= 0 || !useBattleStateStore.getState().isTargeting || useBattleStateStore.getState().isAutoBattleEnabled || isProcessingTurnRef.current) {
      if (useBattleStateStore.getState().isTargeting) { // If was targeting but something went wrong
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

    isProcessingTurnRef.current = true; // Lock acquired for action execution
    setShowActionButtons(false);
    setIsTargeting(false);
    
    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(currentActorFromStore, target);
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      isProcessingTurnRef.current = false; // Release lock
    }, PLAYER_ACTION_DELAY);

  }, [actionExecutionService, battleFlowService, addLogMessage, setIsTargeting, setShowActionButtons]);
  
  const toggleAutoBattle = useCallback(() => {
    if (gameOverRef.current || isProcessingTurnRef.current) { // Check general processing lock
        addLogMessage(`Cannot toggle auto-battle now. ${gameOverRef.current ? 'Game over.' : 'Turn processing.'}`);
        return;
    }
    const newAutoBattleState = !useBattleStateStore.getState().isAutoBattleEnabled;
    setIsAutoBattleEnabled(newAutoBattleState); // This will update the store
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);
    
    // The main useEffect for turn processing will pick up the isAutoBattleEnabled change
    // and adjust behavior if it's currently this player's turn.
    // If turning ON auto-battle during a player's manual turn, the effect should re-run
    // and trigger the auto-battle path.
  }, [addLogMessage, setIsAutoBattleEnabled]);
  
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName); // Update in GameDataContext (source of truth for names)
    
    // Update name in battleStore for current battle UI consistency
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
    // Selected target name update is less critical as it's usually an enemy or will refresh
  }, [gameDataContext, setActivePlayerOrbling]);

  const currentActorForUI = useMemo(() => {
    if (!currentActorId) return null;
    const currentBattleState = useBattleStateStore.getState();
    return [...currentBattleState.playerParty, ...currentBattleState.enemyParty].find(o => o.id === currentActorId) || null;
  }, [currentActorId, playerParty, enemyParty]); // Depend on reactive store slices
  
  const isBattleFullyLoadedAndActive = useMemo(() => {
    return isGameLoaded &&
           (playerParty.length > 0 ||
            enemyParty.length > 0 ||
            gameOver !== null);
  }, [isGameLoaded, playerParty, enemyParty, gameOver]); // Correct dependencies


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
    isBattleReady: isBattleFullyLoadedAndActive, 
    isProcessingTurn: isProcessingTurnRef.current, // Expose the processing lock state
  };
}
