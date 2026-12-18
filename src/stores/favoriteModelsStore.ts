/**
 * Starred models (01-REQUIREMENTS B3): the user's own short list.
 *
 * Names are the full store names the picker rows carry (provider prefix
 * included), so a star follows the exact backend and not just a label that
 * two providers may share. Persisted: a star survives a restart.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { safeJSONStorage } from '../lib/storage-quota'

/** Enough for a short list; it also stops a runaway toggle loop from growing the file. */
export const FAVORITE_LIMIT = 100

interface FavoriteModelsState {
  /** Newest first. */
  favorites: string[]
  isFavorite: (name: string) => boolean
  toggle: (name: string) => void
  clear: () => void
}

export const useFavoriteModelsStore = create<FavoriteModelsState>()(
  persist(
    (set, get) => ({
      favorites: [],

      isFavorite: (name) => get().favorites.includes(name),

      toggle: (name) =>
        set((state) => ({
          favorites: state.favorites.includes(name)
            ? state.favorites.filter((n) => n !== name)
            : [name, ...state.favorites].slice(0, FAVORITE_LIMIT),
        })),

      clear: () => set({ favorites: [] }),
    }),
    {
      name: 'pny-assistant-favorite-models',
      version: 1,
      storage: safeJSONStorage(),
      partialize: (state) => ({ favorites: state.favorites }),
    },
  ),
)
