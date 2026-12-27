import { supabase } from '../lib/supabaseClient.js'

/**
 * Authentication Service
 * Handles all auth-related operations with Supabase
 */

// Helper to convert Supabase errors to user-friendly messages
function getUserFriendlyError(error) {
  if (!error) return 'An unknown error occurred'

  const message = error.message || String(error)

  // Network errors
  if (message.includes('fetch') || message.includes('network') || message.includes('Failed to fetch') || message.includes('NetworkError')) {
    return 'Network error. Please check your internet connection and try again.'
  }

  // Supabase-specific error codes
  if (error.code) {
    switch (error.code) {
      case 'email_not_confirmed':
        return 'Please check your email and click the confirmation link before signing in.'
      case 'invalid_credentials':
      case 'email_address_invalid':
        return 'Invalid email or password. Please try again.'
      case 'weak_password':
        return 'Password is too weak. Please use at least 8 characters.'
      case 'user_already_exists':
      case 'email_address_exists':
        return 'An account with this email already exists. Try signing in instead.'
      case 'signup_disabled':
        return 'Sign up is currently disabled. Please contact support.'
      case 'too_many_requests':
        return 'Too many attempts. Please wait a moment and try again.'
      default:
        // Return the original message for other codes
        return message
    }
  }

  // Fallback to original message
  return message
}

export const authService = {
  /**
   * Sign up a new user
   * @param {Object} params - { email, password, fullName, role }
   * @returns {Promise<{ user, profile, error }>}
   */
  async signUp({ email, password, fullName, role }) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          role: role // 'Borrower' or 'Tool Owner'
        },
        emailRedirectTo: `${window.location.origin}/auth/callback`
      }
    })

    if (error) return { user: null, profile: null, error: getUserFriendlyError(error) }

    // Supabase returns user with empty identities array when email already exists and confirmation is enabled
    if (data?.user && data.user.identities && data.user.identities.length === 0) {
      return { user: null, profile: null, error: 'An account with this email already exists. Try signing in instead.' }
    }

    // Profile is auto-created via database trigger
    // If email confirmation is required, no session is returned; skip profile fetch
    let profile = null
    if (data.session) {
      // Wait a moment for trigger to complete, then fetch profile
      await new Promise(r => setTimeout(r, 500))
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single()
      if (profileError) {
        return { user: null, profile: null, error: getUserFriendlyError(profileError) }
      }
      profile = profileData
    }

    return { user: data.user, profile, error: null }
  },

  /**
   * Sign in with email and password
   * @param {Object} params - { email, password }
   * @returns {Promise<{ user, profile, error }>}
   */
  async signIn({ email, password }) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    })

    if (error) return { user: null, profile: null, error: getUserFriendlyError(error) }

    // Fetch profile
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .single()

    if (profileError) return { user: data.user, profile: null, error: getUserFriendlyError(profileError) }

    return { user: data.user, profile, error: null }
  },

  /**
   * Sign out current user
   * @returns {Promise<{ error }>}
   */
  async signOut() {
    const { error } = await supabase.auth.signOut()
    return { error: error ? getUserFriendlyError(error) : null }
  },

  /**
   * Get current session/user
   * @returns {Promise<{ user, profile, error }>}
   */
  async getCurrentUser() {
    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) return { user: null, profile: null, error: userError ? getUserFriendlyError(userError) : null }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    return { user, profile, error: profileError ? getUserFriendlyError(profileError) : null }
  },

  /**
   * Update user profile
   * @param {Object} updates - { full_name, avatar_url }
   * @returns {Promise<{ profile, error }>}
   */
  async updateProfile(updates) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { profile: null, error: new Error('Not authenticated') }

    const { data: profile, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', user.id)
      .select()
      .single()

    return { profile, error: error ? getUserFriendlyError(error) : null }
  },

  /**
   * Request password reset email
   * @param {string} email
   * @returns {Promise<{ error }>}
   */
  async requestPasswordReset(email) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`
    })
    return { error: error ? getUserFriendlyError(error) : null }
  },

  /**
   * Update password (after reset)
   * @param {string} newPassword
   * @returns {Promise<{ error }>}
   */
  async updatePassword(newPassword) {
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    return { error: error ? getUserFriendlyError(error) : null }
  },

  /**
   * Listen for auth state changes
   * @param {Function} callback - (event, session) => void
   * @returns {Object} - { unsubscribe }
   */
  onAuthStateChange(callback) {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(callback)
    return { unsubscribe: () => subscription.unsubscribe() }
  }
}
