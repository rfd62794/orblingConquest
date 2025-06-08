import Image from "next/image";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Icons } from "@/components/icons";
import { Separator } from "@/components/ui/separator";

export default function BattlePage() {
  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="Battle Arena"
        description="Prepare for tactical 3v3 turn-based combat. Assemble your party and test your strategies!"
      />

      <div className="grid md:grid-cols-3 gap-8">
        {/* Placeholder for Player Party */}
        <Card className="col-span-1 md:col-span-1">
          <CardHeader>
            <CardTitle className="font-headline flex items-center gap-2">
              <Icons.Orblings className="h-6 w-6 text-primary" /> Your Party
            </CardTitle>
            <CardDescription>Your currently selected Orblings for battle.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center space-x-3 p-3 bg-muted/50 rounded-lg">
                <Image src={`https://placehold.co/64x64.png`} alt={`Orbling ${i} Placeholder`} width={64} height={64} className="rounded-md" data-ai-hint="monster sprite" />
                <div>
                  <p className="font-semibold">Orbling Name {i}</p>
                  <p className="text-sm text-muted-foreground">Role: Attacker</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Placeholder for Battle Arena View */}
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="font-headline flex items-center gap-2">
                <Icons.Battle className="h-6 w-6 text-destructive" /> Combat Zone
            </CardTitle>
            <CardDescription>The heat of the battle unfolds here.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="aspect-video bg-background border-2 border-dashed border-border rounded-lg flex items-center justify-center p-8">
              <Image src="https://placehold.co/800x450.png" alt="Battle Arena Placeholder" width={800} height={450} className="rounded-md object-contain" data-ai-hint="battle arena" />
            </div>
            <Separator className="my-6" />
            <p className="text-center text-muted-foreground">
              Battle interface and enemy Orblings will be displayed here.
              Imagine epic clashes and strategic moves!
            </p>
          </CardContent>
        </Card>
      </div>

      <section className="mt-12">
        <h3 className="font-headline text-2xl font-semibold mb-4 text-center md:text-left">Future Battle Features</h3>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground bg-card p-6 rounded-lg shadow">
          <li>Turn-based action queue</li>
          <li>Skill selection and execution</li>
          <li>Elemental strengths and weaknesses</li>
          <li>Status effects and buffs/debuffs</li>
          <li>Enemy Orbling AI</li>
          <li>Victory/Defeat screens and rewards</li>
        </ul>
      </section>
    </div>
  );
}
