import { supabase } from '../lib/supabaseClient.js'

/**
 * Notifications Service
 * Handles all notification operations
 */

export const notificationsService = {
  /**
   * List notifications for current user
   * @param {Object} options - { unreadOnly, limit, offset }
   * @returns {Promise<{ notifications, error, count }>}
   */
  async list({ unreadOnly = false, limit = 50, offset = 0 } = {}) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { notifications: [], error: new Error('Not authenticated') }

    let query = supabase
      .from('notifications')
      .select('*', { count: 'exact' })
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (unreadOnly) {
      query = query.eq('read', false)
    }

    const { data, error, count } = await query
    return { notifications: data || [], error, count }
  },

  /**
   * Get unread notification count for current user
   * @returns {Promise<{ count, error }>}
   */
  async getUnreadCount() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { count: 0, error: new Error('Not authenticated') }

    const { count, error } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('read', false)

    return { count: count || 0, error }
  },

  /**
   * Mark notification as read
   * @param {string} id - Notification UUID
   * @returns {Promise<{ notification, error }>}
   */
  async markAsRead(id) {
    const { data, error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('id', id)
      .select()
      .single()

    return { notification: data, error }
  },

  /**
   * Mark all notifications as read for current user
   * @returns {Promise<{ error }>}
   */
  async markAllAsRead() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: new Error('Not authenticated') }

    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', user.id)
      .eq('read', false)

    return { error }
  },

  /**
   * Delete a notification
   * @param {string} id - Notification UUID
   * @returns {Promise<{ error }>}
   */
  async delete(id) {
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', id)

    return { error }
  },

  /**
   * Subscribe to real-time notifications
   * @param {Function} callback - (notification) => void
   * @returns {Object} - { unsubscribe }
   */
  subscribe(callback) {
    let channel = null
    let cancelled = false

    // supabase.auth.getUser() is async, so resolve the user first
    // before creating the real-time channel.
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return

      channel = supabase
        .channel('notifications')
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${user.id}`
          },
          (payload) => {
            callback(payload.new)
          }
        )
        .subscribe()
    })()

    return {
      unsubscribe: () => {
        cancelled = true
        if (channel) {
          supabase.removeChannel(channel)
        }
      }
    }
  }
}
