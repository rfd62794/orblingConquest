
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConditionalImage } from "@/components/ui/conditional-image";
import { Separator } from "@/components/ui/separator";
import { Icons } from "@/components/icons";

export default function StoryPage() {
  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="The Story So Far..."
        description="Unravel the events that brought you to this uncharted world and the dawn of your adventure."
      />

      <div className="space-y-12">
        <Card className="overflow-hidden shadow-lg">
          <div className="md:flex">
            <div className="md:w-1/2">
              <CardHeader>
                <CardTitle className="font-headline text-3xl flex items-center">
                  <Icons.Story className="mr-3 h-8 w-8 text-primary" />
                  The Cataclysm
                </CardTitle>
                <CardDescription>A desperate descent, a fiery end, and an unexpected beginning.</CardDescription>
              </CardHeader>
              <CardContent className="text-base space-y-4">
                <p>
                  The natural amphitheater, a majestic ring of towering rock pillars, once guarded a secluded clearing. Its only entrance, a narrow fissure, offered a slender path into the tranquil space.
                </p>
                <p>
                  Then came your vessel’s desperate descent, a streak of fire against the alien sky. It hurtled towards the southern gap, impact inevitable. The sound was cataclysmic as metal met stone, debris raining down, the ground shuddering violently.
                </p>
                <p>
                  Miraculously, the ship's midsection, though grievously damaged, remained largely intact. It became wedged firmly within the narrow opening, the force of the crash embedding it like a cork in a bottle. The southern entrance was no more.
                </p>
              </CardContent>
            </div>
            <div className="md:w-1/2 h-64 md:h-auto relative">
              <ConditionalImage
                src="https://placehold.co/800x600.png"
                alt="Spaceship crashing onto an alien planet"
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                style={{ objectFit: "cover" }}
                data-ai-hint="spaceship crash alien planet"
                priority
              />
            </div>
          </div>
        </Card>

        <Separator />

        <Card className="overflow-hidden shadow-lg">
          <div className="md:flex md:flex-row-reverse"> {/* Image on the right for variety */}
            <div className="md:w-1/2">
              <CardHeader>
                <CardTitle className="font-headline text-3xl flex items-center">
                  <Icons.Home className="mr-3 h-8 w-8 text-primary" />A New Passage, A Hidden Haven
                </CardTitle>
                <CardDescription>The wreckage, a barrier and a gateway. The sanctuary, revealed.</CardDescription>
              </CardHeader>
              <CardContent className="text-base space-y-4">
                <p>
                  The mangled but structurally sound remains of your spacecraft now dominated the old entrance. While the fore and aft sections were obliterated, the central part, improbably, was somewhat whole.
                </p>
                <p>
                  Crucially, this section retained its primary access doors. To enter or exit the enclosed clearing, one would now have to traverse the ruined interior of the ship – a space filled with sparking wires, groaning metal, and the lingering smell of ozone.
                </p>
                <p>
                  The western door, opening into the inner clearing, revealed the natural sanctuary, forever marked by the scars of the crash. The ship was no longer just a blockage; it was a forced passage, a chokepoint, and an undeniable testament to your violent arrival.
                </p>
              </CardContent>
            </div>
            <div className="md:w-1/2 h-64 md:h-auto relative">
              <ConditionalImage
                src="https://placehold.co/800x600.png"
                alt="Interior of a crashed spaceship, forming a passage"
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                style={{ objectFit: "cover" }}
                data-ai-hint="ruined spaceship interior passage"
              />
            </div>
          </div>
        </Card>

        <Separator />

        <Card className="overflow-hidden shadow-lg">
          <div className="md:flex">
            <div className="md:w-1/2">
              <CardHeader>
                <CardTitle className="font-headline text-3xl flex items-center">
                  <Icons.Orblings className="mr-3 h-8 w-8 text-primary" />
                  First Encounters & The Spark of Ingenuity
                </CardTitle>
                <CardDescription>Native life, and the beginning of understanding.</CardDescription>
              </CardHeader>
              <CardContent className="text-base space-y-4">
                <p>
                  Emerging into the sanctuary, you found yourself in a sheltered haven, teeming with unfamiliar flora. It was here that the first signs of the planet's unique, orb-like inhabitants – the Orblings – became apparent, skittering amidst the alien growth.
                </p>
                <p>
                  Within the most intact section of the crashed ship lay what seemed to be an advanced fabrication bay. Miraculously, some systems were partially powered. Leveraging your knowledge and resourcefulness, you began to repurpose this area. It would become your primary base of operations: the "Synthesis Lab."
                </p>
                <p>
                  With the ship crippled and escape impossible, understanding and perhaps even allying with these strange new lifeforms seemed the only path to survival. The Synthesis Lab, and the Orblings, would be key.
                </p>
              </CardContent>
            </div>
            <div className="md:w-1/2 h-64 md:h-auto relative">
              <ConditionalImage
                src="https://placehold.co/800x600.png"
                alt="Mysterious Orbling creatures in an alien forest"
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                style={{ objectFit: "cover" }}
                data-ai-hint="alien creatures forest discovery"
              />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

    