
"use client";

import React, { useState, useEffect } from "react"; // Removed useRef as it's not used directly here anymore
import Link from "next/link";
import { useRouter } from "next/navigation"; // Import useRouter
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Icons } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { useBattleLogic } from "@/hooks/useBattleLogic";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Terminal, Award, Star, Zap, MapPin } from "lucide-react";


export default function ExplorePage() {
  const { gameData, isGameLoaded } = useGameData();
  const { currentAreaWins, playerOrblings: contextPlayerOrblings } = gameData; // playerOrblings used for checks
  const { toast } = useToast();
  const router = useRouter();

  // useBattleLogic is still needed here to initialize the battle state in Zustand
  const { initializeBattle, battleOutcome, gameOver } = useBattleLogic();

  const [postBattleMessage, setPostBattleMessage] = useState<string | React.ReactNode | null>(null);

  // Determine active party from GameDataContext for pre-battle checks
  const activePartyFromContext = contextPlayerOrblings.filter(o => o.isActivePartyMember);
  const isTeamWiped = activePartyFromContext.length > 0 && activePartyFromContext.every(o => o.currentHp <= 0);
  const hasAnyHealthyOrblingInActiveParty = activePartyFromContext.some(o => o.currentHp > 0);

  const handleStartExploring = () => {
    if (!isGameLoaded) {
      toast({ title: "Game Not Ready", description: "Game data is still loading. Please wait a moment.", variant: "destructive" });
      return;
    }
    if (isTeamWiped) {
      toast({ title: "Party Defeated", description: "Your active Orblings are all defeated. Rest them at the Sanctuary.", variant: "destructive" });
      return;
    }
    if (activePartyFromContext.length === 0) {
      toast({ title: "No Active Party", description: "Please select an active party in the Orbling Sanctuary.", variant: "destructive" });
      return;
    }
    if (!hasAnyHealthyOrblingInActiveParty) {
      toast({ title: "Party Exhausted", description: "All active Orblings have 0 HP. Rest them before exploring.", variant: "destructive" });
      return;
    }

    setPostBattleMessage(null); // Clear previous battle messages
    const battleInitializedSuccessfully = initializeBattle();

    if (battleInitializedSuccessfully) {
      // Instead of setting isActivelyExploring, navigate to the battle page
      router.push('/battle');
    } else {
      toast({ title: "Exploration Failed", description: "Could not start exploration. Ensure party is healthy and selected.", variant: "destructive" });
    }
  };

  useEffect(() => {
    console.log("[ExplorePage] Outcome Effect Triggered. gameOver:", gameOver, "battleOutcome:", JSON.stringify(battleOutcome));
    if (gameOver) {
      if (gameOver === "player_win" && battleOutcome) {
        console.log("[ExplorePage] Player win outcome detected:", JSON.stringify(battleOutcome));
        let outcomeMessages: React.ReactNode[] = [];
        outcomeMessages.push(
          <div key="rewards-header" className="flex items-center gap-2 mb-2">
            <Award className="h-5 w-5 text-yellow-500" />
            <span className="font-semibold">Battle Cleared! Rewards:</span>
          </div>
        );
        outcomeMessages.push(
          <p key="xp-rp" className="text-sm">
            Total XP Gained: <strong className="text-green-500">{battleOutcome.totalXpAwarded}</strong> |
            Total RP Gained: <strong className="text-blue-500">{battleOutcome.totalRpAwarded}</strong>
          </p>
        );
        if (battleOutcome.individualResults && battleOutcome.individualResults.length > 0) {
          battleOutcome.individualResults.forEach((res, index) => {
            if (res.didLevelUp) {
              outcomeMessages.push(
                <p key={`levelup-${res.id}-${index}`} className="text-sm mt-1 flex items-center gap-1">
                  <Star className="h-4 w-4 text-yellow-400" />
                  <strong>{res.name}</strong> grew from Lvl {res.oldLevel} to <strong>Lvl {res.newLevel}!</strong> (XP: +{res.xpGained}, RP: +{res.rpGained})
                </p>
              );
            } else {
               outcomeMessages.push(
                <p key={`nogrowth-${res.id}-${index}`} className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                   <Zap className="h-3 w-3 text-gray-400" />
                  {res.name} (Lvl {res.oldLevel}) gained {res.xpGained} XP, {res.rpGained} RP.
                </p>
              );
            }
          });
        } else {
            outcomeMessages.push(<p key="no-indiv-results" className="text-sm text-muted-foreground">No individual Orbling results to display.</p>);
        }
        setPostBattleMessage(<div className="space-y-1">{outcomeMessages}</div>);
      } else if (gameOver === "enemy_win") {
        console.log("[ExplorePage] Enemy win outcome detected.");
        setPostBattleMessage("Defeat! Your party has been wiped out. Rest your Orblings before trying again.");
      } else if (gameOver === "player_win" && !battleOutcome) {
        console.warn("[ExplorePage] Player win, but battleOutcome is missing or empty!");
        setPostBattleMessage("Victory! Rewards seem to be missing. Please check console.");
      }
    }
  }, [gameOver, battleOutcome, toast]);

  const currentAreaName = currentAreaWins < 10 ? "The Glade - Initial Outskirts" : "The Glade - Deeper Wilds";
  const progressText = currentAreaWins < 10
    ? `Progress: ${currentAreaWins} / 10 wins to unlock Deeper Wilds.`
    : "Deeper Wilds unlocked! Facing tougher challenges.";

  if (!isGameLoaded) {
    return <div className="container mx-auto p-8 text-center">Loading exploration data...</div>;
  }

  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="Venture into the Wilds"
        description={`Prepare your Orblings and explore. Your current challenge lies in: ${currentAreaName}.`}
      />
      <Card className="mb-8 text-center">
        <CardHeader>
          <CardTitle className="font-headline flex items-center justify-center gap-2">
              <MapPin className="h-6 w-6 text-primary"/> Expedition Nexus
          </CardTitle>
          <CardDescription>
            {currentAreaName} | {progressText}
            <br/>
            {isTeamWiped
              ? "Your active party is defeated. Visit the Orbling Sanctuary to rest them."
              : "Ready to explore?"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {postBattleMessage && (
            <Alert variant={gameOver === "enemy_win" ? "destructive" : "default"} className="text-left">
              <Terminal className="h-4 w-4" />
              <AlertTitle>{gameOver === "enemy_win" ? "Expedition Failed" : (gameOver === "player_win" ? "Expedition Successful!" : "Battle Report")}</AlertTitle>
              <AlertDescription>{postBattleMessage}</AlertDescription>
            </Alert>
          )}
          <Button
            onClick={handleStartExploring}
            size="lg"
            className="font-headline text-xl py-8 px-10"
            disabled={!isGameLoaded || isTeamWiped || activePartyFromContext.length === 0 || !hasAnyHealthyOrblingInActiveParty}
          >
            <Icons.Battle className="mr-3 h-6 w-6" /> Explore Area Again
          </Button>
          {(isTeamWiped || (activePartyFromContext.length > 0 && !hasAnyHealthyOrblingInActiveParty)) && (
            <Button variant="secondary" asChild>
              <Link href="/orblings">
                <Icons.Orblings className="mr-2" /> Go to Sanctuary to Rest
              </Link>
            </Button>
          )}
          {activePartyFromContext.length === 0 && !isTeamWiped && (
            <p className="text-sm text-muted-foreground">You need to select an active party in the Orbling Sanctuary first!</p>
          )}
        </CardContent>
         <CardFooter>
          <p className="text-xs text-muted-foreground mx-auto">Ensure your active party is set and healthy before exploring.</p>
        </CardFooter>
      </Card>
      <section className="mt-12">
        <h3 className="font-headline text-2xl font-semibold mb-4 text-center md:text-left">Exploration Tips</h3>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground bg-card p-6 rounded-lg shadow">
          <li>Assemble an active party of up to 3 Orblings in the Sanctuary.</li>
          <li>Ensure your Orblings are rested (HP & MP full) before venturing out.</li>
          <li>Defeated Orblings in battle will retain their low HP until rested.</li>
          <li>Victorious battles grant XP and RP to your participating Orblings. Win 10 battles in the current difficulty to face tougher challenges.</li>
          <li>Orblings level up by gaining XP, increasing their stats based on their Role.</li>
          <li>Collect materials by defeating enemy Orblings to craft powerful Role Cores.</li>
        </ul>
      </section>
    </div>
  );
}
