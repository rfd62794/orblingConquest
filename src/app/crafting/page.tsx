import Image from "next/image";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icons } from "@/components/icons";
import { ScrollArea } from "@/components/ui/scroll-area";

// Placeholder Data
const craftableRoleCores = [
  { id: "rc_attacker_1", name: "Basic Striker Core", description: "Enhances attack power slightly.", materials: [{ name: "Shard of Aggression", quantity: 5 }, { name: "Common Orbling Essence", quantity: 3 }] },
  { id: "rc_defender_1", name: "Basic Guardian Core", description: "Boosts defensive capabilities.", materials: [{ name: "Fragment of Resilience", quantity: 5 }, { name: "Common Orbling Essence", quantity: 3 }] },
  { id: "rc_support_1", name: "Basic Mender Core", description: "Improves support skill effectiveness.", materials: [{ name: "Spark of Empathy", quantity: 5 }, { name: "Common Orbling Essence", quantity: 3 }] },
];

const playerMaterials = [
  { name: "Shard of Aggression", quantity: 12, imageHint: "red crystal" },
  { name: "Fragment of Resilience", quantity: 8, imageHint: "blue stone" },
  { name: "Spark of Empathy", quantity: 15, imageHint: "green orb" },
  { name: "Common Orbling Essence", quantity: 20, imageHint: "glowing goo" },
  { name: "Rare Orbling Scale", quantity: 2, imageHint: "shiny scale" },
];

export default function CraftingPage() {
  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="Forge & Workshop"
        description="Craft powerful Role Cores for your Orblings using materials dropped by enemies."
      />

      <div className="grid lg:grid-cols-3 gap-8">
        {/* Crafting Interface */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="font-headline flex items-center gap-2">
              <Icons.Crafting className="h-6 w-6 text-primary" /> Craft Role Core
            </CardTitle>
            <CardDescription>Select a Role Core to craft and see the required materials.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <Label htmlFor="roleCoreSelect" className="text-base font-semibold">Role Core Blueprint</Label>
              <Select>
                <SelectTrigger id="roleCoreSelect" className="mt-1">
                  <SelectValue placeholder="Choose a Role Core..." />
                </SelectTrigger>
                <SelectContent>
                  {craftableRoleCores.map(core => (
                    <SelectItem key={core.id} value={core.id}>{core.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Placeholder for selected core details and materials */}
            <Card className="bg-muted/30">
              <CardHeader>
                <CardTitle className="font-headline text-xl">Basic Striker Core (Example)</CardTitle>
                <CardDescription>Enhances attack power slightly.</CardDescription>
              </CardHeader>
              <CardContent>
                <h4 className="font-semibold mb-2">Required Materials:</h4>
                <ul className="space-y-2">
                  {craftableRoleCores[0].materials.map(mat => (
                    <li key={mat.name} className="flex justify-between items-center text-sm">
                      <span>{mat.name}</span>
                      <span className="font-mono text-muted-foreground">x {mat.quantity} (You have: {playerMaterials.find(pMat => pMat.name === mat.name)?.quantity || 0})</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            
            <Button className="w-full font-headline text-lg py-6" size="lg">
              <Icons.Crafting className="mr-2 h-5 w-5" /> Craft Item
            </Button>
            <p className="text-xs text-center text-muted-foreground">
              Crafting success rates and critical crafts coming soon!
            </p>
          </CardContent>
        </Card>

        {/* Player Inventory / Materials */}
        <Card>
          <CardHeader>
            <CardTitle className="font-headline">Your Materials</CardTitle>
            <CardDescription>Materials gathered from your adventures.</CardDescription>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[300px] pr-4">
              <ul className="space-y-3">
                {playerMaterials.map(mat => (
                  <li key={mat.name} className="flex items-center space-x-3 p-2 bg-background rounded-md shadow-sm">
                    <Image src={`https://placehold.co/40x40.png`} alt={mat.name} width={40} height={40} className="rounded" data-ai-hint={mat.imageHint} />
                    <div>
                      <p className="font-semibold text-sm">{mat.name}</p>
                      <p className="text-xs text-muted-foreground">Quantity: {mat.quantity}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>

      <section className="mt-12">
        <h3 className="font-headline text-2xl font-semibold mb-4 text-center md:text-left">Economy & Item Drops</h3>
        <p className="text-muted-foreground bg-card p-6 rounded-lg shadow">
          The in-game economy will revolve around materials dropped by various enemy Orblings. Rarer enemies will drop rarer materials, necessary for crafting high-tier Role Cores and other equipment. There might be a trading system or a marketplace in future updates.
        </p>
      </section>
    </div>
  );
}
