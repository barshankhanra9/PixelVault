import React, { createContext, useCallback, useContext, useState } from 'react';

interface SupportContextValue {
  isSupportOpen: boolean;
  openSupportModal: () => void;
  closeSupportModal: () => void;
}

const SupportContext = createContext<SupportContextValue | null>(null);

export const SupportProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  const openSupportModal = useCallback(() => {
    setIsSupportOpen(true);
  }, []);

  const closeSupportModal = useCallback(() => {
    setIsSupportOpen(false);
  }, []);

  return (
    <SupportContext.Provider
      value={{
        isSupportOpen,
        openSupportModal,
        closeSupportModal,
      }}
    >
      {children}
    </SupportContext.Provider>
  );
};

export function useSupport(): SupportContextValue {
  const ctx = useContext(SupportContext);
  if (!ctx) {
    throw new Error('useSupport must be used within a SupportProvider');
  }
  return ctx;
}
