import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getAppSqlExecutor } from '../db/executor';
import { runMigrations } from '../db/migrations';
import { DebtRepository } from '../db/repository';
import { DEFAULT_APP_SETTINGS, type AppSettings, type ThemeMode } from '../domain/types';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  primarySoft: string;
  primarySoftText: string;
  debt: string;
  debtSoft: string;
  warning: string;
  warningSoft: string;
  success: string;
  successSoft: string;
  overlay: string;
  isDark: boolean;
}

const LIGHT_COLORS: ThemeColors = {
  background: '#F4F6F8',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF2F6',
  border: '#DCE3EA',
  text: '#111827',
  textMuted: '#64748B',
  primary: '#0F766E',
  primaryText: '#FFFFFF',
  primarySoft: '#CCFBF1',
  primarySoftText: '#0F766E',
  debt: '#DC2626',
  debtSoft: '#FEE2E2',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  success: '#15803D',
  successSoft: '#DCFCE7',
  overlay: 'rgba(15, 23, 42, 0.55)',
  isDark: false,
};

const DARK_COLORS: ThemeColors = {
  background: '#0A0A0A',
  surface: '#171717',
  surfaceAlt: '#262626',
  border: '#3F3F46',
  text: '#FFFFFF',
  textMuted: '#D4D4D8',
  primary: '#0F766E',
  primaryText: '#FFFFFF',
  primarySoft: '#134E4A',
  primarySoftText: '#FFFFFF',
  debt: '#F87171',
  debtSoft: '#450A0A',
  warning: '#FBBF24',
  warningSoft: '#451A03',
  success: '#4ADE80',
  successSoft: '#052E16',
  overlay: 'rgba(0, 0, 0, 0.78)',
  isDark: true,
};

interface AppContextValue {
  ready: boolean;
  initError: string | null;
  repo: DebtRepository | null;
  settings: AppSettings;
  colors: ThemeColors;
  refreshSettings: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
}

const AppContext = createContext<AppContextValue>({
  ready: false,
  initError: null,
  repo: null,
  settings: DEFAULT_APP_SETTINGS,
  colors: LIGHT_COLORS,
  refreshSettings: async () => {},
  updateSettings: async () => DEFAULT_APP_SETTINGS,
  setThemeMode: async () => {},
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [repo, setRepo] = useState<DebtRepository | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const executor = await getAppSqlExecutor();
        await runMigrations(executor);
        const repository = new DebtRepository(executor);
        const loadedSettings = await repository.getSettings();
        if (!active) return;
        setRepo(repository);
        setSettings(loadedSettings);
        setReady(true);
      } catch (err) {
        if (!active) return;
        setInitError(err instanceof Error ? err.message : 'Không thể khởi tạo cơ sở dữ liệu.');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const refreshSettings = useCallback(async () => {
    if (!repo) return;
    const loaded = await repo.getSettings();
    setSettings(loaded);
  }, [repo]);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>): Promise<AppSettings> => {
      if (!repo) return settings;
      const next = await repo.updateSettings(patch);
      setSettings(next);
      return next;
    },
    [repo, settings]
  );

  const setThemeMode = useCallback(
    async (mode: ThemeMode) => {
      await updateSettings({ themeMode: mode });
    },
    [updateSettings]
  );

  const colors = useMemo<ThemeColors>(() => {
    return settings.themeMode === 'dark' ? DARK_COLORS : LIGHT_COLORS;
  }, [settings.themeMode]);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      initError,
      repo,
      settings,
      colors,
      refreshSettings,
      updateSettings,
      setThemeMode,
    }),
    [ready, initError, repo, settings, colors, refreshSettings, updateSettings, setThemeMode]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useTheme(): { colors: ThemeColors; themeMode: ThemeMode; setThemeMode: (mode: ThemeMode) => Promise<void> } {
  const ctx = useContext(AppContext);
  return {
    colors: ctx.colors,
    themeMode: ctx.settings.themeMode,
    setThemeMode: ctx.setThemeMode,
  };
}

export function useAppDb(): AppContextValue {
  return useContext(AppContext);
}
