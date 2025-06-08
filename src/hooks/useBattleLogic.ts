
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { useBattleStateStore, type Orbling, type BattleOutcome } from "@/services/BattleStateService";
import { BattleInitializationService } from "@/services/BattleInitializationService";
import { BattleFlowService } from "@/services/BattleFlowService";
import { ActionExecutionService } from "@/services/ActionExecutionService";
import { AIControllerService } from "@/services/AIControllerService";
import { BattleOutcomeService } from "@/services/BattleOutcomeService"; // Import BattleOutcomeService
import { AUTO_BATTLE_ACTION_DELAY, ENEMY_ACTION_DELAY, PLAYER_ACTION_DELAY } from "@/data/battleConstants";

export type { Orbling, BattleOutcome }; // Re-export for ExplorePage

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
    addLogMessage, setBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
    // Access other setters if needed, e.g., for direct store manipulation within this hook (use sparingly)
  } = battleStore;

  const isProcessingTurnRef = useRef(false);
  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver);

  // Instantiate services
  const battleFlowService = useMemo(() => new BattleFlowService(battleStore), [battleStore]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(battleStore), [battleStore]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, battleStore.getState, battleStore), [actionExecutionService, battleStore]);
  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast, battleStore.setBattleOutcome), [gameDataContext, toast, battleStore.setBattleOutcome]);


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
    gameOverRef.current = null; 

    const initialPartiesResult = BattleInitializationService.initializeBattle(gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      const battleStarted = battleFlowService.startBattle(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      if (battleStarted) {
        return true; 
      } else {
        gameOverRef.current = battleStore.getState().gameOver; 
        return false; 
      }
    } else {
      // BattleInitializationService already toasted if it failed.
      // Simply return false to ExplorePage, which will show its own "Exploration Failed" toast.
      // No need to set gameOver here for a setup failure before battle even starts.
      return false;
    }
  }, [gameData, toast, battleFlowService, battleStore]);

  // Main Turn Processing Effect
  useEffect(() => {
    if (gameOverRef.current || !currentActorId || isProcessingTurnRef.current) {
      return;
    }

    isProcessingTurnRef.current = true; 

    const currentStoreState = battleStore.getState();
    const allParties = [...currentStoreState.playerParty, ...currentStoreState.enemyParty];
    const actor = allParties.find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      if (!gameOverRef.current) { 
        battleFlowService.advanceTurn();
      }
      isProcessingTurnRef.current = false; 
      return;
    }

    setActivePlayerOrbling(actor.isPlayer && !isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (isAutoBattleEnabled) {
        setShowActionButtons(false);
        setIsTargeting(false);
        addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        actionTimeoutRef.current = setTimeout(() => {
          aiControllerService.processAITurn(actor, currentStoreState.playerParty, currentStoreState.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          isProcessingTurnRef.current = false; 
        }, AUTO_BATTLE_ACTION_DELAY);
      } else {
        setShowActionButtons(true);
        setIsTargeting(false);
        isProcessingTurnRef.current = false; 
      }
    } else { 
      setShowActionButtons(false);
      setIsTargeting(false);
      addLogMessage(`Enemy ${actor.name} is thinking...`);
      actionTimeoutRef.current = setTimeout(() => {
        aiControllerService.processAITurn(actor, currentStoreState.playerParty, currentStoreState.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        isProcessingTurnRef.current = false; 
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleStore, battleFlowService, actionExecutionService, aiControllerService, addLogMessage, setActivePlayerOrbling, setShowActionButtons, setIsTargeting]);

  // Handle Battle Outcome
  useEffect(() => {
    if (gameOver && !battleOutcome) { 
        const currentStore = battleStore.getState();
        battleOutcomeService.processBattleConclusion(
            gameOver,
            currentStore.playerParty,
        );
    }
  }, [gameOver, battleOutcome, battleStore, battleOutcomeService]);


  const onAttackClick = useCallback(() => {
    const currentActor = battleStore.getState().activePlayerOrbling; 
    if (gameOverRef.current || !currentActor || currentActor.currentHp <= 0 || isTargeting || isAutoBattleEnabled || isProcessingTurnRef.current) return;
    
    isProcessingTurnRef.current = true; // Acquire lock for player action sequence
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${currentActor.name}, select a target.`);
    isProcessingTurnRef.current = false; // Release lock after setting UI, targeting will acquire its own if needed
  }, [isTargeting, isAutoBattleEnabled, battleStore, addLogMessage, setIsTargeting, setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
    const currentActor = battleStore.getState().activePlayerOrbling; 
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
    
    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(currentActor, target);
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
    setIsAutoBattleEnabled(newAutoBattleState); 
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);
    
    // Main useEffect will pick up the change if it's currently this player's turn.
  }, [battleStore, setIsAutoBattleEnabled, addLogMessage]);
  
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName); 
    const currentStore = battleStore.getState();
    const updatedPlayerParty = currentStore.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    const updatedEnemyParty = currentStore.enemyParty.map(e => e.id === orblingId ? {...e, name: newName} : e); 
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
    const allPartiesFromStore = [...battleStore.getState().playerParty, ...battleStore.getState().enemyParty]; 
    return allPartiesFromStore.find(o => o.id === currentActorId) || null;
  }, [currentActorId, battleStore]); // Depends on battleStore to re-evaluate when playerParty/enemyParty change
  
  const isBattleFullyLoadedAndActive = useMemo(() => {
    return isGameLoaded && (battleStore.getState().playerParty.length > 0 || battleStore.getState().enemyParty.length > 0 || battleStore.getState().gameOver !== null);
  }, [isGameLoaded, battleStore]);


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

    