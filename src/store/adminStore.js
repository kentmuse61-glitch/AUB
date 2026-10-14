import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { seedAdminSettings } from '../services/mockData.js'

/**
 * Local demo decisions and their audit entries. Mutations are made through
 * services/adminApi.js, which checks the active staff session on every call.
 * TODO: replace with real API — this client-side gate is NOT secure RBAC.
 * The local audit history is editable and cannot be used for compliance.
 */
export const useAdminStore = create(
  persist(
    (set) => ({
      revision: 0,
      audit: [],
      kycDecisions: {},
      creditDecisions: {},
      cardActions: {},
      customerStatus: {},
      ledgerFlags: {},
      settings: seedAdminSettings,

      /** Atomically commit the decision and its audit event in the demo. */
      commit(patch, event) {
        set((s) => ({
          ...patch,
          audit: [event, ...s.audit].slice(0, 1000),
          revision: s.revision + 1,
        }))
      },
    }),
    {
      name: 'aub.admin',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      merge: (saved, current) => ({ ...current, ...saved, settings: { ...seedAdminSettings, ...saved?.settings } }),
    },
  ),
)

export default useAdminStore
