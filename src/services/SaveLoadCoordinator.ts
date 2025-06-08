// src/services/SaveLoadCoordinator.ts

import { GameStateSerializer } from './GameStateSerializer';
import { StorageAdapter } from './StorageAdapter';
import { OrblingDataRepository } from './OrblingDataRepository';
import { PlayerInventoryManager } from './PlayerInventoryManager';
import { ExplorationStateTracker } from './ExplorationStateTracker';
// Import other services that hold savable state as needed

export class SaveLoadCoordinator {
  private serializer: GameStateSerializer;
  private storageAdapter: StorageAdapter;
  private orblingDataRepository: OrblingDataRepository;
  private playerInventoryManager: PlayerInventoryManager;
  private explorationStateTracker: ExplorationStateTracker;
  // Add other service instances here

  constructor(
    serializer: GameStateSerializer,
    storageAdapter: StorageAdapter,
    orblingDataRepository: OrblingDataRepository,
    playerInventoryManager: PlayerInventoryManager,
    explorationStateTracker: ExplorationStateTracker
    // Add other service parameters here
  ) {
    this.serializer = serializer;
    this.storageAdapter = storageAdapter;
    this.orblingDataRepository = orblingDataRepository;
    this.playerInventoryManager = playerInventoryManager;
    this.explorationStateTracker = explorationStateTracker;
    // Assign other service instances here
  }

  private collectGameState(): any {
    // This method will collect the savable state from all relevant services
    const gameState = {
      orblings: this.orblingDataRepository.getAllOrblings(), // Example
      inventory: this.playerInventoryManager.getAllItems(), // Example
      gold: this.playerInventoryManager.getGold(), // Example
      exploration: this.explorationStateTracker.getAllAreaProgress(), // Example
      // Collect state from other services
    };
    return gameState;
  }

  private applyGameState(state: any): void {
    // This method will apply the loaded state to all relevant services
    this.orblingDataRepository.setAllOrblings(state.orblings); // Example
    this.playerInventoryManager.setAllItems(state.inventory); // Example
    this.playerInventoryManager.setGold(state.gold); // Example
    this.explorationStateTracker.setAllAreaProgress(state.exploration); // Example
    // Apply state to other services
  }

  saveGame(key: string = 'gameState'): void {
    try {
      const gameState = this.collectGameState();
      const serializedState = this.serializer.serializeGameState(gameState);
      this.storageAdapter.save(key, serializedState);
      console.log('Game saved successfully!');
    } catch (error) {
      console.error('Failed to save game:', error);
      // Implement user feedback (e.g., toast notification)
    }
  }

  loadGame(key: string = 'gameState'): boolean {
    try {
      const serializedState = this.storageAdapter.load(key);
      if (serializedState) {
        const gameState = this.serializer.deserializeGameState(serializedState);
        this.applyGameState(gameState);
        console.log('Game loaded successfully!');
        return true;
      } else {
        console.log('No saved game found.');
        // Handle no save data (e.g., load initial state)
        return false;
      }
    } catch (error) {
      console.error('Failed to load game:', error);
      // Implement user feedback (e.g., toast notification)
      // Potentially load initial state or show error to user
      return false;
    }
  }

  clearGame(key: string = 'gameState'): void {
    try {
      this.storageAdapter.clear(key);
      console.log('Game data cleared!');
      // Optionally reset all service states to initial values
    } catch (error) {
      console.error('Failed to clear game data:', error);
      // Implement user feedback
    }
  }
}