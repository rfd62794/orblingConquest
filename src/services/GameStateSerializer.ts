import { PlayerOrbling } from "@/types/Orbling"; // Assuming a type for PlayerOrbling
import { PlayerMaterial } from "@/types/Inventory"; // Assuming a type for PlayerMaterial

// Define a type for the data structure that will be serialized
export interface SerializableGameState {
  orblings: PlayerOrbling[];
  materials: PlayerMaterial[];
  gold: number;
  explorationProgress: { [areaId: string]: any }; // Replace 'any' with a more specific type for exploration progress
  // Add other relevant game state data here
}

export class GameStateSerializer {
  serializeGameState(gameState: SerializableGameState): string {
    try {
      const jsonString = JSON.stringify(gameState);
      return jsonString;
    } catch (error) {
      console.error("Error serializing game state:", error);
      throw new Error("Failed to serialize game state.");
    }
  }

  deserializeGameState(jsonString: string): SerializableGameState | null {
    try {
      const gameState: SerializableGameState = JSON.parse(jsonString);
      // Optional: Add validation here to ensure the parsed data matches the expected structure
      return gameState;
    } catch (error) {
      console.error("Error deserializing game state:", error);
      // Depending on your error handling strategy, you might return null, throw an error, or return a default state
      return null;
    }
  }

  // Future improvement: Add versioning to handle changes in save data structure
  // checkVersion(gameState: any): boolean { ... }
  // migrateData(oldState: any, fromVersion: string, toVersion: string): SerializableGameState { ... }
}

// You might export an instance of the serializer if it doesn't need instance-specific state
// export const gameStateSerializer = new GameStateSerializer();