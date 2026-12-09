import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// How long findBy and waitFor wait. The default 1 s was sometimes too short for a page
// test while the whole suite runs.
configure({ asyncUtilTimeout: 3000 })
