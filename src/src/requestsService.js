import { supabase } from '../lib/supabaseClient.js'

/**
 * Requests Service
 * Handles all borrow request operations
 */

export const requestsService = {
  /**
   * List requests with optional filters
   * @param {Object} filters - { status, toolId, borrowerId, limit, offset }
   * @returns {Promise<{ requests, error, count }>}
   */
  async list({ status, toolId, borrowerId, limit = 50, offset = 0 } = {}) {
    let query = supabase
      .from('requests')
      .select(`
        *,
        tools:tool_id(id, name, image_url, owner_id),
        profiles:borrower_id(full_name, avatar_url)
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (status && status !== 'All') {
      query = query.eq('status', status)
    }
    if (toolId) {
      query = query.eq('tool_id', toolId)
    }
    if (borrowerId) {
      query = query.eq('borrower_id', borrowerId)
    }

    const { data, error, count } = await query
    return { requests: data || [], error, count }
  },

  /**
   * Get a single request by ID
   * @param {string} id - Request UUID
   * @returns {Promise<{ request, error }>}
   */
  async getById(id) {
    const { data, error } = await supabase
      .from('requests')
      .select(`
        *,
        tools:tool_id(id, name, category, image_url, owner_id, status),
        profiles:borrower_id(full_name, avatar_url)
      `)
      .eq('id', id)
      .single()

    return { request: data, error }
  },

  /**
   * Create a new borrow request (Borrower only)
   * @param {Object} request - { tool_id, borrow_date, return_date }
   * @returns {Promise<{ request, error }>}
   */
  async create({ tool_id, borrow_date, return_date }) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { request: null, error: new Error('Not authenticated') }

    const { data, error } = await supabase
      .from('requests')
      .insert({
        tool_id,
        borrower_id: user.id,
        borrow_date,
        return_date,
        status: 'Pending'
      })
      .select(`
        *,
        tools:tool_id(id, name, image_url, owner_id),
        profiles:borrower_id(full_name, avatar_url)
      `)
      .single()

    // Create notification for tool owner
    if (!error && data) {
      await this._notifyToolOwner(data)
    }

    return { request: data, error }
  },

  /**
   * Update request status - Approve/Reject (Tool Owner only)
   * @param {string} id - Request UUID
   * @param {string} status - 'Approved' | 'Rejected'
   * @returns {Promise<{ request, error }>}
   */
  async updateStatus(id, status) {
    const { data, error } = await supabase
      .from('requests')
      .update({ status })
      .eq('id', id)
      .select(`
        *,
        tools:tool_id(id, name, image_url, owner_id),
        profiles:borrower_id(full_name, avatar_url)
      `)
      .single()

    // If approved, create a loan record
    if (!error && data && status === 'Approved') {
      await this._createLoanFromRequest(data)
    }

    // Create notification for borrower
    if (!error && data) {
      await this._notifyBorrower(data)
    }

    return { request: data, error }
  },

  /**
   * Cancel a request (Borrower only, only if Pending)
   * @param {string} id - Request UUID
   * @returns {Promise<{ error }>}
   */
  async cancel(id) {
    const { error } = await supabase
      .from('requests')
      .delete()
      .eq('id', id)
      .eq('status', 'Pending')

    return { error }
  },

  /**
   * Get requests for tools owned by current user
   * @returns {Promise<{ requests, error }>}
   */
  async getMyToolRequests() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { requests: [], error: new Error('Not authenticated') }

    const { data, error } = await supabase
      .from('requests')
      .select(`
        *,
        tools:tool_id(id, name, image_url),
        profiles:borrower_id(full_name, avatar_url)
      `)
      .eq('tools.owner_id', user.id)
      .order('created_at', { ascending: false })

    return { requests: data || [], error }
  },

  /**
   * Get requests made by current user
   * @returns {Promise<{ requests, error }>}
   */
  async getMyRequests() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { requests: [], error: new Error('Not authenticated') }

    const { data, error } = await supabase
      .from('requests')
      .select(`
        *,
        tools:tool_id(id, name, category, image_url, status),
        profiles:borrower_id(full_name, avatar_url)
      `)
      .eq('borrower_id', user.id)
      .order('created_at', { ascending: false })

    return { requests: data || [], error }
  },

  /**
   * Create loan from approved request (internal)
   * @param {Object} request - Approved request with tool and borrower info
   * @returns {Promise<{ loan, error }>}
   */
  async _createLoanFromRequest(request) {
    const { error } = await supabase
      .from('loans')
      .insert({
        tool_id: request.tool_id,
        borrower_id: request.borrower_id,
        request_id: request.id,
        borrow_date: request.borrow_date,
        due_date: request.return_date,
        condition_out: 'Good'
      })

    // Update tool status to Borrowed
    if (!error) {
      await supabase
        .from('tools')
        .update({ status: 'Borrowed' })
        .eq('id', request.tool_id)
    }

    return { error }
  },

  /**
   * Notify tool owner of new request (internal)
   * @param {Object} request - New request data
   */
  async _notifyToolOwner(request) {
    const tool = request.tools
    if (!tool?.owner_id) return

    const { error } = await supabase
      .from('notifications')
      .insert({
        user_id: tool.owner_id,
        type: 'new_request',
        title: 'New Borrow Request',
        message: `${request.profiles?.full_name || 'Someone'} wants to borrow "${tool.name}"`,
        related_id: request.id
      })
    if (error) console.warn('[notifications] failed to insert notification:', error.message || error)
  },

  /**
   * Notify borrower of request status change (internal)
   * @param {Object} request - Updated request data
   */
  async _notifyBorrower(request) {
    const tool = request.tools
    const statusText = request.status === 'Approved' ? 'approved' : 'rejected'

    await supabase
      .from('notifications')
      .insert({
        user_id: request.borrower_id,
        type: 'request_update',
        title: `Request ${statusText.charAt(0).toUpperCase() + statusText.slice(1)}`,
        message: `Your request for "${tool?.name || 'the tool'}" was ${statusText}.`,
        related_id: request.id
      })
  }
}
