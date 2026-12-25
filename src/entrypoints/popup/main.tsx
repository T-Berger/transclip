import product from '../../../starter.config.json'
import { App } from '@/App'
import { renderPage } from '@/lib/render'

renderPage(product.name, <App />)
