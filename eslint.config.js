import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // `const { id: _id, ...rest } = obj` è il modo idiomatico per omettere campi.
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    // Test e script Node: globals Node (Buffer, process, …)
    files: ['tests/**/*.js', 'supabase/**/*.js'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
])
