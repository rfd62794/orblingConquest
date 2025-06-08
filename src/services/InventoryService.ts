
// src/services/InventoryService.ts

export interface PlayerMaterial {
  name: string;
  quantity: number;
  imageHint: string;
}

let playerMaterialsStore: PlayerMaterial[] = [];
let goldStore: number = 0;

const initialPlayerMaterialsData: PlayerMaterial[] = [
  { name: "Slime Goo", quantity: 20, imageHint: "blue slime" },
  { name: "Chipped Blade Fragment", quantity: 7, imageHint: "broken sword" },
  { name: "Dented Shield Plate", quantity: 5, imageHint: "metal plate" },
  { name: "Frayed Bowstring", quantity: 4, imageHint: "old string" },
  { name: "Charged Crystal Shard", quantity: 6, imageHint: "glowing crystal" },
  { name: "Soothing Herb", quantity: 3, imageHint: "green leaf" },
  { name: "Rare Orbling Scale", quantity: 2, imageHint: "shiny scale" },
];

export const InventoryService = {
  loadInventory(materials?: PlayerMaterial[], gold?: number): void {
    playerMaterialsStore = materials ? [...materials] : [...initialPlayerMaterialsData.map(m => ({...m}))]; // Deep copy
    goldStore = gold !== undefined ? gold : 0;
  },

  getAllMaterials(): PlayerMaterial[] {
    return [...playerMaterialsStore];
  },

  getMaterialQuantity(materialName: string): number {
    const material = playerMaterialsStore.find(m => m.name === materialName);
    return material ? material.quantity : 0;
  },

  updateMaterialQuantity(materialName: string, quantityChange: number, imageHint: string = "unknown item"): boolean {
    const materialIndex = playerMaterialsStore.findIndex(m => m.name === materialName);

    if (materialIndex === -1) {
      if (quantityChange > 0) {
        playerMaterialsStore.push({ name: materialName, quantity: quantityChange, imageHint });
        return true;
      }
      return false; // Cannot remove material that doesn't exist
    }

    const currentQuantity = playerMaterialsStore[materialIndex].quantity;
    const newQuantity = currentQuantity + quantityChange;

    if (newQuantity < 0) {
      return false; // Not enough materials
    }

    playerMaterialsStore[materialIndex].quantity = newQuantity;
    // Optionally remove if quantity is 0:
    // if (newQuantity === 0 && quantityChange < 0) {
    //   playerMaterialsStore.splice(materialIndex, 1);
    // }
    return true;
  },

  getGold(): number {
    return goldStore;
  },

  addGold(amount: number): void {
    if (amount > 0) {
      goldStore += amount;
    }
  },

  removeGold(amount: number): boolean {
    if (amount > 0 && goldStore >= amount) {
      goldStore -= amount;
      return true;
    }
    return false;
  },
};

// Initialize with default data
InventoryService.loadInventory();
