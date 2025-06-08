// src/services/RecipeService.ts

export interface Recipe {
  id: string;
  name: string;
  description: string;
  requiredMaterials: { itemId: string; quantity: number }[];
  outputItem: { itemId: string; quantity: number };
  unlockedCondition?: string; // e.g., "area_cleared:forest", "level:10"
}

// Placeholder for recipe data (replace with actual data loading)
const RECIPE_DATA: Recipe[] = [
  // Example recipes
  {
    id: "basic_healing_potion",
    name: "Basic Healing Potion",
    description: "Restores a small amount of HP.",
    requiredMaterials: [{ itemId: "herb", quantity: 2 }, { itemId: "water", quantity: 1 }],
    outputItem: { itemId: "healing_potion_small", quantity: 1 },
  },
  {
    id: "craft_basic_role_core",
    name: "Craft Basic Role Core",
    description: "Crafts a basic Role Core.",
    requiredMaterials: [{ itemId: "arcane_dust", quantity: 5 }, { itemId: "common_gem", quantity: 1 }],
    outputItem: { itemId: "role_core_basic", quantity: 1 },
  },
];

export const RecipeService = {
  /**
   * Gets a specific recipe by its ID.
   * @param recipeId - The ID of the recipe.
   * @returns The Recipe object or undefined if not found.
   */
  getRecipe: (recipeId: string): Recipe | undefined => {
    return RECIPE_DATA.find(recipe => recipe.id === recipeId);
  },

  /**
   * Gets all available recipes.
   * In a real implementation, this might filter based on unlocked conditions.
   * @returns An array of all Recipe objects.
   */
  getAllRecipes: (): Recipe[] => {
    // TODO: Implement logic to filter recipes based on unlock conditions
    return RECIPE_DATA;
  },

  /**
   * Gets recipes that produce a specific item.
   * @param itemId - The ID of the output item.
   * @returns An array of recipes that produce the item.
   */
  getRecipesByOutputItem: (itemId: string): Recipe[] => {
    return RECIPE_DATA.filter(recipe => recipe.outputItem.itemId === itemId);
  },

  // TODO: Add functions for checking if a recipe is unlocked, etc.
};