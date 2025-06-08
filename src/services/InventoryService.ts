
// src/services/InventoryService.ts

// Define a simple Item type (adjust as needed)
interface Item {
  id: string;
  name: string;
  description?: string;
  // Add other item properties like type, stackable, etc.
}

/**
 * Represents a material item in the inventory.
 */
export interface PlayerMaterial {
 name: string;
 quantity: number;
 imageHint: string; // Added imageHint based on CraftingPage usage
 // Add other material properties as needed
}

/**
 * Service responsible for managing the player's inventory and currency.
 */
export const InventoryService = {
  // Internal state properties using standard object literal syntax
  inventory: new Map<string, number>(),
  playerMaterials: [] as PlayerMaterial[],
  gold: 0,

  /**
   * Gets the current quantity of an item in the inventory.
   * @param itemId The ID of the non-material item.
   * @returns The quantity of the item, or 0 if not found.
   */
  getItemQuantity(itemId: string): number {
    return this.inventory.get(itemId) || 0;
  },

  /**
   * Adds a specified quantity of an item to the inventory.
   * @param itemId The ID of the non-material item to add.
   * @param quantity The amount to add.
   */
  addItem(itemId: string, quantity: number): void {
    if (quantity <= 0) return;
    const currentQuantity = this.getItemQuantity(itemId);
    this.inventory.set(itemId, currentQuantity + quantity);
    // console.log(`Added ${quantity} of ${itemId} to inventory.`);
    // TODO: Implement persistent storage update
  },

  /**
   * Removes a specified quantity of an item from the inventory.
   * @param itemId The ID of the non-material item to remove.
   * @param quantity The amount to remove.
   * @returns True if items were successfully removed, false otherwise.
   */
  removeItem(itemId: string, quantity: number): boolean {
    if (quantity <= 0) return false;
    const currentQuantity = this.getItemQuantity(itemId);
    if (currentQuantity < quantity) {
      // console.warn(`Attempted to remove ${quantity} of ${itemId}, but only ${currentQuantity} available.`);
      return false;
    }
    this.inventory.set(itemId, currentQuantity - quantity);
    // console.log(`Removed ${quantity} of ${itemId} from inventory.`);
    // TODO: Implement persistent storage update
    return true;
  },

  /**
   * Gets the current amount of gold the player has.
   * @returns The current gold amount.
   */
  getGold(): number {
    return this.gold;
  },

  /**
   * Adds a specified amount of gold to the player's currency.
   * @param amount The amount of gold to add.
   */
  addGold(amount: number): void {
    if (amount <= 0) return;
    this.gold += amount;
    // console.log(`Added ${amount} gold. Total gold: ${this.gold}`);
    // TODO: Implement persistent storage update
  },

  /**
   * Removes a specified amount of gold from the player's currency.
   * @param amount The amount of gold to remove.
   * @returns True if gold was successfully removed, false otherwise.
   */
  removeGold(amount: number): boolean {
    if (amount <= 0) return false;
    if (this.gold < amount) {
      // console.warn(`Attempted to remove ${amount} gold, but only ${this.gold} available.`);
      return false;
    }
    this.gold -= amount;
    // console.log(`Removed ${amount} gold. Total gold: ${this.gold}`);
    // TODO: Implement persistent storage update
    return true;
  },

  /**
   * Updates the quantity of a material item in the inventory.
   * Adds the material if it doesn't exist.
   * @param materialName The name of the material.
   * @param quantityChange The amount to add or remove.
   * @param imageHint Optional image hint for new materials.
   * @returns True if the quantity was updated successfully, false otherwise (e.g., not enough materials).
   */
  async updateMaterialQuantity(materialName: string, quantityChange: number, imageHint: string = "unknown item"): Promise<boolean> {
    const materialIndex = this.playerMaterials.findIndex(m => m.name === materialName);

    if (materialIndex === -1) {
      if (quantityChange > 0) {
        this.playerMaterials.push({ name: materialName, quantity: quantityChange, imageHint });
        // console.log(`Added ${quantityChange} of new material ${materialName}.`);
        return true;
      } else {
        // console.warn(`Attempted to remove ${materialName}, but not in inventory.`);
        return false;
      }
    } else {
      const currentQuantity = this.playerMaterials[materialIndex].quantity;
      const newQuantity = currentQuantity + quantityChange;

      if (newQuantity < 0) {
        // console.warn(`Attempted to change quantity of ${materialName} by ${quantityChange}, but only ${currentQuantity} available.`);
        return false; 
      }

      this.playerMaterials[materialIndex].quantity = newQuantity;
      if (newQuantity === 0 && quantityChange < 0) { // Optionally remove material if quantity becomes zero
        // this.playerMaterials.splice(materialIndex, 1);
        // console.log(`Removed material ${materialName} as quantity reached zero.`);
      } else {
        // console.log(`Updated quantity of ${materialName} by ${quantityChange}. New quantity: ${newQuantity}`);
      }
      return true;
    }
  },

  /**
   * Gets the current quantity of a material item by name.
   * @param materialName The name of the material.
   * @returns The quantity of the material, or 0 if not found.
   */
  getMaterialQuantity(materialName: string): number {
    const material = this.playerMaterials.find(m => m.name === materialName);
    return material ? material.quantity : 0;
  },

  /**
   * Loads materials into the inventory, replacing existing ones.
   * @param materials The array of PlayerMaterial objects to load.
   */
  loadMaterials(materials: PlayerMaterial[]): void {
    this.playerMaterials = [...materials]; // Replace current materials with loaded ones
    // console.log("Materials loaded into InventoryService.");
  },

  /**
   * Retrieves all materials from the inventory.
   * @returns A copy of the playerMaterials array.
   */
  getAllMaterials(): PlayerMaterial[] {
    return [...this.playerMaterials]; // Return a copy
  },
};
