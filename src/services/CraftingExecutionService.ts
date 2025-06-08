// src/services/CraftingExecutionService.ts

import { RecipeService } from "./RecipeService";
import { InventoryService } from "./InventoryService";

/**
 * Service responsible for executing crafting recipes.
 */
export class CraftingExecutionService {
  private recipeService: RecipeService;
  private inventoryService: InventoryService;

  constructor() {
    this.recipeService = new RecipeService();
    this.inventoryService = new InventoryService();
  }

  /**
   * Attempts to craft an item based on the provided recipe ID.
   * @param recipeId The ID of the recipe to craft.
   * @returns True if crafting was successful, false otherwise.
   */
  craftItem(recipeId: string): boolean {
    const recipe = this.recipeService.getRecipe(recipeId);

    if (!recipe) {
      console.error(`Crafting failed: Recipe with ID ${recipeId} not found.`);
      return false;
    }

    // Placeholder: Check if player has materials
    let hasMaterials = true;
    // for (const material of recipe.materials) {
    //   if (this.inventoryService.getItemQuantity(material.itemId) < material.quantity) {
    //     hasMaterials = false;
    //     break;
    //   }
    // }

    if (!hasMaterials) {
      console.log(`Crafting failed: Not enough materials for ${recipe.outputItem.itemId}.`);
      // TODO: Add feedback to player (e.g., via a NotificationService)
      return false;
    }

    // Placeholder: Consume materials
    // for (const material of recipe.materials) {
    //   this.inventoryService.removeItem(material.itemId, material.quantity);
    // }

    // Placeholder: Add crafted item
    // this.inventoryService.addItem(recipe.outputItem.itemId, recipe.outputItem.quantity);

    console.log(`Successfully crafted ${recipe.outputItem.quantity} x ${recipe.outputItem.itemId}.`);
    // TODO: Add feedback to player

    return true;
  }

  // TODO: Add functions for other crafting-related actions if needed
}