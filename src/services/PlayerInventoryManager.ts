// src/services/PlayerInventoryManager.ts

import { PlayerMaterial, PlayerItem } from '../types/Inventory'; // Assuming you have these types defined

interface InventoryState {
    materials: PlayerMaterial[];
    items: PlayerItem[];
    gold: number;
}

class PlayerInventoryManager {
    private inventory: InventoryState = {
        materials: [],
        items: [],
        gold: 0,
    };

    constructor(initialState?: InventoryState) {
        if (initialState) {
            this.inventory = initialState;
        }
    }

    // Materials
    addMaterial(name: string, quantity: number): void {
        const existingMaterial = this.inventory.materials.find(m => m.name === name);
        if (existingMaterial) {
            existingMaterial.quantity += quantity;
        } else {
            this.inventory.materials.push({ name, quantity });
        }
    }

    removeMaterial(name: string, quantity: number): boolean {
        const existingMaterialIndex = this.inventory.materials.findIndex(m => m.name === name);
        if (existingMaterialIndex === -1) {
            return false; // Material not found
        }

        const existingMaterial = this.inventory.materials[existingMaterialIndex];
        if (existingMaterial.quantity < quantity) {
            return false; // Not enough quantity
        }

        existingMaterial.quantity -= quantity;
        if (existingMaterial.quantity === 0) {
            this.inventory.materials.splice(existingMaterialIndex, 1);
        }
        return true;
    }

    getMaterialQuantity(name: string): number {
        const material = this.inventory.materials.find(m => m.name === name);
        return material ? material.quantity : 0;
    }

    hasMaterials(materials: { name: string; quantity: number }[]): boolean {
        for (const requiredMaterial of materials) {
            if (this.getMaterialQuantity(requiredMaterial.name) < requiredMaterial.quantity) {
                return false;
            }
        }
        return true;
    }

    // Items (assuming items are distinct from materials but managed similarly)
    addItem(name: string, quantity: number): void {
        const existingItem = this.inventory.items.find(item => item.name === name);
        if (existingItem) {
            existingItem.quantity += quantity;
        } else {
            this.inventory.items.push({ name, quantity });
        }
    }

    removeItem(name: string, quantity: number): boolean {
        const existingItemIndex = this.inventory.items.findIndex(item => item.name === name);
        if (existingItemIndex === -1) {
            return false; // Item not found
        }

        const existingItem = this.inventory.items[existingItemIndex];
        if (existingItem.quantity < quantity) {
            return false; // Not enough quantity
        }

        existingItem.quantity -= quantity;
        if (existingItem.quantity === 0) {
            this.inventory.items.splice(existingItemIndex, 1);
        }
        return true;
    }

    getItemQuantity(name: string): number {
        const item = this.inventory.items.find(item => item.name === name);
        return item ? item.quantity : 0;
    }

    hasItems(items: { name: string; quantity: number }[]): boolean {
        for (const requiredItem of items) {
            if (this.getItemQuantity(requiredItem.name) < requiredItem.quantity) {
                return false;
            }
        }
        return true;
    }

    // Gold
    addGold(amount: number): void {
        this.inventory.gold += amount;
    }

    removeGold(amount: number): boolean {
        if (this.inventory.gold < amount) {
            return false; // Not enough gold
        }
        this.inventory.gold -= amount;
        return true;
    }

    getGold(): number {
        return this.inventory.gold;
    }

    hasGold(amount: number): boolean {
        return this.inventory.gold >= amount;
    }

    // Combined check for crafting/costs
    canAfford(cost: { materials?: { name: string; quantity: number }[]; items?: { name: string; quantity: number }[]; gold?: number }): boolean {
        if (cost.materials && !this.hasMaterials(cost.materials)) {
            return false;
        }
        if (cost.items && !this.hasItems(cost.items)) {
            return false;
        }
        if (cost.gold && !this.hasGold(cost.gold)) {
            return false;
        }
        return true;
    }

    // Get current state (useful for saving)
    getState(): InventoryState {
        return JSON.parse(JSON.stringify(this.inventory)); // Return a deep copy
    }
}

export const playerInventoryManager = new PlayerInventoryManager(); // Export a singleton instance