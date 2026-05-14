import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      // The Miden SDK exposes some objects as opaque wasm-bindgen handles
      // whose runtime shape is well-known but not statically typed. We need
      // `any` in a few small places to bridge those.
      '@typescript-eslint/no-explicit-any': 'off',

      // The new "purity" / "set-state-in-effect" rules in react-hooks 7.x
      // are too strict for our use case: we have a number of legitimate
      // async-fetch-on-mount effects and Date.now() reads for live counters
      // that re-render via an explicit setInterval-driven tick. They are
      // intentionally non-pure but produce correct & predictable behavior.
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
      'react-hooks/refs': 'off',

      // We export a couple of helpers alongside React components from
      // context/UI files — fast refresh still works fine for our setup.
      'react-refresh/only-export-components': 'off',
    },
  },
])
