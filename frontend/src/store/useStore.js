import { create } from 'zustand'

const useStore = create((set, get) => ({
  // ── Data state ─────────────────────────────────────────────
  accounts:         [],
  selectedAccountId: null,
  activities:       [],
  resources:        [],
  automations:      [],
  coefficients:     {},

  // ── UI state ──────────────────────────────────────────────
  editMode:    false,
  sidebarOpen: true,
  toasts:      [],

  // ── Account actions ───────────────────────────────────────
  setAccounts: (accounts) => set({ accounts }),

  setSelectedAccount: (id) => set({ selectedAccountId: id }),

  // ── Data setters ─────────────────────────────────────────
  setActivities:  (activities)  => set({ activities }),
  setResources:   (resources)   => set({ resources }),
  setAutomations: (automations) => set({ automations }),
  setCoefficients:(coefficients)=> set({ coefficients }),

  // ── UI actions ────────────────────────────────────────────
  toggleEditMode:  () => set((state) => ({ editMode: !state.editMode })),
  toggleSidebar:   () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setSidebarOpen:  (open) => set({ sidebarOpen: open }),

  // ── Toast system ──────────────────────────────────────────
  addToast: (message, type = 'info') => {
    const id = Date.now() + Math.random()
    set((state) => ({
      toasts: [...state.toasts, { id, message, type }]
    }))
    // Auto-dismiss after 3.5s
    setTimeout(() => {
      get().removeToast(id)
    }, 3500)
  },

  removeToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id)
    }))
  },

  // ── Computed helpers ──────────────────────────────────────
  getAccountById: (id) => {
    return get().accounts.find((a) => a.id === id) || null
  },

  getActivitiesForAccount: (accountId) => {
    return get().activities.filter((a) =>
      a.account_scopes?.some((s) => s.account_id === accountId && s.in_scope)
    )
  }
}))

export default useStore
