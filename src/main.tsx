import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './App'
import { PAGES } from './i18n/pages'
import { followLinks, StartAddress, tidyAddress } from './navigation'
import { parseRoute } from './router'
import './styles/index.css'

const root = document.getElementById('root')
if (!root) throw new Error('The page has no #root element')

tidyAddress()
followLinks()

const { page } = parseRoute(window.location.href)
const app = (
  <StrictMode>
    <StartAddress value={PAGES[page].path}>
      <App />
    </StartAddress>
  </StrictMode>
)

// The built pages already hold their content, and React takes it over as it is. The tool only has a
// stand-in there, and an old address such as "/#/model" arrives with the content of another page.
if (root.dataset.page === page && page !== 'tool') hydrateRoot(root, app)
else createRoot(root).render(app)
