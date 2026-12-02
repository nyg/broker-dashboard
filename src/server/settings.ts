import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'

export interface Settings {
   appKey: string
   authEndpoint: string
   tokenEndpoint: string
   apiUrl: string
   host: string
   port: number
   allowedHosts: string[]
   tokenFile: string
   ordersEnabled: boolean
   degiroFolder: string
}

const DEFAULTS = {
   SAXO_AUTH_ENDPOINT: 'https://live.logonvalidation.net/authorize',
   SAXO_TOKEN_ENDPOINT: 'https://live.logonvalidation.net/token',
   SAXO_API_URL: 'https://gateway.saxobank.com/openapi',
   HOST: '127.0.0.1',
   PORT: '8766',
   ALLOWED_HOSTS: 'localhost,127.0.0.1',
   ORDERS_ENABLED: 'false',
}

type Name = keyof typeof DEFAULTS | 'SAXO_APP_KEY'

const APP_FOLDER = 'broker-dashboard'

function expandHome(path: string) {
   return resolve(path.replace(/^~(?=$|\/)/, homedir()))
}

// The XDG Base Directory spec says to ignore a relative path in these variables.
function xdgHome(env: NodeJS.ProcessEnv, name: 'XDG_DATA_HOME' | 'XDG_STATE_HOME', fallback: string) {
   const path = env[name]?.trim()
   return path && isAbsolute(path) ? path : join(homedir(), fallback)
}

export function loadSettings(env: NodeJS.ProcessEnv = process.env): Settings {
   const value = (name: Name) => env[name]?.trim() || (name === 'SAXO_APP_KEY' ? '' : DEFAULTS[name])
   const path = (name: 'TOKEN_FILE' | 'DEGIRO_FOLDER', fallback: string) => {
      const configured = env[name]?.trim()
      return configured ? expandHome(configured) : fallback
   }
   const appKey = value('SAXO_APP_KEY')
   if (!appKey) {
      throw new Error('SAXO_APP_KEY is not set')
   }
   return {
      appKey,
      authEndpoint: value('SAXO_AUTH_ENDPOINT'),
      tokenEndpoint: value('SAXO_TOKEN_ENDPOINT'),
      apiUrl: value('SAXO_API_URL').replace(/\/$/, ''),
      host: value('HOST'),
      port: Number(value('PORT')),
      allowedHosts: value('ALLOWED_HOSTS').split(',').map(host => host.trim().toLowerCase()).filter(Boolean),
      tokenFile: path('TOKEN_FILE', join(xdgHome(env, 'XDG_STATE_HOME', '.local/state'), APP_FOLDER, 'saxo-tokens.json')),
      ordersEnabled: value('ORDERS_ENABLED') === 'true',
      degiroFolder: path('DEGIRO_FOLDER', join(xdgHome(env, 'XDG_DATA_HOME', '.local/share'), APP_FOLDER, 'degiro')),
   }
}
