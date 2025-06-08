
"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Icons } from "@/components/icons";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useBattleLogic } from "@/hooks/useBattleLogic";
import { ConditionalImage } from "@/components/ui/conditional-image";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Terminal, Award, Star, Zap, ChevronsUp, MapPin } from "lucide-react";
import { OrblingBattleCard } from "@/components/battle/OrblingBattleCard";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

export default function ExplorePage() {
  const { gameData, isGameLoaded } = useGameData();
  const { currentAreaWins } = gameData;
  const { toast } = useToast();
  const {
    playerParty: battlePlayerParty,
    enemyParty: battleEnemyParty,
    battleLog,
    turnQueue,
    activePlayerOrbling,
    selectedTarget,
    isTargeting,
    gameOver,
    battleOutcome,
    showActionButtons,
    roundCount,
    initializeBattle,
    onAttackClick,
    onTargetSelect,
    currentActorForDisplay,
    updateOrblingName,
    isAutoBattleEnabled,
    toggleAutoBattle,
    isProcessingTurn,
    isBattleReady, // This is from useBattleLogic, specific to battle phase readiness
  } = useBattleLogic();

  const [isActivelyExploring, setIsActivelyExploring] = useState(false);
  const [postBattleMessage, setPostBattleMessage] = useState<string | React.ReactNode | null>(null);


  const activePartyFromContext = gameData.playerOrblings.filter(o => o.isActivePartyMember);
  const isTeamWiped = activePartyFromContext.length > 0 && activePartyFromContext.every(o => o.currentHp <= 0);
  const hasAnyHealthyOrblingInActiveParty = activePartyFromContext.some(o => o.currentHp > 0);

  const handleStartExploring = () => {
    // console.log("[ExplorePage] handleStartExploring triggered.");
    // console.log("[ExplorePage] isGameLoaded:", isGameLoaded);
    // console.log("[ExplorePage] activePartyFromContext.length:", activePartyFromContext.length);
    // console.log("[ExplorePage] isTeamWiped:", isTeamWiped);
    // console.log("[ExplorePage] hasAnyHealthyOrblingInActiveParty:", hasAnyHealthyOrblingInActiveParty);
    // activePartyFromContext.forEach(o => {
    //   console.log(`[ExplorePage] Orbling ${o.name} (ID: ${o.id}): HP = ${o.currentHp}/${o.stats.hp}, Active = ${o.isActivePartyMember}`);
    // });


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
    // console.log("[ExplorePage] All pre-checks passed. Calling initializeBattle().");
    setPostBattleMessage(null);
    const battleInitializedSuccessfully = initializeBattle();
    // console.log("[ExplorePage] initializeBattle() returned:", battleInitializedSuccessfully);


    if (battleInitializedSuccessfully) {
      // console.log("[ExplorePage] Battle initialized successfully. Setting isActivelyExploring to true.");
      setIsActivelyExploring(true);
    } else {
      // console.log("[ExplorePage] Battle initialization failed. Showing toast.");
      toast({ title: "Exploration Failed", description: "Could not start exploration. Ensure party is healthy and selected.", variant: "destructive" });
      setIsActivelyExploring(false);
    }
  };

  useEffect(() => {
    if (gameOver) {
      setIsActivelyExploring(false);
      if (gameOver === "player_win" && battleOutcome) {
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

        battleOutcome.individualResults.forEach((res, index) => {
          if (res.didLevelUp) {
            outcomeMessages.push(
              <p key={`levelup-${res.id}-${index}`} className="text-sm mt-1 flex items-center gap-1">
                <Star className="h-4 w-4 text-yellow-400" />
                <strong>{res.name}</strong> grew to Level <strong>{res.newLevel}!</strong> (XP: +{res.xpGained}, RP: +{res.rpGained})
              </p>
            );
          } else {
             outcomeMessages.push(
              <p key={`nogrowth-${res.id}-${index}`} className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                 <Zap className="h-3 w-3 text-gray-400" />
                {res.name} gained {res.xpGained} XP, {res.rpGained} RP.
              </p>
            );
          }
        });
        setPostBattleMessage(<div className="space-y-1">{outcomeMessages}</div>);
        toast({ title: "Victory!", description: "You defeated all enemies and gained rewards!" });
      } else if (gameOver === "enemy_win") {
        setPostBattleMessage("Defeat! Your party has been wiped out. Rest your Orblings before trying again.");
        toast({ title: "Defeat!", description: "Your party was overcome. Rest and try again.", variant: "destructive" });
      }
    }
  }, [gameOver, battleOutcome, toast]);

  const currentActorName = currentActorForDisplay?.name || "Someone";

  const currentAreaName = currentAreaWins < 10 ? "The Glade - Initial Outskirts" : "The Glade - Deeper Wilds";
  const progressText = currentAreaWins < 10
    ? `Progress: ${currentAreaWins} / 10 wins to unlock Deeper Wilds.`
    : "Deeper Wilds unlocked! Facing tougher challenges.";


  // Logic for rendering pre-battle or battle UI
  if (!isActivelyExploring) {
    // Pre-battle screen ("Expedition Nexus")
    if (!isGameLoaded) { // Use isGameLoaded from GameDataContext for this screen's loading state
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

  // Battle screen logic (isActivelyExploring is true)
  if (!isBattleReady) { // Use isBattleReady from useBattleLogic for the battle screen loading state
    return <div className="container mx-auto p-8 text-center">Loading battle...</div>;
  }

  let actionCardDescription = "Select an action.";
  if (gameOver) {
    actionCardDescription = gameOver === "player_win" ? "Battle Won! View results at the Nexus." : "You were defeated. Better luck next time!";
  } else if (currentActorForDisplay) {
    if (currentActorForDisplay.isPlayer) {
      if (isAutoBattleEnabled) {
        actionCardDescription = `Auto-battle: ${currentActorForDisplay.name} processing...`;
      } else if (isTargeting && activePlayerOrbling) {
        actionCardDescription = `Choose an enemy for ${activePlayerOrbling.name} to attack.`;
      } else if (showActionButtons) {
        actionCardDescription = "Select an action for your Orbling.";
      } else {
        actionCardDescription = `Preparing ${currentActorForDisplay.name}'s turn...`;
      }
    } else { // Enemy turn
      actionCardDescription = `The enemy ${currentActorForDisplay.name} is contemplating their move...`;
    }
  } else if (turnQueue.length === 0) {
    actionCardDescription = "Loading participants...";
  } else {
    actionCardDescription = "Preparing next turn...";
  }


  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="Combat Encounter!"
        description={`Location: ${currentAreaName}. Face-to-face, 3v3 turn-based combat. Turn order is determined by Speed (SPD).`}
      />

      <Card className="mb-8">
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle className="font-headline flex items-center gap-2">
                <Icons.Battle className="h-6 w-6 text-destructive" /> Combat Zone
              </CardTitle>
              <CardDescription className="mt-1">
                {isTargeting && activePlayerOrbling ? `Select a target for ${activePlayerOrbling.name}.` :
                  !gameOver && currentActorForDisplay ? `${currentActorName}'s turn.` :
                    gameOver ? "The battle has concluded." : turnQueue.length === 0 ? "Loading participants..." : "Preparing..."}
              </CardDescription>
            </div>
            <div className="flex flex-col items-end gap-2">
                {!gameOver && (
                  <div className="flex items-center space-x-2">
                    <Switch
                      id="auto-battle-switch-main"
                      checked={isAutoBattleEnabled}
                      onCheckedChange={toggleAutoBattle}
                      disabled={isProcessingTurn || gameOver}
                    />
                    <Label htmlFor="auto-battle-switch-main" className="text-sm whitespace-nowrap">
                      Auto-Battle {isAutoBattleEnabled ? "ON" : "OFF"}
                    </Label>
                  </div>
                )}
                {gameOver && (
                  <Badge variant={gameOver === "player_win" ? "default" : "destructive"} className="text-lg">
                    {gameOver === "player_win" ? "Victory!" : "Defeat!"}
                  </Badge>
                )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4">
          <div className="relative min-h-[300px] bg-background border-2 border-dashed border-border rounded-lg p-4 overflow-hidden">
            <div className="flex justify-between items-start h-full w-full">
              <div className="flex flex-col gap-2 sm:gap-3 z-10">
                {battlePlayerParty.map((orbling) => (
                  <OrblingBattleCard
                    key={`player-${orbling.id}`}
                    orbling={orbling}
                    isDefeated={orbling.currentHp <= 0}
                    isCurrentActor={currentActorForDisplay?.id === orbling.id && !gameOver}
                    updateOrblingName={updateOrblingName}
                  />
                ))}
              </div>
              <div className="flex flex-col gap-2 sm:gap-3 z-10">
                {battleEnemyParty.map((orbling) => (
                  <OrblingBattleCard
                    key={`enemy-${orbling.id}`}
                    orbling={orbling}
                    isDefeated={orbling.currentHp <= 0}
                    isTargetable={isTargeting && activePlayerOrbling?.isPlayer === true && orbling.currentHp > 0 && !orbling.isPlayer && !gameOver}
                    isSelected={selectedTarget?.id === orbling.id && !gameOver}
                    onClick={() => onTargetSelect(orbling)}
                    isCurrentActor={currentActorForDisplay?.id === orbling.id && !gameOver}
                    updateOrblingName={updateOrblingName}
                  />
                ))}
              </div>
            </div>

            {!gameOver && turnQueue.length > 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center z-0">
                <div className="bg-card/70 p-3 rounded-lg shadow-md text-center">
                  <p className="font-headline text-xl mb-1">Round: {roundCount}</p>
                  <p className="text-xs font-semibold mb-1">Turn Order (Living):</p>
                  <div className="flex flex-col gap-0.5 text-xs">
                    {turnQueue.filter(o => o.currentHp > 0).map((o) => (
                      <span
                        key={`${o.id}-turnqueue`}
                        className={`
                                      ${o.id === currentActorForDisplay?.id && !gameOver ? 'font-bold text-primary' : 'text-muted-foreground'}
                                  `}
                      >
                        {o.name} ({o.isPlayer ? 'P' : 'E'})
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <ConditionalImage
              src="https://placehold.co/1200x400.png"
              alt="Battle Arena Background"
              fill
              sizes="100vw"
              style={{ objectFit: "cover" }}
              className="opacity-20 -z-10"
              data-ai-hint="battle arena fantasy"
            />
          </div>
          <Separator className="my-6" />
          {gameOver && (
            <div className="text-center">
              <Button onClick={() => setIsActivelyExploring(false)} size="lg">Return to Expedition Nexus</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
             <CardTitle className="font-headline">
                {activePlayerOrbling && !gameOver && !isTargeting ? `Your Turn: ${activePlayerOrbling.name}` :
                  isTargeting && !gameOver && activePlayerOrbling ? `Targeting for ${activePlayerOrbling.name}...` :
                    gameOver ? "Battle Over" :
                      currentActorForDisplay && !currentActorForDisplay.isPlayer && !gameOver ? `Enemy Turn: ${currentActorForDisplay.name}` :
                        "Awaiting Action"}
              </CardTitle>
            <CardDescription>
              {actionCardDescription}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              className="w-full"
              onClick={onAttackClick}
              disabled={!showActionButtons || !activePlayerOrbling || gameOver || isTargeting || isAutoBattleEnabled || isProcessingTurn}
            >
              <Icons.Warrior className="mr-2" />Attack
            </Button>
            <Button variant="outline" className="w-full" disabled={!showActionButtons || !activePlayerOrbling || gameOver || isTargeting || isAutoBattleEnabled || isProcessingTurn}>
              <Icons.Mage className="mr-2" />Use Skill (Not Implemented)
            </Button>
            <Button variant="outline" className="w-full" disabled={!showActionButtons || !activePlayerOrbling || gameOver || isTargeting || isAutoBattleEnabled || isProcessingTurn}>
              <Icons.Knight className="mr-2" />Defend (Not Implemented)
            </Button>
            <Button variant="ghost" className="w-full text-muted-foreground" disabled={!showActionButtons || !activePlayerOrbling || gameOver || isTargeting || isAutoBattleEnabled || isProcessingTurn}>Pass Turn / Use Item (Not Implemented)</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-headline">Battle Log</CardTitle>
            <CardDescription>Events of the battle.</CardDescription>
          </CardHeader>
          <CardContent className="h-[150px] overflow-y-auto bg-muted/30 p-3 rounded-md text-sm space-y-1.5">
            {battleLog.map((log, index) => (
              <p key={index} className="leading-tight">{log}</p>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
    