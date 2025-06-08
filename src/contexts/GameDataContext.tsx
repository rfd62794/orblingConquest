
"use client";

import type { ReactNode } from 'react';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { OrblingDataService } from "../services/OrblingDataService";
import { PartyManagementService } from "../services/PartyManagementService";
import { InventoryService } from "../services/InventoryService";
import { BattleRewardService } from "../services/BattleRewardService"; // Import BattleRewardService
import { ExplorationTrackingService } from "../services/ExplorationTrackingService"; // Import ExplorationTrackingService
import { SerializationService } from "../services/SerializationService";
import { StorageAdapterService } from "../services/StorageAdapterService";
import { LevelProgressionService } from "../services/LevelProgressionService";

// --- Interfaces ---

export interface BaseOrblingL1Stats {
  hp: number; mp: number; atk: number; def: number; matk: number; mdef: number; spd: number;
}

export interface PlayerOrblingStats {
  hp: number; mp: number; atk: number; def: number; matk: number; mdef: number; spd: number;
}

export interface PlayerOrbling {
  id: number;
  name: string;
  role: string;
  level: number;
  xp: number; // Current XP towards next level
  rp: number;
  stats: PlayerOrblingStats; // Base/Max stats for current level/role
  currentHp: number;
  currentMp: number;
  roleCore: string; // e.g., "Knight Core", "Warrior Core"
  growthPotentials: { [key: string]: string };
  isActivePartyMember: boolean;
}

export interface PlayerMaterial {
  name: string;
  quantity: number;
  imageHint: string;
}

export interface GameData {
  currentAreaWins: number; // Tracks wins in the current area
  playerOrblings: PlayerOrbling[]; // Added to satisfy some initialization logic, services are primary
  playerMaterials: PlayerMaterial[]; // Added for similar reasons
}

export interface LevelUpResult {
  id: number;
  name: string;
  oldLevel: number;
  newLevel: number;
  didLevelUp: boolean;
  newStats: PlayerOrblingStats;
  xpGained: number;
  rpGained: number;
}

interface GameDataContextType {
  gameData: GameData; // This will be simplified as services take over
  isGameLoaded: boolean;
  saveGame: () => void;
  loadGame: () => void;
  resetGameData: () => void;
  updateOrblingName: (orblingId: number, newName: string) => void;
  toggleActivePartyMember: (orblingId: number) => void;
  updatePlayerMaterialQuantity: (materialName: string, quantityChange: number) => Promise<boolean>;
  getMaterialQuantity: (materialName: string) => number;
  updatePlayerOrblingBattleStats: (orblingId: number, finalHp: number, finalMp: number) => void;
  restAllOrblings: () => void;
  awardBattleRewards: (rewards: Array<{ orblingId: number; xpGained: number; rpGained: number }>) => LevelUpResult[];
  incrementCurrentAreaWins: () => void;
}

const GameDataContext = createContext<GameDataContextType | undefined>(undefined);
const GAME_DATA_STORAGE_KEY = 'orblingConquest_gameData';

export const DEFAULT_L1_BASE_STATS: BaseOrblingL1Stats = {
  hp: 20, mp: 10, atk: 5, def: 5, matk: 5, mdef: 5, spd: 5,
};

const XP_TO_LEVEL_UP = 100; // Centralize this constant

// Example: Define stat gains per level by role
const STAT_GAINS_PER_LEVEL_BY_ROLE: Record<string, Partial<PlayerOrblingStats>> = {
  "Knight":        { hp: 8, mp: 1, atk: 2, def: 4, matk: 0, mdef: 2, spd: 0 },
  "Warrior":       { hp: 6, mp: 0, atk: 4, def: 2, matk: 0, mdef: 1, spd: 1 },
  "Archer":        { hp: 5, mp: 2, atk: 3, def: 1, matk: 1, mdef: 1, spd: 3 },
  "Mage":          { hp: 4, mp: 5, atk: 0, def: 1, matk: 4, mdef: 2, spd: 1 },
  "Cleric":        { hp: 5, mp: 4, atk: 1, def: 1, matk: 2, mdef: 3, spd: 1 },
  "Basic Orbling": { hp: 5, mp: 2, atk: 2, def: 2, matk: 2, mdef: 2, spd: 2 },
};


const initialPlayerOrblingsForContext: PlayerOrbling[] = [
  {
    id: 1, name: "Valiant", role: "Knight", level: 5, xp: 0, rp: 10,
    stats: { hp: 120, mp: 30, atk: 25, def: 45, matk: 10, mdef: 25, spd: 15 },
    currentHp: 120, currentMp: 30,
    roleCore: "Knight Core", growthPotentials: { hp: "High", def: "High", atk: "Average"},
    isActivePartyMember: true,
  },
  {
    id: 2, name: "Fury", role: "Warrior", level: 5, xp: 0, rp: 7,
    stats: { hp: 100, mp: 20, atk: 50, def: 30, matk: 5, mdef: 15, spd: 25 },
    currentHp: 100, currentMp: 20,
    roleCore: "Warrior Core", growthPotentials: { atk: "High", hp: "Average", spd: "Average"},
    isActivePartyMember: true,
  },
  {
    id: 3, name: "Hawkeye", role: "Archer", level: 5, xp: 0, rp: 3,
    stats: { hp: 80, mp: 40, atk: 35, def: 20, matk: 20, mdef: 20, spd: 40 },
    currentHp: 80, currentMp: 40,
    roleCore: "Archer Core", growthPotentials: { spd: "High", atk: "Average", mp: "Average"},
    isActivePartyMember: true,
  },
  {
    id: 4, name: "Mystico", role: "Mage", level: 5, xp: 0, rp: 12,
    stats: { hp: 70, mp: 80, atk: 10, def: 15, matk: 45, mdef: 35, spd: 20 },
    currentHp: 70, currentMp: 80,
    roleCore: "Mage Core", growthPotentials: { matk: "High", mp: "High", mdef: "Average"},
    isActivePartyMember: false,
  },
  {
    id: 5, name: "Serene", role: "Cleric", level: 5, xp: 0, rp: 0,
    stats: { hp: 90, mp: 70, atk: 15, def: 25, matk: 25, mdef: 40, spd: 18 },
    currentHp: 90, currentMp: 70,
    roleCore: "Cleric Core", growthPotentials: { mdef: "High", mp: "Average", hp: "Average"},
    isActivePartyMember: false,
  },
  {
    id: 6, name: "Sparky", role: "Basic Orbling", level: 3, xp: 0, rp: 1,
    stats: { hp: 70, mp: 30, atk: 20, def: 20, matk: 20, mdef: 20, spd: 20 },
    currentHp: 70, currentMp: 30,
    roleCore: "Basic Core", growthPotentials: { hp: "Average", mp: "Average", atk: "Average", def: "Average", matk: "Average", mdef: "Average", spd: "Average"},
    isActivePartyMember: false,
  },
];

const initialPlayerMaterialsForContext: PlayerMaterial[] = [
  { name: "Slime Goo", quantity: 20, imageHint: "blue slime" },
  { name: "Chipped Blade Fragment", quantity: 7, imageHint: "broken sword" },
  { name: "Dented Shield Plate", quantity: 5, imageHint: "metal plate" },
  { name: "Frayed Bowstring", quantity: 4, imageHint: "old string" },
  { name: "Charged Crystal Shard", quantity: 6, imageHint: "glowing crystal" },
  { name: "Soothing Herb", quantity: 3, imageHint: "green leaf" },
  { name: "Rare Orbling Scale", quantity: 2, imageHint: "shiny scale" },
];


// Initial gameData state for the context. Services will manage their own underlying data.
// The 'gameData' in context will mostly reflect exploration progress for now.
const initialGameDataContextState: GameData = {
  currentAreaWins: 0,
  playerOrblings: initialPlayerOrblingsForContext, // Used for initialization path compatibility
  playerMaterials: initialPlayerMaterialsForContext, // Used for initialization path compatibility
};


export const GameDataProvider = ({ children }: { children: ReactNode }) => {
  const [gameData, setGameData] = useState<GameData>(initialGameDataContextState);
  const [isGameLoaded, setIsGameLoaded] = useState<boolean>(false);
  const { toast } = useToast();

  const saveGame = useCallback(() => {
    if (!isGameLoaded) {
      toast({ title: "Cannot Save", description: "Game data is not yet loaded.", variant: "destructive"});
      return;
    }
    try {
      const dataToSave = {
        orblings: OrblingDataService.getAllOrblings(),
        materials: InventoryService.getAllMaterials(),
        areaWins: ExplorationTrackingService.getCurrentAreaWins(),
      };
      const serializedData = SerializationService.serialize(dataToSave);
      StorageAdapterService.save(GAME_DATA_STORAGE_KEY, serializedData);
      toast({ title: "Game Saved!", description: "Your progress has been saved." });
    } catch (error) {
      console.error("Failed to save game data:", error);
      toast({ title: "Save Error", description: "Could not save your progress.", variant: "destructive" });
    }
  }, [isGameLoaded, toast]); // Removed gameData dependency as we fetch from services

  const loadGame = useCallback(() => {
    try {
      const serializedData = StorageAdapterService.load(GAME_DATA_STORAGE_KEY);
      if (serializedData) {
        const loadedData = SerializationService.deserialize(serializedData);
        // Distribute loaded data to services
        OrblingDataService.loadOrblings(loadedData.orblings || initialPlayerOrblingsForContext);
        InventoryService.loadMaterials(loadedData.materials || initialPlayerMaterialsForContext);
        ExplorationTrackingService.loadAreaWins(loadedData.areaWins || 0);

        // Update context's gameData to reflect loaded exploration state
        setGameData(prev => ({
          ...prev, // Keep other potential context-specific states if any
          currentAreaWins: loadedData.areaWins || 0,
          playerOrblings: OrblingDataService.getAllOrblings(), // Sync context with service
          playerMaterials: InventoryService.getAllMaterials(), // Sync context with service
        }));
        toast({ title: "Game Loaded", description: "Your progress has been restored." });
      } else {
        // No saved data found, load initial data into services
        OrblingDataService.loadOrblings(initialPlayerOrblingsForContext);
        InventoryService.loadMaterials(initialPlayerMaterialsForContext);
        ExplorationTrackingService.loadAreaWins(0);
        setGameData(initialGameDataContextState); // Reset context to initial
      }
    } catch (error) {
      console.error("Failed to load game data:", error);
      OrblingDataService.loadOrblings(initialPlayerOrblingsForContext);
      InventoryService.loadMaterials(initialPlayerMaterialsForContext);
      ExplorationTrackingService.loadAreaWins(0);
      setGameData(initialGameDataContextState); // Reset context to initial
      toast({ title: "Load Error", description: "Could not load saved data. Starting a new game.", variant: "destructive" });
    }
    setIsGameLoaded(true);
  }, [toast]);


  useEffect(() => {
    loadGame();
  }, [loadGame]);


  const resetGameData = useCallback(() => {
    OrblingDataService.loadOrblings(initialPlayerOrblingsForContext);
    InventoryService.loadMaterials(initialPlayerMaterialsForContext);
    ExplorationTrackingService.loadAreaWins(0);
    setGameData(initialGameDataContextState); // Reset context state
    StorageAdapterService.remove(GAME_DATA_STORAGE_KEY); // Clear from storage
    toast({ title: "Game Reset", description: "Your progress has been reset to default." });
    // No need to call loadGame() again, as we've set the state and services.
    // setIsGameLoaded will remain true or be set by loadGame if it were called.
  }, [toast]);

  const updateOrblingName = useCallback((orblingId: number, newName: string) => {
    OrblingDataService.updateOrblingName(orblingId, newName);
    // Optionally re-fetch or update gameData.playerOrblings if context needs to be immediately synced
    setGameData(prev => ({ ...prev, playerOrblings: OrblingDataService.getAllOrblings() }));
  }, []);


  const toggleActivePartyMember = useCallback((orblingId: number) => {
    const success = PartyManagementService.toggleActivePartyMember(orblingId);
    if (success) {
      setGameData(prev => ({ ...prev, playerOrblings: OrblingDataService.getAllOrblings() }));
    } else {
      toast({
        title: "Party Full",
        description: "Your active party can have a maximum of 3 Orblings.",
        variant: "destructive",
      });
    }
  }, [toast]);

  const updatePlayerMaterialQuantity = useCallback(async (materialName: string, quantityChange: number): Promise<boolean> => {
    const success = await InventoryService.updateMaterialQuantity(materialName, quantityChange);
    if (success) {
      setGameData(prev => ({ ...prev, playerMaterials: InventoryService.getAllMaterials() }));
    } else {
      toast({
        title: "Material Update Failed",
        description: `Could not update ${materialName}. Not enough in inventory?`,
        variant: "destructive",
      });
    }
    return success;
  }, [toast]);

  const updatePlayerOrblingBattleStats = useCallback((orblingId: number, finalHp: number, finalMp: number) => {
    OrblingDataService.updateOrblingBattleStats(orblingId, finalHp, finalMp);
    setGameData(prev => ({ ...prev, playerOrblings: OrblingDataService.getAllOrblings() }));
  }, []);

  const restAllOrblings = useCallback(async () => {
    await OrblingDataService.restAllOrblings();
    setGameData(prev => ({ ...prev, playerOrblings: OrblingDataService.getAllOrblings() }));
    toast({ title: "Party Rested", description: "All Orblings have been restored to full health and mana." });
    saveGame();
  }, [toast, saveGame]);

  const getMaterialQuantity = useCallback((materialName: string): number => {
    return InventoryService.getMaterialQuantity(materialName);
  }, []);

  const awardBattleRewards = useCallback((rewardsInput: Array<{ orblingId: number; xpGained: number; rpGained: number }>): LevelUpResult[] => {
    const results = BattleRewardService.awardRewards(rewardsInput); // This now interacts with LevelProgressionService
    
    results.forEach(result => {
        if (result.didLevelUp) {
            toast({
             id: `levelup-${result.id}-${Date.now()}`,
             title: "Level Up!",
             description: `${result.name} grew to Level ${result.newLevel}!`,
           });
        }
    });
    setGameData(prev => ({ ...prev, playerOrblings: OrblingDataService.getAllOrblings() })); // Sync context with service data
    saveGame();
    return results;
  }, [toast, saveGame]);

  const incrementCurrentAreaWins = useCallback(() => {
    const newWins = ExplorationTrackingService.incrementAreaWins(); // Service returns the new count
    setGameData(prev => ({ ...prev, currentAreaWins: newWins }));
    if (newWins === 10) { // Example: Check if milestone reached
      toast({
        title: "Area Cleared!",
        description: "You've mastered the challenges of this part of The Glade. Stronger foes may now appear.",
        duration: 5000,
      });
    }
    saveGame();
  }, [toast, saveGame]);


  return (
    <GameDataContext.Provider value={{
      gameData,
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

    