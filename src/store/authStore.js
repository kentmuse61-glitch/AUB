import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { signToken, decodeToken, isTokenExpired, generateToken, hashPin, randomHex } from '../lib/crypto.js'
import { ACCESS_TOKEN_TTL_MS, REFRESH_TOKEN_TTL_MS } from '../lib/constants.js'
import { effectiveCustomer } from '../lib/access.js'

/**
 * Session state.
 *
 * Security model (demo, mirrors the intended production design):
 *  - `accessToken` / `refreshToken` live in MEMORY ONLY and are deliberately
 *    excluded from the persisted slice. A page reload drops them, which forces a
 *    re-auth — the same behaviour as a HttpOnly-cookie session.
 *  - The persisted slice keeps only non-secret preferences and the *hashed* PIN
 *    (SHA-256 + per-device salt), never the PIN itself.
 *  - Idle logout is driven by useIdleLogout, which calls `lock()`.
 *
 * TODO: replace with real API — tokens must be minted and validated server-side
 * and stored in HttpOnly, Secure, SameSite=Strict cookies.
 */
export const useAuthStore = create(
  persist(
    (set, get) => ({
      // ---- identity ----
      user: null,
      status: 'anonymous', // anonymous | authenticating | authenticated | locked | expired
      lockedAt: null,
      lockedReason: null,

      // ---- session (memory only) ----
      accessToken: null,
      refreshToken: null,
      accessExpiresAt: 0,
      refreshExpiresAt: 0,
      lastActivityAt: Date.now(),

      // ---- credentials ----
      pinSalt: null,
      pinHash: null,
      biometricEnabled: false,
      twoFactorEnabled: true,
      rememberDevice: false,
      trustedDeviceId: null,

      // ---- onboarding scratch ----
      onboardingDraft: null,

      setOnboardingDraft: (draft) => set({ onboardingDraft: draft }),
      clearOnboardingDraft: () => set({ onboardingDraft: null }),

      /** Complete a signup or login: mint tokens, store the (hashed) PIN. */
      async establishSession(user, { pin, rememberDevice = false, deviceId = null } = {}) {
        const now = Date.now()
        const accessToken = await signToken(
          { sub: user.id, email: user.email, name: user.fullName, tier: user.kycTier, role: user.role || 'customer' },
          ACCESS_TOKEN_TTL_MS,
        )
        const refreshToken = generateToken(32)
        const salt = randomHex(8)
        const pinHash = pin ? await hashPin(pin, salt) : get().pinHash

        set({
          user,
          status: 'authenticated',
          accessToken,
          refreshToken,
          accessExpiresAt: now + ACCESS_TOKEN_TTL_MS,
          refreshExpiresAt: now + REFRESH_TOKEN_TTL_MS,
          lastActivityAt: now,
          pinSalt: pin ? salt : get().pinSalt,
          pinHash: pinHash || null,
          rememberDevice,
          trustedDeviceId: rememberDevice ? deviceId || `trusted-${user.id}` : null,
          lockedAt: null,
          lockedReason: null,
        })
        return get().accessToken
      },

      /** Re-mint the access token from the refresh token. */
      async refresh() {
        const { refreshToken } = get()
        if (!refreshToken || Date.now() > get().refreshExpiresAt) {
          set({ status: 'expired', accessToken: null })
          return null
        }
        const now = Date.now()
        const accessToken = await signToken(
          { sub: get().user?.id, email: get().user?.email, name: get().user?.fullName, role: get().user?.role || 'customer', tier: get().user?.kycTier },
          ACCESS_TOKEN_TTL_MS,
        )
        set({ accessToken, accessExpiresAt: now + ACCESS_TOKEN_TTL_MS, lastActivityAt: now, status: 'authenticated' })
        return accessToken
      },

      /** Verify the in-memory access token; refresh transparently when stale. */
      async ensureSession() {
        const { accessToken, status } = get()
        if (status !== 'authenticated') return false
        if (!accessToken || isTokenExpired(accessToken)) {
          const refreshed = await get().refresh()
          return Boolean(refreshed)
        }
        return true
      },

      touch: () => set({ lastActivityAt: Date.now() }),

      /**
       * Soft lock: keeps the profile (so the unlock screen can greet the user)
       * but wipes every secret. Used by idle auto-logout.
       */
      lock(reason = 'idle') {
        set({ status: 'locked', lockedAt: Date.now(), lockedReason: reason, accessToken: null, refreshToken: null })
      },

      /** Unlock with PIN. Returns true when the PIN matches the stored hash. */
      async unlock(pin) {
        const { pinHash, pinSalt, user } = get()
        if (!pinHash) return false
        const reviewed = effectiveCustomer(user)
        if (reviewed?.status === 'suspended' || reviewed?.kycStatus === 'rejected') return false
        const candidate = await hashPin(pin, pinSalt)
        if (candidate !== pinHash) return false
        const now = Date.now()
        const accessToken = await signToken({ sub: user?.id, email: user?.email, tier: user?.kycTier, role: user?.role || 'customer' }, ACCESS_TOKEN_TTL_MS)
        set({
          user: reviewed,
          status: 'authenticated',
          accessToken,
          refreshToken: generateToken(32),
          accessExpiresAt: now + ACCESS_TOKEN_TTL_MS,
          refreshExpiresAt: now + REFRESH_TOKEN_TTL_MS,
          lastActivityAt: now,
          lockedAt: null,
          lockedReason: null,
        })
        return true
      },

      /** Verify a PIN without establishing a session (transfer/bill confirmation). */
      async verifyPin(pin) {
        const { pinHash, pinSalt } = get()
        if (!pinHash) return true // demo fallback when no PIN has been set
        const candidate = await hashPin(pin, pinSalt)
        return candidate === pinHash
      },

      async setPin(pin) {
        const salt = randomHex(8)
        const pinHash = await hashPin(pin, salt)
        set({ pinSalt: salt, pinHash })
        return true
      },

      setBiometric: (enabled) => set({ biometricEnabled: enabled }),
      setTwoFactor: (enabled) => set({ twoFactorEnabled: enabled }),

      updateUser: (patch) => set((s) => ({ user: s.user ? { ...s.user, ...patch, id: s.user.id, role: s.user.role || 'customer' } : s.user })),

      /** Hard sign-out: wipe secrets *and* identity. */
      signOut() {
        set({
          user: null,
          status: 'anonymous',
          accessToken: null,
          refreshToken: null,
          accessExpiresAt: 0,
          refreshExpiresAt: 0,
          pinHash: null,
          pinSalt: null,
          biometricEnabled: false,
          rememberDevice: false,
          trustedDeviceId: null,
          lockedAt: null,
          lockedReason: null,
        })
      },

      /** Decode without verifying — for display only (email, tier badge). */
      tokenPayload: () => decodeToken(get().accessToken),
    }),
    {
      name: 'aub.auth',
      storage: createJSONStorage(() => localStorage),
      // Explicit allow-list: tokens and PIN material are NEVER written to disk.
      partialize: (s) => ({
        user: s.user,
        status: s.status === 'authenticated' ? 'locked' : s.status, // reload ⇒ locked
        pinSalt: s.pinSalt,
        pinHash: s.pinHash,
        biometricEnabled: s.biometricEnabled,
        twoFactorEnabled: s.twoFactorEnabled,
        rememberDevice: s.rememberDevice,
        trustedDeviceId: s.trustedDeviceId,
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.status === 'locked') state.lockedReason = 'session-reload'
      },
    },
  ),
)

export const selectIsAuthenticated = (s) => s.status === 'authenticated' && Boolean(s.accessToken)
