// What the PNYdive screen remembers: whether it should be running, which local
// model it drives, and that the user agreed to let it control the desktop.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { safeJSONStorage } from '../lib/storage-quota'
import { PNYDIVE_DEFAULT_ENDPOINT, PNYDIVE_DEFAULT_MODEL, type PnyDiveProvider } from '../api/pny-dive'

interface PnyDiveState {
  /** The user's intent: start it when the screen opens, stop it when they stop it. */
  enabled: boolean
  provider: PnyDiveProvider
  model: string
  endpoint: string
  /** When the "it can control this desktop" question was answered yes. */
  consentAt: number | null
  setEnabled: (on: boolean) => void
  setProvider: (provider: PnyDiveProvider) => void
  setModel: (model: string) => void
  setEndpoint: (endpoint: string) => void
  giveConsent: (at: number) => void
}

export const usePnyDiveStore = create<PnyDiveState>()(
  persist(
    (set) => ({
      enabled: false,
      provider: 'local',
      model: PNYDIVE_DEFAULT_MODEL,
      endpoint: PNYDIVE_DEFAULT_ENDPOINT,
      consentAt: null,
      setEnabled: (on) => set({ enabled: on }),
      setProvider: (provider) => set({ provider }),
      setModel: (model) => set({ model }),
      setEndpoint: (endpoint) => set({ endpoint }),
      giveConsent: (at) => set({ consentAt: at }),
    }),
    {
      name: 'pny-assistant-pnydive',
      storage: safeJSONStorage(),
      partialize: (state) => ({
        enabled: state.enabled,
        provider: state.provider,
        model: state.model,
        endpoint: state.endpoint,
        consentAt: state.consentAt,
      }),
    },
  ),
)
