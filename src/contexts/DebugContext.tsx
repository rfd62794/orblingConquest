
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
  // Initialize state, trying to read from localStorage if available (client-side)
  // Default to false if localStorage is not available or no value is stored
  const [isDebugMode, setIsDebugMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const storedValue = localStorage.getItem(DEBUG_MODE_STORAGE_KEY);
      return storedValue ? JSON.parse(storedValue) : false;
    }
    return false; // Default for SSR or if window is not defined
  });

  // State to track if component has mounted, to avoid hydration issues with localStorage
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    // On mount, re-check localStorage in case the initial sync read was too early or incorrect
    // This is mainly for robustness, the useState initializer should handle most cases
    const storedValue = localStorage.getItem(DEBUG_MODE_STORAGE_KEY);
    if (storedValue !== null) {
      setIsDebugMode(JSON.parse(storedValue));
    }
  }, []);

  useEffect(() => {
    // Persist to localStorage whenever isDebugMode changes, but only if mounted (client-side)
    if (isMounted) {
      localStorage.setItem(DEBUG_MODE_STORAGE_KEY, JSON.stringify(isDebugMode));
    }
  }, [isDebugMode, isMounted]);

  const toggleDebugMode = useCallback(() => {
    setIsDebugMode(prevMode => !prevMode);
  }, []);

  // To prevent hydration mismatches, don't render children until mounted,
  // ensuring client and server render the same initial output if localStorage causes a difference.
  if (!isMounted && typeof window !== 'undefined') {
    return null; 
  }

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
