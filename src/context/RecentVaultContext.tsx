import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  RECENT_VAULT_EVENT,
  RecentFileEntry,
  clearAllRecentFiles,
  deleteRecentFile,
  getRecentFiles,
} from '../utils/recentVault';

interface RecentVaultContextValue {
  items: RecentFileEntry[];
  count: number;
  loading: boolean;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
  refresh: () => Promise<void>;
  removeItem: (id: string) => Promise<void>;
  clearAll: () => Promise<void>;
}

const RecentVaultContext = createContext<RecentVaultContextValue | null>(null);

export const RecentVaultProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<RecentFileEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const refresh = useCallback(async () => {
    const next = await getRecentFiles();
    setItems(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
    const handler = () => {
      void refresh();
    };
    window.addEventListener(RECENT_VAULT_EVENT, handler);
    return () => window.removeEventListener(RECENT_VAULT_EVENT, handler);
  }, [refresh]);

  const removeItem = useCallback(async (id: string) => {
    await deleteRecentFile(id);
  }, []);

  const clearAll = useCallback(async () => {
    await clearAllRecentFiles();
  }, []);

  return (
    <RecentVaultContext.Provider
      value={{
        items,
        count: items.length,
        loading,
        drawerOpen,
        openDrawer: () => setDrawerOpen(true),
        closeDrawer: () => setDrawerOpen(false),
        toggleDrawer: () => setDrawerOpen((prev) => !prev),
        refresh,
        removeItem,
        clearAll,
      }}
    >
      {children}
    </RecentVaultContext.Provider>
  );
};

export function useRecentVault(): RecentVaultContextValue {
  const ctx = useContext(RecentVaultContext);
  if (!ctx) {
    throw new Error('useRecentVault must be used within a RecentVaultProvider');
  }
  return ctx;
}
