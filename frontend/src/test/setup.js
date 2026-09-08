import '@testing-library/jest-dom/vitest'
import { vi } from 'vitest'

window.scrollTo = vi.fn()
window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
