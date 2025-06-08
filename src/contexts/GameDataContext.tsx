
"use client";

import type { ReactNode } from 'react';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';

// --- Interfaces ---

// Stats for a Level 1 "blank slate" Orbling
export interface BaseOrblingL1Stats {
  hp: number; mp: number; atk: number; def: number; matk: number; mdef: number; spd: number;
}

// Stats for any player Orbling (represents their stats at their current level and base role)
export interface PlayerOrblingStats {
  hp: number; mp: number; atk: number; def: number; matk: number; mdef: number; spd: number;
}

export interface PlayerOrbling {
  id: number;
  name: string;
  role: string; // e.g., "Knight", "Basic Orbling"
  level: number;
  xp: number;
  rp: number;
  stats: PlayerOrblingStats; // Base/Max stats for current level/role
  currentHp: number; // Current HP for persistence
  currentMp: number; // Current MP for persistence
  roleCore: string; // e.g., "Knight Core", "Basic Core"
  growthPotentials: { [key: string]: string }; // e.g., {hp: "High", atk: "Average"}
  imageUrl: string;
  imageHint: string;
  isActivePartyMember: boolean;
}

export interface PlayerMaterial {
  name: string;
  quantity: number;
  imageHint: string;
}

export interface GameData {
  playerOrblings: PlayerOrbling[];
  playerMaterials: PlayerMaterial[];
  // Future: gold, unlockedRecipes, etc.
}

interface GameDataContextType {
  gameData: GameData;
  isGameLoaded: boolean;
  saveGame: () => void;
  loadGame: () => void;
  resetGameData: () => void;
  updateOrblingName: (orblingId: number, newName: string) => void;
  toggleActivePartyMember: (orblingId: number) => void;
  updatePlayerMaterialQuantity: (materialName: string, quantityChange: number) => boolean;
  getMaterialQuantity: (materialName: string) => number;
  updatePlayerOrblingBattleStats: (orblingId: number, finalHp: number, finalMp: number) => void;
  restAllOrblings: () => void;
}

const GameDataContext = createContext<GameDataContextType | undefined>(undefined);

const GAME_DATA_STORAGE_KEY = 'orblingConquest_gameData';

// --- Initial Data ---

// Default stats for a Level 1 "blank slate" Orbling.
// These can be used as a starting point if new Orblings are generated programmatically.
export const DEFAULT_L1_BASE_STATS: BaseOrblingL1Stats = {
  hp: 20, mp: 10, atk: 5, def: 5, matk: 5, mdef: 5, spd: 5,
};

const initialPlayerOrblings: PlayerOrbling[] = [
  {
    id: 1, name: "Valiant", role: "Knight", level: 5, xp: 0, rp: 5,
    stats: { hp: 120, mp: 30, atk: 25, def: 45, matk: 10, mdef: 25, spd: 15 },
    currentHp: 120, currentMp: 30,
    roleCore: "Knight Core", growthPotentials: { hp: "High", def: "High", atk: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "knight creature",
    isActivePartyMember: true,
  },
  {
    id: 2, name: "Fury", role: "Warrior", level: 5, xp: 0, rp: 5,
    stats: { hp: 100, mp: 20, atk: 50, def: 30, matk: 5, mdef: 15, spd: 25 },
    currentHp: 100, currentMp: 20,
    roleCore: "Warrior Core", growthPotentials: { atk: "High", hp: "Average", spd: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "warrior beast",
    isActivePartyMember: true,
  },
  {
    id: 3, name: "Hawkeye", role: "Archer", level: 5, xp: 0, rp: 5,
    stats: { hp: 80, mp: 40, atk: 35, def: 20, matk: 20, mdef: 20, spd: 40 },
    currentHp: 80, currentMp: 40,
    roleCore: "Archer Core", growthPotentials: { spd: "High", atk: "Average", mp: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "archer animal",
    isActivePartyMember: true,
  },
  {
    id: 4, name: "Mystico", role: "Mage", level: 5, xp: 0, rp: 5,
    stats: { hp: 70, mp: 80, atk: 10, def: 15, matk: 45, mdef: 35, spd: 20 },
    currentHp: 70, currentMp: 80,
    roleCore: "Mage Core", growthPotentials: { matk: "High", mp: "High", mdef: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "magic spirit",
    isActivePartyMember: false,
  },
  {
    id: 5, name: "Serene", role: "Cleric", level: 5, xp: 0, rp: 5,
    stats: { hp: 90, mp: 70, atk: 15, def: 25, matk: 25, mdef: 40, spd: 18 },
    currentHp: 90, currentMp: 70,
    roleCore: "Cleric Core", growthPotentials: { mdef: "High", mp: "Average", hp: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "healing fae",
    isActivePartyMember: false,
  },
  {
    id: 6, name: "Sparky", role: "Basic Orbling", level: 5, xp: 0, rp: 2,
    stats: { hp: 90, mp: 40, atk: 30, def: 30, matk: 30, mdef: 30, spd: 30 }, // L5 Stats for a "Basic" type
    currentHp: 90, currentMp: 40,
    roleCore: "Basic Core", growthPotentials: { hp: "Average", mp: "Average", atk: "Average", def: "Average", matk: "Average", mdef: "Average", spd: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "elemental spirit",
    isActivePartyMember: false,
  },
];

const initialPlayerMaterials: PlayerMaterial[] = [
  { name: "Slime Goo", quantity: 20, imageHint: "blue slime" },
  { name: "Chipped Blade Fragment", quantity: 7, imageHint: "broken sword" },
  { name: "Dented Shield Plate", quantity: 5, imageHint: "metal plate" },
  { name: "Frayed Bowstring", quantity: 4, imageHint: "old string" },
  { name: "Charged Crystal Shard", quantity: 6, imageHint: "glowing crystal" },
  { name: "Soothing Herb", quantity: 3, imageHint: "green leaf" },
  { name: "Rare Orbling Scale", quantity: 2, imageHint: "shiny scale" },
];

const initialGameData: GameData = {
  playerOrblings: initialPlayerOrblings,
  playerMaterials: initialPlayerMaterials,
};

// --- Provider Component ---
export const GameDataProvider = ({ children }: { children: ReactNode }) => {
  const [gameData, setGameData] = useState<GameData>(initialGameData);
  const [isGameLoaded, setIsGameLoaded] = useState<boolean>(false);
  const { toast } = useToast();

  const loadGame = useCallback(() => {
    try {
      const savedDataString = localStorage.getItem(GAME_DATA_STORAGE_KEY);
      if (savedDataString) {
        const savedData: GameData = JSON.parse(savedDataString);
        if (savedData.playerOrblings && savedData.playerOrblings.every(o => 'currentHp' in o && 'currentMp' in o) && savedData.playerMaterials) {
          setGameData(savedData);
          toast({ title: "Game Loaded", description: "Your progress has been restored." });
        } else {
          // Data migration or reset if format is old/corrupt
          console.warn("Saved data format mismatch or corruption. Resetting to initial data.");
          setGameData(initialGameData);
          localStorage.setItem(GAME_DATA_STORAGE_KEY, JSON.stringify(initialGameData)); // Save initial data
          toast({ title: "Game Data Reset", description: "Save data was incompatible. Starting fresh." });
        }
      } else {
        setGameData(initialGameData);
        // toast({ title: "New Game Started", description: "No save data found. Welcome!" });
      }
    } catch (error) {
      console.error("Failed to load game data:", error);
      setGameData(initialGameData);
      toast({ title: "Load Error", description: "Could not load saved data. Starting a new game.", variant: "destructive" });
    }
    setIsGameLoaded(true);
  }, [toast]);

  useEffect(() => {
    loadGame();
  }, [loadGame]);

  const saveGame = useCallback(() => {
    if (!isGameLoaded) {
      toast({ title: "Cannot Save", description: "Game data is not yet loaded.", variant: "destructive"});
      return;
    }
    try {
      const gameDataString = JSON.stringify(gameData);
      localStorage.setItem(GAME_DATA_STORAGE_KEY, gameDataString);
      toast({ title: "Game Saved!", description: "Your progress has been saved." });
    } catch (error) {
      console.error("Failed to save game data:", error);
      toast({ title: "Save Error", description: "Could not save your progress.", variant: "destructive" });
    }
  }, [gameData, isGameLoaded, toast]);

  const resetGameData = useCallback(() => {
    setGameData(initialGameData);
    localStorage.setItem(GAME_DATA_STORAGE_KEY, JSON.stringify(initialGameData)); // Persist reset
    toast({ title: "Game Reset", description: "Your progress has been reset to default." });
    setIsGameLoaded(false); // Force re-evaluation, which will call loadGame and re-initialize.
    loadGame(); // Re-load initial data properly.
  }, [toast, loadGame]);

  const updateOrblingName = useCallback((orblingId: number, newName: string) => {
    setGameData(prevData => ({
      ...prevData,
      playerOrblings: prevData.playerOrblings.map(orbling =>
        orbling.id === orblingId ? { ...orbling, name: newName.trim() || orbling.name } : orbling
      )
    }));
  }, []);

  const toggleActivePartyMember = useCallback((orblingId: number) => {
    setGameData(prevData => {
      const targetOrbling = prevData.playerOrblings.find(o => o.id === orblingId);
      if (!targetOrbling) return prevData;

      const currentlyActiveCount = prevData.playerOrblings.filter(o => o.isActivePartyMember).length;

      if (targetOrbling.isActivePartyMember) {
        // Allow removing even if it's the last one, player can then add others
        return {
          ...prevData,
          playerOrblings: prevData.playerOrblings.map(o =>
            o.id === orblingId ? { ...o, isActivePartyMember: false } : o
          )
        };
      } else {
        if (currentlyActiveCount < 3) {
          return {
            ...prevData,
            playerOrblings: prevData.playerOrblings.map(o =>
              o.id === orblingId ? { ...o, isActivePartyMember: true } : o
            )
          };
        } else {
          toast({
            title: "Party Full",
            description: "Your active party can have a maximum of 3 Orblings.",
            variant: "destructive",
          });
          return prevData;
        }
      }
    });
  }, [toast]);

  const updatePlayerMaterialQuantity = useCallback((materialName: string, quantityChange: number): boolean => {
    let success = false;
    setGameData(prevData => {
      const materialIndex = prevData.playerMaterials.findIndex(m => m.name === materialName);
      if (materialIndex === -1 && quantityChange > 0) {
        success = true;
        return {
          ...prevData,
          playerMaterials: [...prevData.playerMaterials, { name: materialName, quantity: quantityChange, imageHint: "new item" }] // Ensure new items get a default hint
        };
      }
      if (materialIndex !== -1) {
        const newQuantity = prevData.playerMaterials[materialIndex].quantity + quantityChange;
        if (newQuantity < 0) {
          toast({ title: "Not Enough Materials", description: `You don't have enough ${materialName}.`, variant: "destructive" });
          success = false;
          return prevData;
        }
        success = true;
        const updatedMaterials = [...prevData.playerMaterials];
        if (newQuantity === 0 && quantityChange < 0) { // Remove material if quantity becomes 0
            updatedMaterials.splice(materialIndex, 1);
        } else {
            updatedMaterials[materialIndex] = { ...updatedMaterials[materialIndex], quantity: newQuantity };
        }
        return { ...prevData, playerMaterials: updatedMaterials };
      }
      success = false; // Should not happen if materialIndex is -1 and quantityChange <=0
      if (quantityChange <=0) { // If trying to reduce a non-existent material, it's not an error, just no op.
          // toast({ title: "Material Not Found", description: `Cannot reduce quantity for ${materialName} as it's not in your inventory.`, variant: "destructive" });
      }
      return prevData;
    });
    return success;
  }, [toast]);

  const getMaterialQuantity = useCallback((materialName: string): number => {
    const material = gameData.playerMaterials.find(m => m.name === materialName);
    return material ? material.quantity : 0;
  }, [gameData.playerMaterials]);

  const updatePlayerOrblingBattleStats = useCallback((orblingId: number, finalHp: number, finalMp: number) => {
    setGameData(prevData => ({
      ...prevData,
      playerOrblings: prevData.playerOrblings.map(orbling =>
        orbling.id === orblingId
          ? { ...orbling, currentHp: Math.max(0, finalHp), currentMp: Math.max(0, finalMp) }
          : orbling
      ),
    }));
  }, []);


  const restAllOrblings = useCallback(() => {
    setGameData(prevData => ({
      ...prevData,
      playerOrblings: prevData.playerOrblings.map(orbling => ({
        ...orbling,
        currentHp: orbling.stats.hp, // Restore to max HP from base stats
        currentMp: orbling.stats.mp, // Restore to max MP from base stats
      })),
    }));
    toast({ title: "Party Rested", description: "All Orblings have been restored to full health and mana." });
    saveGame(); // Save after resting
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


    