import React from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import Overview from './views/Overview.jsx'
import ActivityExplorer from './views/ActivityExplorer.jsx'
import TeamCapacity from './views/TeamCapacity.jsx'
import AutomationCatalogue from './views/AutomationCatalogue.jsx'
import TicketIntelligence from './views/TicketIntelligence.jsx'
import ContractEstimator from './views/ContractEstimator.jsx'
import Settings from './views/Settings.jsx'
import AccountDetail from './views/AccountDetail.jsx'
import CloudEstate from './views/CloudEstate.jsx'
import AccountHubView from './views/AccountHubView.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Overview />} />
          <Route path="activities" element={<ActivityExplorer />} />
          <Route path="team" element={<TeamCapacity />} />
          <Route path="cloud-estate" element={<CloudEstate />} />
          <Route path="automation" element={<AutomationCatalogue />} />
          <Route path="tickets" element={<TicketIntelligence />} />
          <Route path="estimator" element={<ContractEstimator />} />
          <Route path="settings" element={<Settings />} />
          <Route path="accounts/:id" element={<AccountDetail />} />
          <Route path="accounts-hub" element={<AccountHubView />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
