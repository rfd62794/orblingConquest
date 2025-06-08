
"use client";

import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icons } from "@/components/icons";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useState } from "react";
import { ConditionalImage } from "@/components/ui/conditional-image";
import { useGameData } from "@/contexts/GameDataContext"; // Import useGameData
import { useToast } from "@/hooks/use-toast";


// GDD Aligned Craftable Role Cores (Static Data)
const craftableRoleCores = [
  {
    id: "knight_core", name: "Knight Core",
    description: "The Knight Core. Focuses on absorbing damage and protecting the team. Modifies stats for high HP/DEF.",
    materials: [
      { name: "Dented Shield Plate", quantity: 3, imageHint: "metal plate" },
      { name: "Slime Goo", quantity: 5, imageHint: "blue slime" }
    ],
    roleProvided: "Knight",
  },
  {
    id: "warrior_core", name: "Warrior Core",
    description: "The Warrior Core. Specializes in dealing high physical damage. Modifies stats for high ATK.",
    materials: [
      { name: "Chipped Blade Fragment", quantity: 3, imageHint: "broken sword" },
      { name: "Slime Goo", quantity: 5, imageHint: "blue slime" }
    ],
    roleProvided: "Warrior",
  },
  {
    id: "archer_core", name: "Archer Core",
    description: "The Archer Core. Excels at multi-hit physical attacks and high speed. Modifies stats for high SPD.",
    materials: [
      { name: "Frayed Bowstring", quantity: 3, imageHint: "old string" },
      { name: "Slime Goo", quantity: 5, imageHint: "blue slime" }
    ],
    roleProvided: "Archer",
  },
  {
    id: "mage_core", name: "Mage Core",
    description: "The Mage Core. Unleashes powerful magical attacks. Modifies stats for high MATK/MP.",
    materials: [
      { name: "Charged Crystal Shard", quantity: 3, imageHint: "glowing crystal" },
      { name: "Slime Goo", quantity: 5, imageHint: "blue slime" }
    ],
    roleProvided: "Mage",
  },
  {
    id: "cleric_core", name: "Cleric Core",
    description: "The Cleric Core. Provides healing and support to the party. Modifies stats for high MP/MDEF.",
    materials: [
      { name: "Soothing Herb", quantity: 3, imageHint: "green leaf" },
      { name: "Slime Goo", quantity: 5, imageHint: "blue slime" }
    ],
    roleProvided: "Cleric",
  },
];


export default function CraftingPage() {
  const { gameData, updatePlayerMaterialQuantity, getMaterialQuantity, isGameLoaded, saveGame } = useGameData(); // Use game context
  const { playerMaterials } = gameData;
  const { toast } = useToast();
  const [selectedCoreId, setSelectedCoreId] = useState<string | undefined>(craftableRoleCores[0]?.id);

  const selectedCore = craftableRoleCores.find(core => core.id === selectedCoreId);

  const handleCoreSelectionChange = (coreId: string) => {
    setSelectedCoreId(coreId);
  };

  const canCraftSelectedCore = () => {
    if (!selectedCore) return false;
    return selectedCore.materials.every(mat => getMaterialQuantity(mat.name) >= mat.quantity);
  };

  const handleCraftItem = () => {
    if (!selectedCore) {
      toast({
        title: "No Item Selected",
        description: "Please select a core to craft.",
        variant: "destructive",
      });
      return;
    }
    if (!canCraftSelectedCore()) {
      toast({
        title: "Cannot Craft",
        description: "You don't have enough materials for the selected core.",
        variant: "destructive",
      });
      return;
    }

    // Consume materials
    let allMaterialsSuccessfullyConsumed = true;
    for (const mat of selectedCore.materials) {
      if (!updatePlayerMaterialQuantity(mat.name, -mat.quantity)) {
        allMaterialsSuccessfullyConsumed = false;
        // updatePlayerMaterialQuantity already shows a specific toast if it fails due to insufficient quantity.
        // No need for a console.error or an additional generic toast here for that case.
        // Rollback logic for previously consumed materials in this attempt would go here if implemented.
        break; 
      }
    }

    if (allMaterialsSuccessfullyConsumed) {
      // TODO: Add the crafted Role Core to player's inventory (not implemented yet)
      toast({
        title: "Item Crafted!",
        description: `${selectedCore.name} has been successfully crafted. (Inventory not yet implemented)`,
      });
      saveGame(); // Save game state after successful craft
    } else {
      // If !allMaterialsSuccessfullyConsumed, it means updatePlayerMaterialQuantity failed for one of the materials
      // and would have already shown a specific "Not enough [material]" toast.
      // No need for an additional generic "Crafting Failed" toast here.
      // If a rollback mechanism was implemented and failed, that might warrant a different toast.
    }
  };

  if (!isGameLoaded) {
    return <div className="container mx-auto p-8 text-center">Loading crafting data...</div>;
  }

  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="Role Core Forge"
        description="Craft powerful Role Cores for your Orblings. Recipes are unlocked as Orblings level up in precursor roles. Materials are primarily dropped by enemy Orblings of the same role."
      />

      <div className="grid lg:grid-cols-3 gap-8">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="font-headline flex items-center gap-2">
              <Icons.Crafting className="h-6 w-6 text-primary" /> Craft Role Core
            </CardTitle>
            <CardDescription>Select a Role Core blueprint. Key materials for a specific Role Core are dropped by enemy Orblings of that same role.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <Label htmlFor="roleCoreSelect" className="text-base font-semibold">Role Core Blueprint</Label>
              <Select
                defaultValue={selectedCore?.id}
                onValueChange={handleCoreSelectionChange}
              >
                <SelectTrigger id="roleCoreSelect" className="mt-1">
                  <SelectValue placeholder="Choose a Role Core..." />
                </SelectTrigger>
                <SelectContent>
                  {craftableRoleCores.map(core => (
                    <SelectItem key={core.id} value={core.id}>{core.name} ({core.roleProvided})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedCore && (
              <Card className="bg-muted/30">
                <CardHeader>
                  <CardTitle className="font-headline text-xl">{selectedCore.name}</CardTitle>
                  <CardDescription>{selectedCore.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <h4 className="font-semibold mb-2">Required Materials:</h4>
                  <ul className="space-y-2">
                    {selectedCore.materials.map(mat => (
                      <li key={mat.name} className="flex justify-between items-center text-sm">
                        <span className="flex items-center">
                           <ConditionalImage
                            src={`https://placehold.co/20x20.png`} // Placeholder, actual image logic may vary
                            alt={mat.name}
                            width={20}
                            height={20}
                            className="rounded-sm mr-2"
                            data-ai-hint={mat.imageHint} />
                          {mat.name}
                        </span>
                        <span className={`font-mono ${getMaterialQuantity(mat.name) < mat.quantity ? 'text-destructive' : 'text-muted-foreground'}`}>
                          x {mat.quantity} (You have: {getMaterialQuantity(mat.name)})
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            <Button
              className="w-full font-headline text-lg py-6"
              size="lg"
              disabled={!selectedCore || !canCraftSelectedCore()}
              onClick={handleCraftItem}
            >
              <Icons.Crafting className="mr-2 h-5 w-5" /> Craft {selectedCore?.name || "Item"}
            </Button>
            <p className="text-xs text-center text-muted-foreground">
              Crafted items are not yet added to an inventory. Gold cost for synthesis fees will be added later.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-headline">Your Materials</CardTitle>
            <CardDescription>Materials gathered from your adventures and enemy drops.</CardDescription>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[300px] pr-4">
            {playerMaterials.length > 0 ? (
              <ul className="space-y-3">
                {playerMaterials.map(mat => (
                  <li key={mat.name} className="flex items-center space-x-3 p-2 bg-background rounded-md shadow-sm">
                    <ConditionalImage
                        src={`https://placehold.co/40x40.png`} // Placeholder
                        alt={mat.name}
                        width={40}
                        height={40}
                        className="rounded"
                        data-ai-hint={mat.imageHint}
                    />
                    <div>
                      <p className="font-semibold text-sm">{mat.name}</p>
                      <p className="text-xs text-muted-foreground">Quantity: {mat.quantity}</p>
                    </div>
                  </li>
                ))}
              </ul>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-4">No materials found.</p>
              )}
            </ScrollArea>
          </CardContent>
        </Card>
      </div>

      <section className="mt-12">
        <h3 className="font-headline text-2xl font-semibold mb-4 text-center md:text-left">Crafting & Economy Notes</h3>
        <p className="text-muted-foreground bg-card p-6 rounded-lg shadow">
          As per the GDD, the economy revolves around materials for Role Cores dropped by enemy Orblings of the corresponding role. Gold, earned from battles, will be used for Synthesis fees and buying basic consumables.
        </p>
      </section>
    </div>
  );
}
