// src/services/SerializationService.ts

/**
 * Service responsible for serializing and deserializing game data.
 */
export const SerializationService = {
  /**
   * Serializes a JavaScript object into a JSON string.
   * @param data The object to serialize.
   * @returns A JSON string representation of the data.
   * @throws Error if serialization fails.
   */
  serialize(data: any): string {
    try {
      return JSON.stringify(data);
    } catch (error) {
      console.error("Serialization failed:", error);
      throw new Error("Failed to serialize game data.");
    }
  },

  /**
   * Deserializes a JSON string back into a JavaScript object.
   * @param dataString The JSON string to deserialize.
   * @returns The deserialized JavaScript object.
   * @throws Error if deserialization fails.
   */
  deserialize(dataString: string): any {
    try {
      return JSON.parse(dataString);
    } catch (error) {
      console.error("Deserialization failed:", error);
      throw new Error("Failed to deserialize game data.");
    }
  },
};