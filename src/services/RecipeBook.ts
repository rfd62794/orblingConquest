import { PlayerMaterial } from "@/contexts/GameDataContext"; // Assuming PlayerMaterial type is here
// You might need to define a more generic Item type if needed
type CraftedItem = {
  name: string;
  quantity: number;
};

interface Recipe {
  id: string; // Unique identifier for the recipe
  name: string; // Display name of the recipe
  requiredMaterials: { name: string; quantity: number }[];
  result: CraftedItem;
  // Potentially add unlock conditions later
}

const predefinedRecipes: Recipe[] = [
  {
    id: "basic_role_core",
    name: "Basic Role Core",
    requiredMaterials: [
      { name: "Slime Goo", quantity: 5 },
      { name: "Chipped Blade Fragment", quantity: 2 },
    ],
    result: { name: "Basic Core", quantity: 1 },
  },
  {
    id: "knight_core",
    name: "Knight Core Recipe",
    requiredMaterials: [
      { name: "Dented Shield Plate", quantity: 3 },
      { name: "Basic Core", quantity: 1 },
      { name: "Slime Goo", quantity: 3 },
    ],
    result: { name: "Knight Core", quantity: 1 },
  },
  // Add more recipes here
];

class RecipeBook {
  private recipes: Recipe[] = predefinedRecipes;

  /**
   * Retrieves a recipe by its unique ID.
   * @param id The ID of the recipe.
   * @returns The Recipe object or undefined if not found.
   */
  getRecipeById(id: string): Recipe | undefined {
    return this.recipes.find(recipe => recipe.id === id);
  }

  /**
   * Retrieves a recipe by the name of the item it crafts.
   * Returns the first recipe found that crafts this item.
   * @param itemName The name of the item crafted by the recipe.
   * @returns The Recipe object or undefined if not found.
   */
  getRecipeByCraftedItem(itemName: string): Recipe | undefined {
    return this.recipes.find(recipe => recipe.result.name === itemName);
  }

  /**
   * Retrieves all available recipes.
   * @returns An array of all Recipe objects.
   */
  getAllRecipes(): Recipe[] {
    return [...this.recipes]; // Return a copy to prevent external modification
  }

  // Future expansion: methods to add/remove recipes dynamically
}

export const recipeBookService = new RecipeBook();