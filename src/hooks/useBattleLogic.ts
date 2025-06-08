
"use client";

import { useEffect, useCallback, useMemo, useRef, useState } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { useBattleStateStore, type Orbling, type BattleOutcome, type LevelUpResult } from "@/services/BattleStateService";
import { getOrblingWithLatestStatsUtil } from "@/lib/battleUtils";
import { BattleInitializationService, type InitializeBattleResult } from "@/services/BattleInitializationService";
import { BattleFlowService } from "@/services/BattleFlowService";
import { ActionExecutionService } from "@/services/ActionExecutionService";
// import { AIControllerService } from "@/services/AIControllerService"; // Future
import { AUTO_BATTLE_ACTION_DELAY, ENEMY_ACTION_DELAY, PLAYER_ACTION_DELAY } from "@/data/battleConstants";


export type { Orbling, BattleOutcome }; // Re-export for ExplorePage

export function useBattleLogic() {
  const { gameData, updateOrblingName: updateContextOrblingName, isGameLoaded, awardBattleRewards, updatePlayerOrblingBattleStats, incrementCurrentAreaWins } = useGameData();
  const { toast } = useToast();

  const battleStore = useBattleStateStore();
  const {
    playerParty, enemyParty, battleLog, turnQueue, currentTurnIndex, roundCount,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId,
  } = battleStore; // Destructure all relevant state from the store

  const {
    addLogMessage, setTurnQueue, setCurrentTurnIndex, setRoundCount,
    setGameOver, setBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
    updateOrblingHpInParty, setPlayerParty, setEnemyParty, clearBattleLog,
    initializeBattleParties: storeInitializeBattleParties, // Renamed for clarity
    resetBattleState, setCurrentActorId,
  } = battleStore; // Destructure actions

  // Refs for managing asynchronous operations and avoiding stale closures
  const isProcessingTurnRef = useRef(false); // General lock for turn processing
  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null); // Unified timeout for actions
  const gameOverRef = useRef(gameOver); // To have immediate access to game over state

  // Services (could be instantiated or provided if they had constructors/dependencies)
  const battleFlowService = useMemo(() => new BattleFlowService(battleStore), [battleStore]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(battleStore), [battleStore]);
  // const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService), [actionExecutionService]); // For future

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, []);

  const initializeBattleWrapper = useCallback((): boolean => {
    if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    isProcessingTurnRef.current = false;
    gameOverRef.current = null; // Reset ref

    const initialPartiesResult = BattleInitializationService.initializeBattle(gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      // BattleFlowService will handle setting up the store via initializeBattleParties and first turn logic
      const battleStarted = battleFlowService.startBattle(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      if (battleStarted) {
        return true;
      } else {
        // If startBattle itself determines an immediate game over (e.g. no valid actors)
        setGameOver(battleStore.getState().gameOver || "enemy_win"); // Ensure gameOver is set if startBattle fails internally
        gameOverRef.current = battleStore.getState().gameOver;
        return false;
      }
    } else {
      // BattleInitializationService already sets gameOver and toasts if it fails this early
      setGameOver(battleStore.getState().gameOver || "enemy_win");
      gameOverRef.current = battleStore.getState().gameOver;
      return false;
    }
  }, [gameData, toast, battleFlowService, battleStore]);


  // Main Turn Processing Effect
  useEffect(() => {
    if (gameOverRef.current || !currentActorId || isProcessingTurnRef.current) {
      return;
    }

    const allParties = [...playerParty, ...enemyParty];
    const actor = allParties.find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      // Actor might have been defeated by a previous action's side effect (e.g. DoT)
      // or queue is out of sync. BattleFlowService.advanceTurn should handle this.
      if (!gameOverRef.current) {
         isProcessingTurnRef.current = true; // Prevent re-entry while advancing
         battleFlowService.advanceTurn();
         isProcessingTurnRef.current = false;
      }
      return;
    }
    
    isProcessingTurnRef.current = true; // Acquire lock

    addLogMessage(`${actor.isPlayer ? '' : 'Enemy '}${actor.name}'s turn.`);
    setActivePlayerOrbling(actor.isPlayer ? actor : null);

    if (actor.isPlayer) {
      if (isAutoBattleEnabled) {
        setShowActionButtons(false);
        setIsTargeting(false);
        addLogMessage(`Auto-Battle: ${actor.name} taking action...`);
        actionTimeoutRef.current = setTimeout(() => {
          const livingEnemies = enemyParty.filter(e => e.currentHp > 0);
          if (livingEnemies.length > 0) {
            const randomTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];
            actionExecutionService.performAttackLogic(actor, randomTarget); // Renamed from executeAttackOnTarget
          } else {
            addLogMessage("Auto-Battle: No living enemies to target.");
          }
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
        const livingPlayers = playerParty.filter(p => p.currentHp > 0);
        if (livingPlayers.length > 0) {
          const randomTarget = livingPlayers[Math.floor(Math.random() * livingPlayers.length)];
          actionExecutionService.performAttackLogic(actor, randomTarget); // Use the same unified attack logic
        } else {
           addLogMessage(`Enemy ${actor.name} has no player targets.`);
        }
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        isProcessingTurnRef.current = false; // Release lock
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleFlowService, actionExecutionService, playerParty, enemyParty, addLogMessage, setActivePlayerOrbling, setShowActionButtons, setIsTargeting]);

  // Handle Battle Outcome
  useEffect(() => {
    if (gameOver && !battleOutcome) { // Process outcome once when gameOver is set
      let finalOutcome: BattleOutcome | null = null;
      if (gameOver === "player_win") {
        incrementCurrentAreaWins();
        const xpGained = 5; // Placeholder
        const rpGained = 1; // Placeholder
        const rewardsInput = playerParty
          .filter(p => p.currentHp > 0 || enemyParty.every(e => e.currentHp <=0)) // Award if survived or won
          .map(p => ({ orblingId: p.id, xpGained, rpGained }));

        const levelUpResults = awardBattleRewards(rewardsInput); // This is from GameDataContext
        finalOutcome = { totalXpAwarded: xpGained * rewardsInput.length, totalRpAwarded: rpGained * rewardsInput.length, individualResults: levelUpResults };
        toast({ title: "Victory!", description: "You won the battle and gained rewards!" });
      } else if (gameOver === "enemy_win") {
        finalOutcome = { totalXpAwarded: 0, totalRpAwarded: 0, individualResults: [] }; // No rewards on loss
        toast({ title: "Defeat!", description: "Your party was defeated.", variant: "destructive" });
      }

      if (finalOutcome) {
        setBattleOutcome(finalOutcome);
      }
      // Persist current HP/MP of surviving/defeated orblings from battle state to game data context
      playerParty.forEach(p => updatePlayerOrblingBattleStats(p.id, p.currentHp, p.currentMp));
      // Enemy HP/MP usually doesn't need to be persisted globally
    }
  }, [gameOver, battleOutcome, playerParty, enemyParty, awardBattleRewards, setBattleOutcome, toast, updatePlayerOrblingBattleStats, incrementCurrentAreaWins]);


  const onAttackClick = useCallback(() => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isAutoBattleEnabled || isProcessingTurnRef.current) return;
    
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target.`);
  }, [activePlayerOrbling, isTargeting, isAutoBattleEnabled, addLogMessage, setIsTargeting, setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOverRef.current || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabled || isProcessingTurnRef.current) {
      // Reset targeting if it was somehow active inappropriately
      if (isTargeting) {
        setIsTargeting(false);
        if (!isAutoBattleEnabled && activePlayerOrbling && activePlayerOrbling.currentHp > 0) setShowActionButtons(true);
      }
      return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!");
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }

    isProcessingTurnRef.current = true; // Acquire lock for player action
    setShowActionButtons(false);
    setIsTargeting(false);
    
    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(activePlayerOrbling, target);
      // Important: Game over check should be implicit in advanceTurn or handled by effect
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      isProcessingTurnRef.current = false; // Release lock
    }, PLAYER_ACTION_DELAY);

  }, [activePlayerOrbling, isTargeting, isAutoBattleEnabled, actionExecutionService, battleFlowService, addLogMessage, setIsTargeting, setShowActionButtons]);

  const toggleAutoBattle = useCallback(() => {
    if (gameOverRef.current || isProcessingTurnRef.current) { // Prevent toggling if game over or a turn action is actively processing (mid-timeout)
        addLogMessage(`Cannot toggle auto-battle now. Game over or turn processing.`);
        return;
    }
    const newAutoBattleState = !isAutoBattleEnabled;
    setIsAutoBattleEnabled(newAutoBattleState); // Update store state
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);

    // The main useEffect will pick up the change to isAutoBattleEnabled and currentActorId
    // to decide the next course of action (e.g., trigger auto-action or show manual buttons).
    // No need to directly call initiateAutoBattleAction or advanceTurn here.
    // UI updates like setShowActionButtons are also handled by the main effect.

  }, [isAutoBattleEnabled, setIsAutoBattleEnabled, addLogMessage]);

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName); // Update in GameDataContext
    // And update in battleStore if the orbling is present
    const storeState = battleStore.getState();
    const playerToUpdate = storeState.playerParty.find(p => p.id === orblingId);
    if (playerToUpdate) {
      storeState.setPlayerParty(storeState.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p));
    }
    const enemyToUpdate = storeState.enemyParty.find(e => e.id === orblingId);
    if (enemyToUpdate) {
        storeState.setEnemyParty(storeState.enemyParty.map(e => e.id === orblingId ? {...e, name: newName} : e));
    }
    // Also update in turn queue
    storeState.setTurnQueue(storeState.turnQueue.map(o => o.id === orblingId ? {...o, name: newName} : o));
    if(storeState.activePlayerOrbling?.id === orblingId) {
        storeState.setActivePlayerOrbling({...storeState.activePlayerOrbling, name: newName });
    }
     if(storeState.selectedTarget?.id === orblingId) {
        storeState.setSelectedTarget({...storeState.selectedTarget, name: newName });
    }
    
  }, [updateContextOrblingName, battleStore]);

  const currentActorForUI = useMemo(() => {
    if (!currentActorId) return null;
    const allParties = [...playerParty, ...enemyParty];
    return allParties.find(o => o.id === currentActorId) || null;
  }, [currentActorId, playerParty, enemyParty]);
  
  const isBattleFullyLoadedAndActive = useMemo(() => {
    return isGameLoaded && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null);
  }, [isGameLoaded, playerParty, enemyParty, gameOver]);


  return {
    // State from store for UI
    playerParty, enemyParty, battleLog, turnQueue, activePlayerOrbling,
    selectedTarget, isTargeting, gameOver, battleOutcome, showActionButtons,
    roundCount, isAutoBattleEnabled, currentActorId,
    // Actions
    initializeBattle: initializeBattleWrapper,
    onAttackClick, onTargetSelect,
    updateOrblingName: updateOrblingNameInBattle,
    toggleAutoBattle,
    // Derived state for UI
    currentActorForDisplay: currentActorForUI,
    isBattleReady: isBattleFullyLoadedAndActive,
    isProcessingTurn: isProcessingTurnRef.current, // Expose the ref's current value if needed by UI for loading states
  };
}
