
"use client";

import React, { useState, useEffect, useRef, useImperativeHandle } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button'; // Optional: for a save button
import { Check, X } from 'lucide-react';

export interface EditableNameHandles {
  startEditing: () => void;
}

interface EditableNameProps {
  initialName: string;
  onSave: (newName: string) => void;
  textClassName?: string;
  inputClassName?: string;
  inputContainerClassName?: string;
  disabled?: boolean;
  externalTriggerRef?: React.Ref<EditableNameHandles>;
}

export const EditableName: React.FC<EditableNameProps> = ({
  initialName,
  onSave,
  textClassName,
  inputClassName,
  inputContainerClassName,
  disabled = false,
  externalTriggerRef,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [currentName, setCurrentName] = useState(initialName);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCurrentName(initialName);
  }, [initialName]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  useImperativeHandle(externalTriggerRef, () => ({
    startEditing: () => {
      if (!disabled) {
        setIsEditing(true);
      }
    }
  }));

  const handleSave = () => {
    if (currentName.trim() !== '') {
      onSave(currentName.trim());
    } else {
      setCurrentName(initialName); // Revert if empty
    }
    setIsEditing(false);
  };

  const handleCancel = () => {
    setCurrentName(initialName);
    setIsEditing(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      handleSave();
    } else if (event.key === 'Escape') {
      handleCancel();
    }
  };

  const handleClickToEdit = () => {
    if (!disabled) {
      setIsEditing(true);
    }
  }

  if (disabled) {
    return <span className={textClassName}>{currentName}</span>;
  }

  if (isEditing) {
    return (
      <div className={`flex items-center gap-1 ${inputContainerClassName}`}>
        <Input
          ref={inputRef}
          type="text"
          value={currentName}
          onChange={(e) => setCurrentName(e.target.value)}
          onBlur={handleSave} // Save on blur
          onKeyDown={handleKeyDown}
          className={`${inputClassName} h-8 text-base`} // Adjusted for consistency with CardTitle
        />
        {/* Optional explicit save/cancel buttons 
        <Button variant="ghost" size="icon" onClick={handleSave} className="h-7 w-7">
          <Check className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" onClick={handleCancel} className="h-7 w-7">
          <X className="h-4 w-4" />
        </Button>
        */}
      </div>
    );
  }

  return (
    <span
      onClick={handleClickToEdit}
      className={`${textClassName} cursor-pointer hover:bg-muted/50 p-1 -m-1 rounded-sm transition-colors`}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleClickToEdit();}}
    >
      {currentName}
    </span>
  );
};
