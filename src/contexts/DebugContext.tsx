
'use client';

import type { ReactNode } from 'react';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

interface DebugContextType {
  isDebugMode: boolean;
  toggleDebugMode: () => void;
}

const DebugContext = createContext<DebugContextType | undefined>(undefined);

const DEBUG_MODE_STORAGE_KEY = 'orblingConquest_debugMode';

export const DebugProvider = ({ children }: { children: ReactNode }) => {
  // Start with a default state (false) for consistent server/initial-client render.
  const [isDebugMode, setIsDebugMode] = useState<boolean>(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    // This effect runs only once on the client after the component has mounted.
    setIsMounted(true);
    const storedValue = localStorage.getItem(DEBUG_MODE_STORAGE_KEY);
    if (storedValue !== null) {
      setIsDebugMode(JSON.parse(storedValue));
    }
  }, []); // Empty dependency array ensures this runs once on mount

  useEffect(() => {
    // This effect runs whenever isDebugMode or isMounted changes.
    // It persists the debug mode to localStorage, but only on the client (isMounted is true).
    if (isMounted) {
      localStorage.setItem(DEBUG_MODE_STORAGE_KEY, JSON.stringify(isDebugMode));
    }
  }, [isDebugMode, isMounted]);

  const toggleDebugMode = useCallback(() => {
    setIsDebugMode(prevMode => !prevMode);
  }, []);

  // The Provider and its children are always rendered.
  // isDebugMode will be false initially, then potentially update after mount if a value is in localStorage.
  return (
    <DebugContext.Provider value={{ isDebugMode, toggleDebugMode }}>
      {children}
    </DebugContext.Provider>
  );
};

export const useDebug = (): DebugContextType => {
  const context = useContext(DebugContext);
  if (context === undefined) {
    throw new Error('useDebug must be used within a DebugProvider');
  }
  return context;
};
