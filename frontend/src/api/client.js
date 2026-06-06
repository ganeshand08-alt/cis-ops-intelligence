import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json'
  }
})

// ── Request interceptor ──────────────────────────────────────
api.interceptors.request.use(
  (config) => config,
  (error) => Promise.reject(error)
)

// ── Response interceptor ─────────────────────────────────────
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const msg = error?.response?.data?.detail || error.message || 'An API error occurred'
    return Promise.reject(new Error(msg))
  }
)

// ── Accounts ─────────────────────────────────────────────────
export const getAccounts       = ()           => api.get('/accounts')
export const createAccount     = (data)       => api.post('/accounts', data)
export const updateAccount     = (id, data)   => api.patch(`/accounts/${id}`, data)
export const getAccount        = (id)         => api.get(`/accounts/${id}`)
export const getAccountSummary = (id)         => api.get(`/accounts/${id}/summary`)

// ── Activities ───────────────────────────────────────────────
export const getActivities        = (params)                     => api.get('/activities', { params })
export const updateActivityScope  = (activityId, accountId, inScope) =>
  api.patch(`/activities/${activityId}/scope`, { account_id: accountId, in_scope: inScope })

// ── Resources ────────────────────────────────────────────────
export const getResources    = (params)     => api.get('/resources', { params })
export const createResource  = (data)       => api.post('/resources', data)
export const updateResource  = (id, data)   => api.patch(`/resources/${id}`, data)
export const deleteResource  = (id)         => api.delete(`/resources/${id}`)

// ── Cloud Estate ─────────────────────────────────────────────
export const getCloudEstate    = (accountId)                          => api.get(`/cloud-estate/${accountId}`)
export const updateCloudEstate = (accountId, resourceTypeId, quantity) =>
  api.patch(`/cloud-estate/${accountId}/${resourceTypeId}`, { quantity })

// ── Automations ──────────────────────────────────────────────
export const getAutomations           = (params)                   => api.get('/automations', { params })
export const createAutomation         = (data)                     => api.post('/automations', data)
export const updateAutomation         = (id, data)                 => api.patch(`/automations/${id}`, data)
export const deleteAutomation         = (id)                       => api.delete(`/automations/${id}`)
export const linkAutomationActivity   = (automationId, activityId) =>
  api.post(`/automations/${automationId}/link-activity`, { activity_id: activityId })
export const unlinkAutomationActivity = (automationId, activityId) =>
  api.delete(`/automations/${automationId}/link-activity/${activityId}`)
export const updateAutomationROI      = (automationId, data)       =>
  api.put(`/automations/${automationId}/roi`, data)
export const linkAutomationAccount    = (automationId, accountId)  =>
  api.post(`/automations/${automationId}/accounts/${accountId}`)
export const unlinkAutomationAccount  = (automationId, accountId)  =>
  api.delete(`/automations/${automationId}/accounts/${accountId}`)

// ── Tickets ──────────────────────────────────────────────────
export const getTickets    = (accountId)       => api.get(`/tickets/${accountId}`)
export const updateTickets = (accountId, data) => api.put(`/tickets/${accountId}`, data)

// ── Estimation ───────────────────────────────────────────────
export const getEstimate       = (body)         => api.post('/estimate', body)
export const tuneCoefficients  = ()             => api.post('/coefficients/tune')
export const getCoefficients   = ()             => api.get('/coefficients')
export const updateCoefficient = (key, value)   => api.patch(`/coefficients/${key}`, { value })

// ── Import ───────────────────────────────────────────────────
export const importExcel      = (formData) => api.post('/import/excel', formData, {
  headers: { 'Content-Type': 'multipart/form-data' }
})
export const confirmImport    = (importId) => api.post(`/import/excel/${importId}/confirm`)
export const getImportHistory = ()         => api.get('/import/history')

// Simple per-account import (Account_<name>.xlsx template)
export const importAccount        = (formData) => api.post('/import/account', formData, {
  headers: { 'Content-Type': 'multipart/form-data' }
})
export const confirmAccountImport = (importId) => api.post(`/import/account/${importId}/confirm`)

// Ticket-data-only import (simple per-account template)
export const importTicketData    = (formData) => api.post('/import/ticket-data', formData, {
  headers: { 'Content-Type': 'multipart/form-data' }
})
export const confirmTicketImport = (importId) => api.post(`/import/ticket-data/${importId}/confirm`)

// ── Band Rates ────────────────────────────────────────────────
export const getBandRates   = ()              => api.get('/band-rates')
export const updateBandRate = (band, data)    => api.patch(`/band-rates/${band}`, data)

// ── Export ────────────────────────────────────────────────────
// Returns a binary blob — caller must pass { responseType: 'blob' } or handle manually
export const exportExcel = (params) => api.get('/export/excel', {
  params,
  responseType: 'blob',
})

// Template downloads — both return binary blobs
export const downloadTicketTemplate  = (accountId) => api.get('/export/template/tickets', {
  params: accountId ? { account_id: accountId } : {},
  responseType: 'blob',
})
export const downloadAccountTemplate = (accountId) => api.get('/export/template/account', {
  params: accountId ? { account_id: accountId } : {},
  responseType: 'blob',
})

export default api
