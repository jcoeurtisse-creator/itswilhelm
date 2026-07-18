import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useState } from 'react';

export const palettes = {
  bureau: {
    background: '#000000',
    surface: '#1C1C1E',
    text: '#FFFFFF',
    textSecondary: '#A1A1A6',
    accent: '#0A84FF',
    border: '#3A3A3C',
    navBtnBg: '#242426',
    sidebarBg: '#1E1E1E',
    sidebarSelected: '#333333',
  },
  chantier: {
    background: '#F2F2F7',
    surface: '#FFFFFF',
    text: '#000000',
    textSecondary: '#3A3A3C',
    accent: '#0A84FF',
    border: '#E5E5EA',
    navBtnBg: '#E5E5EA',
    sidebarBg: '#FFFFFF',
    sidebarSelected: '#E5E5EA',
  },
};

export type ThemeMode = 'bureau' | 'chantier';
export type ThemePalette = typeof palettes.bureau;

interface ThemeContextType {
  theme: ThemePalette;
  themeMode: ThemeMode;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeMode, setThemeMode] = useState<ThemeMode>('bureau');

  useEffect(() => {
    AsyncStorage.getItem('themeMode').then((saved) => {
      if (saved === 'bureau' || saved === 'chantier') setThemeMode(saved);
    });
  }, []);

  const toggleTheme = () => {
    const next: ThemeMode = themeMode === 'bureau' ? 'chantier' : 'bureau';
    setThemeMode(next);
    AsyncStorage.setItem('themeMode', next);
  };

  return (
    <ThemeContext.Provider value={{ theme: palettes[themeMode], themeMode, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme doit être utilisé dans un AppThemeProvider');
  return ctx;
}
