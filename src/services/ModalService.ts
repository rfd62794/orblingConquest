// src/services/ModalService.ts

// Define types for modal types and data
type ModalType = string; // Or a union type of specific modal identifiers
type ModalData = any; // Define a more specific type based on your modal data needs

// Define the state shape for the Modal Service
interface ModalState {
  openModals: {
    [key: ModalType]: {
      isOpen: boolean;
      data?: ModalData;
    };
  };
}

// Initial state
const initialModalState: ModalState = {
  openModals: {},
};

// In-memory state (for a simple service without a state management library)
let modalState: ModalState = initialModalState;

// Listeners for state changes
type ModalStateListener = (state: ModalState) => void;
const listeners: ModalStateListener[] = [];

// Function to update state and notify listeners
const updateState = (newState: Partial<ModalState>) => {
  modalState = { ...modalState, ...newState };
  listeners.forEach((listener) => listener(modalState));
};

/**
 * Service responsible for managing modal dialogs.
 */
export const ModalService = {
  /**
   * Opens a specific modal with optional data.
   * @param modalType - The identifier for the modal to open.
   * @param data - Optional data to pass to the modal.
   */
  openModal(modalType: ModalType, data?: ModalData): void {
    console.log(`Attempting to open modal: ${modalType}`);
    updateState({
      openModals: {
        ...modalState.openModals,
        [modalType]: { isOpen: true, data },
      },
    });
  },

  /**
   * Closes a specific modal.
   * @param modalType - The identifier for the modal to close.
   */
  closeModal(modalType: ModalType): void {
    console.log(`Attempting to close modal: ${modalType}`);
    if (modalState.openModals[modalType]) {
      // To animate closing, you might set isOpen to false first
      // updateState({
      //   openModals: {
      //     ...modalState.openModals,
      //     [modalType]: { ...modalState.openModals[modalType], isOpen: false },
      //   },
      // });
      // And then remove it after an animation delay

      // For immediate removal:
      const updatedOpenModals = { ...modalState.openModals };
      delete updatedOpenModals[modalType];
      updateState({ openModals: updatedOpenModals });
    }
  },

  /**
   * Gets the current state of open modals.
   * Useful for UI components to read the state.
   */
  getModalState(): ModalState {
    return modalState;
  },

  /**
   * Subscribes a listener to modal state changes.
   * Returns an unsubscribe function.
   * @param listener - The function to call when state changes.
   */
  subscribe(listener: ModalStateListener): () => void {
    listeners.push(listener);
    // Immediately notify with current state
    listener(modalState);
    // Return unsubscribe function
    return () => {
      const index = listeners.indexOf(listener);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    };
  },
};

// Optional: Example of how a hook might use this service
/*
import { useState, useEffect } from 'react';

export function useModalState() {
  const [state, setState] = useState(ModalService.getModalState());

  useEffect(() => {
    const unsubscribe = ModalService.subscribe(setState);
    return () => unsubscribe();
  }, []); // Empty dependency array means this effect runs once on mount

  return state;
}
*/