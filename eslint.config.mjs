import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default defineConfig(
  {
    ignores: [
      'node_modules/**',
      'out/**',
      'dist/**',
      'release/**',
      'coverage/**',
      'test-results/**',
      'playwright-report/**',
      'test-fixtures/**',
      '.claude/worktrees/**',
      // the advisor's own walk scripts: git-ignored scratch, written per run (the kit stays linted)
      '.advisor/walks/**',
      // Claude Code workflow scripts: agent(), phase(), log() and args are runtime globals
      '.claude/workflows/**'
    ]
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended]
  },
  {
    // Node scripts (check-pins, check-ac) and config files.
    files: ['**/*.mjs'],
    languageOptions: {
      globals: { process: 'readonly', console: 'readonly', URL: 'readonly' }
    }
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error'
    }
  }
)
