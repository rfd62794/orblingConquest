import { RecipeBook } from "./RecipeBook";
import { PlayerInventoryManager } from "./PlayerInventoryManager";
import { Recipe } from "../types/Recipe"; // Assuming a Recipe type exists
import { Material } from "../types/Material"; // Assuming a Material type exists
import { Item } from "../types/Item"; // Assuming an Item type exists

// Placeholder types if they don't exist in your project
// interface Recipe {
//   id: string;
//   result: { name: string; quantity: number };
//   materials: { name: string; quantity: number }[];
// }

// interface Material {
//   name: string;
//   quantity: number;
// }

// interface Item {
//     name: string;
//     // Add other item properties if needed
// }


export class CraftingService {
    private recipeBook: RecipeBook;
    private inventoryManager: PlayerInventoryManager;

    constructor(recipeBook: RecipeBook, inventoryManager: PlayerInventoryManager) {
        this.recipeBook = recipeBook;
        this.inventoryManager = inventoryManager;
    }

    /**
     * Attempts to craft an item based on a recipe identifier.
     * @param recipeIdentifier The ID or name of the recipe/item to craft.
     * @returns True if crafting was successful, false otherwise.
     */
    craftItem(recipeIdentifier: string): boolean {
        const recipe = this.recipeBook.getRecipeByIdOrItemName(recipeIdentifier);

        if (!recipe) {
            console.warn(`Recipe not found for identifier: ${recipeIdentifier}`);
            return false;
        }

        // Check if player has required materials
        let hasMaterials = true;
        for (const requiredMaterial of recipe.materials) {
            if (this.inventoryManager.getMaterialQuantity(requiredMaterial.name) < requiredMaterial.quantity) {
                hasMaterials = false;
                console.warn(`Not enough ${requiredMaterial.name} to craft ${recipe.result.name}`);
                // Optionally, provide feedback to the UI here (e.g., using a NotificationService)
                break;
            }
        }

        if (!hasMaterials) {
            return false;
        }

        // Consume materials
        for (const requiredMaterial of recipe.materials) {
            this.inventoryManager.updatePlayerMaterialQuantity(requiredMaterial.name, -requiredMaterial.quantity);
        }

        // Add crafted item
        // Assuming crafted items are treated similarly to materials or have a separate item structure
        // You might need to adjust this based on your PlayerInventoryManager implementation
        const craftedItem: Item = { name: recipe.result.name }; // Adjust if Item has more properties
        // Assuming updatePlayerMaterialQuantity can also handle adding items, or you have a separate method
        this.inventoryManager.updatePlayerMaterialQuantity(recipe.result.name, recipe.result.quantity); // Using materials method as a placeholder for adding any item type


        console.log(`Successfully crafted ${recipe.result.quantity} x ${recipe.result.name}`);
        // Optionally, provide success feedback to the UI here

        return true;
    }

    // Add other crafting-related methods as needed (e.g., getCraftableRecipes)
}