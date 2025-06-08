
"use client";

import React, { useRef } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { EditableName, type EditableNameHandles } from "@/components/ui/editable-name";
import { OrblingDisplay } from "@/components/orbling/OrblingDisplay";
import type { Orbling } from "@/services/BattleStateService"; // Updated import
import { getRoleIconComponent, Icons } from "@/components/icons";

export interface OrblingBattleCardProps {
  orbling: Orbling; // Changed from BattleOrbling to Orbling
  onClick?: () => void;
  isSelected?: boolean;
  isTargetable?: boolean;
  isDefeated?: boolean;
  isCurrentActor?: boolean;
  updateOrblingName: (orblingId: number, newName: string) => void;
}

export function OrblingBattleCard({ orbling, onClick, isSelected, isTargetable, isDefeated, isCurrentActor, updateOrblingName }: OrblingBattleCardProps) {
  const cardClasses = `flex items-center p-2 bg-card/80 shadow-md transition-all w-64 md:w-72
    ${isDefeated ? 'opacity-50 grayscale' : ''}
    ${isTargetable ? 'cursor-pointer ring-2 ring-accent hover:ring-primary' : ''}
    ${isSelected ? 'ring-2 ring-primary scale-105' : ''}
    ${isCurrentActor && !isDefeated ? 'ring-2 ring-yellow-400 border-yellow-400' : ''}
  `;

  const editableNameRef = useRef<EditableNameHandles>(null);

  const handleEditIconClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    editableNameRef.current?.startEditing();
  };

  const RoleIconToRender = getRoleIconComponent(orbling.role);

  return (
    <Card className={cardClasses} onClick={isDefeated || !isTargetable ? undefined : onClick}>
      <OrblingDisplay
        orbling={{name: orbling.name, role: orbling.role}}
        width={56}
        height={56}
        iconSize="40%"
        className="rounded-md mr-2 flex-shrink-0"
      />
      <div className="flex-grow space-y-1">
        <div className="font-semibold text-sm flex items-center gap-1">
          {RoleIconToRender && <RoleIconToRender className="h-4 w-4" />}
          <EditableName
            initialName={orbling.name}
            onSave={(newName) => updateOrblingName(orbling.id, newName)}
            textClassName="text-sm"
            inputClassName="text-sm"
            disabled={!orbling.isPlayer || isDefeated}
            externalTriggerRef={orbling.isPlayer ? editableNameRef : undefined}
          />
          {orbling.isPlayer && !isDefeated && (
            <Icons.PencilIcon
              className="h-3 w-3 text-muted-foreground hover:text-primary cursor-pointer ml-1"
              onClick={handleEditIconClick}
            />
          )}
        </div>
        <Badge variant={orbling.isPlayer ? "default" : "destructive"} className="text-xs mb-0.5">{orbling.role}</Badge>
        <div className="w-full text-xs space-y-0.5">
          <div className="flex items-center justify-between"><span>HP:</span><span>{orbling.currentHp}/{orbling.maxHp}</span></div>
          <Progress value={(orbling.currentHp / orbling.maxHp) * 100} className="h-1" indicatorClassName={orbling.isPlayer ? "bg-green-500" : "bg-red-500"} />
          <div className="flex items-center justify-between"><span>MP:</span><span>{orbling.currentMp}/{orbling.maxMp}</span></div>
          <Progress value={(orbling.currentMp / orbling.maxMp) * 100} className="h-1 bg-blue-500/50" indicatorClassName="bg-blue-500" />
        </div>
        {isDefeated && <p className="text-xs text-destructive-foreground mt-1 bg-destructive/80 px-1 rounded-sm">Defeated</p>}
      </div>
    </Card>
  )
}
