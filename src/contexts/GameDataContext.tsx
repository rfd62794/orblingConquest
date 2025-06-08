
"use client";

import type { ReactNode } from 'react';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { OrblingDataService } from "../services/OrblingDataService";
import { InventoryService, type PlayerMaterial } from "../services/InventoryService";
import { ExplorationTrackingService } from "../services/ExplorationTrackingService";
import { SerializationService } from "../services/SerializationService";
import { StorageAdapterService } from "../services/StorageAdapterService";
import { LevelProgressionService } from "../services/LevelProgressionService"; // Ensure this service is created/imported

// --- Interfaces ---
// PlayerOrbling and PlayerOrblingStats should ideally come from OrblingDataService types if defined there
export interface PlayerOrblingStats {
  hp: number; mp: number; atk: number; def: number; matk: number; mdef: number; spd: number;
}

export interface PlayerOrbling {
  id: number;
  name: string;
  role: string;
  level: number;
  xp: number;
  rp: number;
  stats: PlayerOrblingStats;
  currentHp: number;
  currentMp: number;
  roleCore: string;
  growthPotentials: { [key: string]: string };
  isActivePartyMember: boolean;
}

export interface LevelUpResult {
  id: number;
  name: string;
  oldLevel: number;
  newLevel: number;
  didLevelUp: boolean;
  newStats: PlayerOrblingStats; // This might need to be the full PlayerOrbling object
  xpGained: number;
  rpGained: number;
}

// Simplified GameData for context, services hold the primary truth
export interface GameDataContextState {
  currentAreaWins: number;
  playerOrblings: PlayerOrbling[]; // For UI reactivity, a copy from OrblingDataService
  playerMaterials: PlayerMaterial[]; // For UI reactivity, a copy from InventoryService
  gold: number; // For UI reactivity
}

interface GameDataContextType {
  gameData: GameDataContextState;
  isGameLoaded: boolean;
  saveGame: () => void;
  loadGame: () => void;
  resetGameData: () => void;
  updateOrblingName: (orblingId: number, newName: string) => void;
  toggleActivePartyMember: (orblingId: number) => void;
  updatePlayerMaterialQuantity: (materialName: string, quantityChange: number, imageHint?: string) => Promise<boolean>;
  getMaterialQuantity: (materialName: string) => number;
  updatePlayerOrblingBattleStats: (orblingId: number, finalHp: number, finalMp: number) => void;
  restAllOrblings: () => void;
  awardBattleRewards: (rewards: Array<{ orblingId: number; xpGained: number; rpGained: number }>) => LevelUpResult[];
  incrementCurrentAreaWins: () => void;
  getPlayerOrblings: () => PlayerOrbling[]; // Expose a getter for orblings
}

const GameDataContext = createContext<GameDataContextType | undefined>(undefined);
const GAME_DATA_STORAGE_KEY = 'orblingConquest_gameData_v2'; // Consider versioning save key

// Initial state for the context. Actual data is managed by services.
const initialGameDataContextState: GameDataContextState = {
  currentAreaWins: 0,
  playerOrblings: [],
  playerMaterials: [],
  gold: 0,
};

export const GameDataProvider = ({ children }: { children: ReactNode }) => {
  const [contextState, setContextState] = useState<GameDataContextState>(initialGameDataContextState);
  const [isGameLoaded, setIsGameLoaded] = useState<boolean>(false);
  const { toast } = useToast();

  // Function to sync context state from services
  const syncContextStateFromServices = useCallback(() => {
    setContextState({
      currentAreaWins: ExplorationTrackingService.getCurrentAreaWins(),
      playerOrblings: OrblingDataService.getAllOrblings(),
      playerMaterials: InventoryService.getAllMaterials(),
      gold: InventoryService.getGold(),
    });
  }, []);

  const saveGame = useCallback(() => {
    if (!isGameLoaded) {
      toast({ title: "Cannot Save", description: "Game data is not yet loaded.", variant: "destructive"});
      return;
    }
    try {
      const dataToSave = {
        orblings: OrblingDataService.getAllOrblings(),
        materials: InventoryService.getAllMaterials(),
        gold: InventoryService.getGold(),
        areaWins: ExplorationTrackingService.getCurrentAreaWins(),
      };
      const serializedData = SerializationService.serialize(dataToSave);
      StorageAdapterService.save(GAME_DATA_STORAGE_KEY, serializedData);
      toast({ title: "Game Saved!", description: "Your progress has been saved." });
    } catch (error) {
      console.error("Failed to save game data:", error);
      toast({ title: "Save Error", description: "Could not save your progress.", variant: "destructive" });
    }
  }, [isGameLoaded, toast]);

  const loadGame = useCallback(() => {
    try {
      const serializedData = StorageAdapterService.load(GAME_DATA_STORAGE_KEY);
      if (serializedData) {
        const loadedData = SerializationService.deserialize(serializedData);
        OrblingDataService.loadOrblings(loadedData.orblings);
        InventoryService.loadInventory(loadedData.materials, loadedData.gold);
        ExplorationTrackingService.loadAreaWins(loadedData.areaWins);
        toast({ title: "Game Loaded", description: "Your progress has been restored." });
      } else {
        // No saved data, load initial data into services (services do this internally now)
        OrblingDataService.loadOrblings(); // Will load its defaults
        InventoryService.loadInventory(); // Will load its defaults
        ExplorationTrackingService.loadAreaWins(); // Will load its defaults
      }
      syncContextStateFromServices(); // Sync context after loading services
    } catch (error) {
      console.error("Failed to load game data:", error);
      OrblingDataService.loadOrblings();
      InventoryService.loadInventory();
      ExplorationTrackingService.loadAreaWins();
      syncContextStateFromServices();
      toast({ title: "Load Error", description: "Could not load data. Starting new game.", variant: "destructive" });
    }
    setIsGameLoaded(true);
  }, [toast, syncContextStateFromServices]);

  useEffect(() => {
    loadGame();
  }, [loadGame]);

  const resetGameData = useCallback(() => {
    OrblingDataService.loadOrblings(); // Reset to initial defaults
    InventoryService.loadInventory(); // Reset to initial defaults
    ExplorationTrackingService.loadAreaWins(); // Reset to initial defaults
    syncContextStateFromServices();
    StorageAdapterService.remove(GAME_DATA_STORAGE_KEY);
    toast({ title: "Game Reset", description: "Your progress has been reset to default." });
  }, [toast, syncContextStateFromServices]);

  const updateOrblingName = useCallback((orblingId: number, newName: string) => {
    if (OrblingDataService.updateOrblingName(orblingId, newName)) {
      syncContextStateFromServices();
    }
  }, [syncContextStateFromServices]);

  const toggleActivePartyMember = useCallback((orblingId: number) => {
    const result = OrblingDataService.toggleActivePartyMember(orblingId);
    if (result.success) {
      syncContextStateFromServices();
    } else {
      toast({
        title: "Party Full",
        description: "Your active party can have a maximum of 3 Orblings.",
        variant: "destructive",
      });
    }
  }, [toast, syncContextStateFromServices]);

  const updatePlayerMaterialQuantity = useCallback(async (materialName: string, quantityChange: number, imageHint?: string): Promise<boolean> => {
    const success = InventoryService.updateMaterialQuantity(materialName, quantityChange, imageHint);
    if (success) {
      syncContextStateFromServices();
    } else {
      toast({
        title: "Material Update Failed",
        description: `Could not update ${materialName}. Check quantity.`,
        variant: "destructive",
      });
    }
    return success;
  }, [toast, syncContextStateFromServices]);

  const updatePlayerOrblingBattleStats = useCallback((orblingId: number, finalHp: number, finalMp: number) => {
    if (OrblingDataService.updateOrblingBattleStats(orblingId, finalHp, finalMp)) {
      syncContextStateFromServices();
    }
  }, [syncContextStateFromServices]);

  const restAllOrblings = useCallback(() => {
    OrblingDataService.restAllOrblings();
    syncContextStateFromServices();
    toast({ title: "Party Rested", description: "All Orblings have been restored." });
    saveGame();
  }, [toast, saveGame, syncContextStateFromServices]);

  const getMaterialQuantity = useCallback((materialName: string): number => {
    return InventoryService.getMaterialQuantity(materialName);
  }, []);

  const awardBattleRewards = useCallback((rewardsInput: Array<{ orblingId: number; xpGained: number; rpGained: number }>): LevelUpResult[] => {
    console.log("[GameDataContext] awardBattleRewards called with:", JSON.stringify(rewardsInput));
    const results: LevelUpResult[] = [];
    rewardsInput.forEach(reward => {
      const orbling = OrblingDataService.getOrbling(reward.orblingId);
      if (orbling) {
        const oldLevel = orbling.level;
        orbling.xp += reward.xpGained;
        orbling.rp += reward.rpGained;

        let didLevelUp = false;
        let levelsGained = 0;
        const XP_TO_LEVEL_UP = 100;

        while (orbling.xp >= XP_TO_LEVEL_UP && orbling.level < 100) {
          orbling.xp -= XP_TO_LEVEL_UP;
          levelsGained++;
          didLevelUp = true;
        }
        
        let newStats = orbling.stats;
        if (didLevelUp) {
          const updatedOrbling = OrblingDataService.applyLevelUp(orbling.id, levelsGained);
          if (updatedOrbling) {
            newStats = updatedOrbling.stats;
            // Individual level up toast removed from here
          }
        } else {
           OrblingDataService.updateOrbling(orbling);
        }
        
        const finalOrblingState = OrblingDataService.getOrbling(reward.orblingId) || orbling;

        results.push({
          id: finalOrblingState.id, name: finalOrblingState.name, oldLevel, newLevel: finalOrblingState.level, didLevelUp,
          newStats: finalOrblingState.stats,
          xpGained: reward.xpGained, rpGained: reward.rpGained,
        });
      } else {
        console.warn(`[GameDataContext] Orbling with ID ${reward.orblingId} not found during reward processing.`);
      }
    });
    console.log("[GameDataContext] Calculated LevelUpResults:", JSON.stringify(results));
    syncContextStateFromServices();
    saveGame();
    return results;
  }, [saveGame, syncContextStateFromServices]);


  const incrementCurrentAreaWins = useCallback(() => {
    const newWins = ExplorationTrackingService.incrementAreaWins();
    syncContextStateFromServices(); // currentAreaWins will be updated here
    if (newWins === 10) {
      toast({
        title: "Area Cleared!",
        description: "You've mastered this part of The Glade. Stronger foes may appear.",
        duration: 5000,
      });
    }
    saveGame();
  }, [toast, saveGame, syncContextStateFromServices]);

  const getPlayerOrblings = useCallback(() => {
    return OrblingDataService.getAllOrblings();
  }, []);


  return (
    <GameDataContext.Provider value={{
      gameData: contextState, // Use the local contextState
      isGameLoaded,
      saveGame,
      loadGame,
      resetGameData,
      updateOrblingName,
      toggleActivePartyMember,
      updatePlayerMaterialQuantity,
      getMaterialQuantity,
      updatePlayerOrblingBattleStats,
      restAllOrblings,
      awardBattleRewards,
      incrementCurrentAreaWins,
      getPlayerOrblings,
    }}>
      {children}
    </GameDataContext.Provider>
  );
};

export const useGameData = (): GameDataContextType => {
  const context = useContext(GameDataContext);
  if (context === undefined) {
    throw new Error('useGameData must be used within a GameDataProvider');
  }
  return context;
};
