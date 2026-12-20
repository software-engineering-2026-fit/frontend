const TOKEN_STORAGE_KEY = 'fit_access_token'
const REFRESH_TOKEN_STORAGE_KEY = 'fit_refresh_token'

type RefreshOutcome = 'refreshed' | 'unauthenticated' | 'unavailable'
let refreshInFlight: Promise<RefreshOutcome> | null = null

function readStoredValue(key: string): string | null {
  if (!import.meta.client) {
    return null
  }

  try {
    const persisted = window.localStorage.getItem(key)
    if (persisted) return persisted
  } catch {
    // localStorage can be unavailable in private or restricted contexts.
  }

  try {
    return window.sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function readStoredToken(): string | null {
  return readStoredValue(TOKEN_STORAGE_KEY)
}

function readStoredRefreshToken(): string | null {
  return readStoredValue(REFRESH_TOKEN_STORAGE_KEY)
}

function writeStoredTokens(accessToken: string, refreshToken: string) {
  if (!import.meta.client) {
    return
  }

  let persisted = false
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, accessToken)
    window.localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, refreshToken)
    persisted = true
  } catch {
    // Fall back to sessionStorage below.
  }

  try {
    if (persisted) {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY)
      window.sessionStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY)
    } else {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, accessToken)
      window.sessionStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, refreshToken)
    }
  } catch {
    // Storage can be unavailable in private or restricted contexts.
  }
}

function clearStoredTokens() {
  if (!import.meta.client) {
    return
  }

  for (const key of [TOKEN_STORAGE_KEY, REFRESH_TOKEN_STORAGE_KEY]) {
    try {
      window.localStorage.removeItem(key)
    } catch {
      // Ignore unavailable storage.
    }
    try {
      window.sessionStorage.removeItem(key)
    } catch {
      // Ignore unavailable storage.
    }
  }
}

export interface User {
  id: string
  email: string
  name: string
  is_admin?: boolean
  is_banned?: boolean
}

interface AccessToken {
  access_token: string
  refresh_token: string
  token_type: string
  expires_in?: number
}

export class ApiRequestError extends Error {
  constructor(
    readonly statusCode: number,
    message: string
  ) {
    super(message)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isUser(value: unknown): value is User {
  return (
    isRecord(value)
    && typeof value.id === 'string'
    && typeof value.email === 'string'
    && typeof value.name === 'string'
    && (value.is_admin === undefined || typeof value.is_admin === 'boolean')
    && (value.is_banned === undefined || typeof value.is_banned === 'boolean')
  )
}

function isAccessToken(value: unknown): value is AccessToken {
  return (
    isRecord(value)
    && typeof value.access_token === 'string'
    && value.access_token.length > 0
    && typeof value.refresh_token === 'string'
    && value.refresh_token.length > 0
    && typeof value.token_type === 'string'
    && value.token_type.toLowerCase() === 'bearer'
    && (value.expires_in === undefined
      || (typeof value.expires_in === 'number' && Number.isFinite(value.expires_in)))
  )
}

export async function requestApi(
  apiBaseUrl: string,
  path: string,
  init?: RequestInit
): Promise<unknown> {
  let response: Response

  try {
    response = await fetch(`${apiBaseUrl}${path}`, init)
  } catch (error) {
    throw new Error(
      `Could not connect to ${apiBaseUrl}. Make sure the API is running and allows this frontend origin.`,
      { cause: error }
    )
  }

  let result: unknown
  try {
    result = await response.json()
  } catch {
    result = null
  }

  if (!response.ok) {
    let message: string
    if (isRecord(result) && typeof result.detail === 'string') {
      message = result.detail
    } else if (isRecord(result) && Array.isArray(result.detail)) {
      message = result.detail
        .map((issue) => {
          if (!isRecord(issue) || typeof issue.msg !== 'string') return null
          const location = Array.isArray(issue.loc)
            ? issue.loc.filter((part): part is string | number => typeof part === 'string' || typeof part === 'number').join('.')
            : ''
          return location ? `${location}: ${issue.msg}` : issue.msg
        })
        .filter((issue): issue is string => issue !== null)
        .join('; ') || `The API request failed (${response.status}).`
    } else {
      message = response.status === 401
        ? 'Email or password is incorrect.'
        : `The API request failed (${response.status}).`
    }
    throw new ApiRequestError(response.status, message)
  }

  return result
}

async function fetchCurrentUser(token: string, apiBaseUrl: string): Promise<User> {
  const result = await requestApi(apiBaseUrl, '/auth/me', {
    headers: { authorization: `Bearer ${token}` }
  })

  if (!isUser(result)) {
    throw new Error('The API returned an invalid user profile.')
  }

  return result
}

export function useAuth() {
  const apiBaseUrl = useRuntimeConfig().public.apiBaseUrl
  const user = useState<User | null>('auth-user', () => null)
  const isInitialized = useState('auth-initialized', () => false)
  const isInitializing = useState('auth-initializing', () => false)
  const isSigningIn = useState('auth-signing-in', () => false)
  const isRegistering = useState('auth-registering', () => false)
  const errorMessage = useState<string | null>('auth-error', () => null)

  function getToken(): string | null {
    return readStoredToken()
  }

  async function refreshSession(): Promise<RefreshOutcome> {
    if (refreshInFlight) {
      return refreshInFlight
    }

    refreshInFlight = (async (): Promise<RefreshOutcome> => {
      const refreshToken = readStoredRefreshToken()
      if (!refreshToken) {
        clearStoredTokens()
        user.value = null
        return 'unauthenticated'
      }

      try {
        const result = await requestApi(apiBaseUrl, '/auth/refresh', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken })
        })
        if (!isAccessToken(result)) {
          throw new Error('The API returned an invalid token response.')
        }
        writeStoredTokens(result.access_token, result.refresh_token)
        return 'refreshed'
      } catch (error) {
        if (
          error instanceof ApiRequestError
          && (error.statusCode === 401 || error.statusCode === 403)
        ) {
          const latestRefreshToken = readStoredRefreshToken()
          if (latestRefreshToken && latestRefreshToken !== refreshToken) {
            return 'refreshed'
          }
          clearStoredTokens()
          user.value = null
          return 'unauthenticated'
        }
        return 'unavailable'
      }
    })().finally(() => {
      refreshInFlight = null
    })

    return refreshInFlight
  }

  async function loadCurrentUser(): Promise<User | null> {
    const token = getToken()
    if (token) {
      try {
        return await fetchCurrentUser(token, apiBaseUrl)
      } catch (error) {
        if (!(error instanceof ApiRequestError && error.statusCode === 401)) {
          throw error
        }
      }
    }

    const outcome = await refreshSession()
    if (outcome === 'unauthenticated') {
      return null
    }
    if (outcome === 'unavailable') {
      throw new Error('Could not refresh your session.')
    }
    const refreshedToken = getToken()
    if (!refreshedToken) {
      return null
    }
    try {
      return await fetchCurrentUser(refreshedToken, apiBaseUrl)
    } catch (error) {
      if (error instanceof ApiRequestError && error.statusCode === 401) {
        clearStoredTokens()
        return null
      }
      throw error
    }
  }

  async function initialize() {
    if (!import.meta.client || isInitialized.value || isInitializing.value) {
      return
    }

    isInitializing.value = true
    errorMessage.value = null

    try {
      user.value = await loadCurrentUser()
    } catch (error) {
      if (error instanceof ApiRequestError && (error.statusCode === 401 || error.statusCode === 403)) {
        clearStoredTokens()
        user.value = null
      }
      if (!(error instanceof ApiRequestError && error.statusCode === 401)) {
        errorMessage.value = messageFrom(error)
      }
    } finally {
      isInitialized.value = true
      isInitializing.value = false
    }
  }

  async function authorizedRequest(path: string, init: RequestInit = {}): Promise<unknown> {
    const send = () => {
      const token = getToken()
      if (!token) {
        throw new ApiRequestError(401, 'Your session has expired. Please sign in again.')
      }
      const headers = new Headers(init.headers)
      headers.set('authorization', `Bearer ${token}`)
      return requestApi(apiBaseUrl, path, { ...init, headers })
    }

    try {
      return await send()
    } catch (error) {
      if (!(error instanceof ApiRequestError && error.statusCode === 401)) {
        throw error
      }
      const outcome = await refreshSession()
      if (outcome === 'refreshed') {
        return await send()
      }
      if (outcome === 'unauthenticated') {
        signOut()
        await navigateTo('/login')
      }
      throw error
    }
  }

  async function signIn(email: string, password: string) {
    isSigningIn.value = true
    errorMessage.value = null

    try {
      const form = new URLSearchParams({
        username: email.trim(),
        password
      })
      const token = await requestApi(apiBaseUrl, '/auth/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: form
      })

      if (!isAccessToken(token)) {
        throw new Error('The API returned an invalid access token.')
      }

      const signedInUser = await fetchCurrentUser(token.access_token, apiBaseUrl)
      writeStoredTokens(token.access_token, token.refresh_token)
      user.value = signedInUser
      isInitialized.value = true
      return true
    } catch (error) {
      errorMessage.value = messageFrom(error)
      return false
    } finally {
      isSigningIn.value = false
    }
  }

  async function register(name: string, email: string, password: string) {
    isRegistering.value = true
    errorMessage.value = null

    try {
      const result = await requestApi(apiBaseUrl, '/auth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password
        })
      })

      if (!isUser(result)) {
        throw new Error('The API returned an invalid account profile.')
      }

      return await signIn(email, password)
    } catch (error) {
      errorMessage.value = messageFrom(error)
      return false
    } finally {
      isRegistering.value = false
    }
  }

  function signOut() {
    const refreshToken = readStoredRefreshToken()
    clearStoredTokens()
    user.value = null
    errorMessage.value = null
    if (refreshToken && import.meta.client) {
      void requestApi(apiBaseUrl, '/auth/logout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken })
      }).catch(() => {
        // Logging out locally is enough if the refresh token cannot be revoked.
      })
    }
  }

  async function editUserProfile(name: string) {
    if (!user.value) {
      throw new Error('No user is currently signed in.')
    }

    const result = await authorizedRequest(`/users/edit/username?new_username=${encodeURIComponent(name.trim())}`, {
      method: 'PUT'
    })

    if (isRecord(result) && typeof result.new_username === 'string') {
      user.value = { ...user.value, name: result.new_username }
    }
  }

  async function changePassword(currentPassword: string, newPassword: string) {
    if (!user.value) {
      throw new Error('No user is currently signed in.')
    }

    const result = await authorizedRequest('/auth/password', {
      method: 'PUT',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword
      })
    })
    if (isAccessToken(result)) {
      writeStoredTokens(result.access_token, result.refresh_token)
    }
  }

  async function deleteAccount() {
    if (!user.value) {
      throw new Error('No user is currently signed in.')
    }

    await authorizedRequest('/auth/me', {
      method: 'DELETE'
    })
    signOut()
  }

  return {
    user,
    isInitialized,
    isInitializing,
    isSigningIn,
    isRegistering,
    errorMessage,
    getToken,
    initialize,
    signIn,
    register,
    signOut,
    editUserProfile,
    changePassword,
    deleteAccount,
    authorizedRequest
  }

}



export function messageFrom(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message
  }

  return 'The API returned an unexpected response. Please try again.'
}
