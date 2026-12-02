import { homedir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { loadSettings } from './settings.ts'

const APP_KEY = { SAXO_APP_KEY: 'app' }

describe('loadSettings', () => {
   it('keeps the Saxo login in XDG state and DEGIRO files in XDG data', () => {
      // Given
      const env = { ...APP_KEY, XDG_STATE_HOME: '/state', XDG_DATA_HOME: '/data' }

      // When
      const settings = loadSettings(env)

      // Then
      expect(settings.tokenFile).toBe('/state/broker-dashboard/saxo-tokens.json')
      expect(settings.degiroFolder).toBe('/data/broker-dashboard/degiro')
   })

   it('falls back to the XDG default folders when the variables are unset', () => {
      // When
      const settings = loadSettings(APP_KEY)

      // Then
      expect(settings.tokenFile).toBe(join(homedir(), '.local/state/broker-dashboard/saxo-tokens.json'))
      expect(settings.degiroFolder).toBe(join(homedir(), '.local/share/broker-dashboard/degiro'))
   })

   it('ignores a relative XDG folder', () => {
      // Given
      const env = { ...APP_KEY, XDG_STATE_HOME: 'state', XDG_DATA_HOME: './data' }

      // When
      const settings = loadSettings(env)

      // Then
      expect(settings.tokenFile).toBe(join(homedir(), '.local/state/broker-dashboard/saxo-tokens.json'))
      expect(settings.degiroFolder).toBe(join(homedir(), '.local/share/broker-dashboard/degiro'))
   })

   it('prefers TOKEN_FILE and DEGIRO_FOLDER, expanding ~', () => {
      // Given
      const env = { ...APP_KEY, XDG_STATE_HOME: '/state', TOKEN_FILE: '~/tokens.json', DEGIRO_FOLDER: '/srv/degiro' }

      // When
      const settings = loadSettings(env)

      // Then
      expect(settings.tokenFile).toBe(join(homedir(), 'tokens.json'))
      expect(settings.degiroFolder).toBe('/srv/degiro')
   })
})
