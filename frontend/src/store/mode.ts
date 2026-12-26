import { create } from 'zustand'

export type DataMode = 'unknown' | 'live' | 'offline'
export type AiProvider = 'GEMINI' | 'LOCAL_FALLBACK' | 'UNKNOWN'

interface ModeState {
  mode: DataMode
  aiProvider: AiProvider
  setMode: (mode: DataMode, aiProvider?: AiProvider) => void
}

/** Backend connectivity + which AI provider the backend last reported
 *  (Gemini primary, backend scorer labelled "AI matching"). */
export const useModeStore = create<ModeState>()((set) => ({
  mode: 'unknown',
  aiProvider: 'UNKNOWN',
  setMode: (mode, aiProvider) =>
    set((s) => ({ mode, aiProvider: aiProvider ?? s.aiProvider })),
}))
