import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { IDLE_TIMEOUT_MS, IDLE_WARNING_MS } from '../lib/constants.js'

/**
 * UI preferences & transient shell state.
 * Persisted: theme, sidebar, balance visibility, notification prefs.
 * Never persisted: idle timers, modal stacks.
 */
export const useUiStore = create(
  persist(
    (set, get) => ({
      theme: 'dark',
      sidebarCollapsed: false,
      mobileNavOpen: false,
      balanceHidden: false,
      online: true,
      lastSyncAt: Date.now(),
      reducedMotion: false,
      idleTimeoutMs: IDLE_TIMEOUT_MS,
      idleWarningMs: IDLE_WARNING_MS,
      pushPermission: 'default',
      currency: 'GHS',
      compactDensity: false,

      setTheme: (theme) => {
        set({ theme })
        const root = document.documentElement
        root.classList.toggle('dark', theme === 'dark')
        root.style.colorScheme = theme
      },
      toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setMobileNav: (open) => set({ mobileNavOpen: open }),
      toggleBalance: () => set((s) => ({ balanceHidden: !s.balanceHidden })),
      setBalanceHidden: (value) => set({ balanceHidden: value }),
      setOnline: (online) => set({ online, lastSyncAt: online ? Date.now() : get().lastSyncAt }),
      setPushPermission: (value) => set({ pushPermission: value }),
      setCurrency: (currency) => set({ currency }),
      setReducedMotion: (value) => set({ reducedMotion: value }),
      setCompactDensity: (value) => set({ compactDensity: value }),
      markSynced: () => set({ lastSyncAt: Date.now() }),
    }),
    {
      name: 'aub.ui',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        theme: s.theme,
        sidebarCollapsed: s.sidebarCollapsed,
        balanceHidden: s.balanceHidden,
        pushPermission: s.pushPermission,
        currency: s.currency,
        reducedMotion: s.reducedMotion,
        compactDensity: s.compactDensity,
        idleTimeoutMs: s.idleTimeoutMs,
      }),
    },
  ),
)
