import { supabase } from '../lib/supabaseClient.js'

/**
 * Loans Service
 * Handles all active loan and loan history operations
 */

export const loansService = {
  /**
   * List loans with optional filters
   * @param {Object} filters - { status, toolId, borrowerId, limit, offset }
   * @returns {Promise<{ loans, error, count }>}
   */
  async list({ status, toolId, borrowerId, limit = 50, offset = 0 } = {}) {
    let query = supabase
      .from('loans')
      .select(`
        *,
        tools:tool_id(id, name, image_url, category, owner_id),
        profiles:borrower_id(full_name, avatar_url)
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (status === 'Active') {
      query = query.is('returned_at', null)
    } else if (status === 'Returned') {
      query = query.not('returned_at', 'is', null)
    }
    if (toolId) {
      query = query.eq('tool_id', toolId)
    }
    if (borrowerId) {
      query = query.eq('borrower_id', borrowerId)
    }

    const { data, error, count } = await query
    return { loans: data || [], error, count }
  },

  /**
   * Get a single loan by ID
   * @param {string} id - Loan UUID
   * @returns {Promise<{ loan, error }>}
   */
  async getById(id) {
    const { data, error } = await supabase
      .from('loans')
      .select(`
        *,
        tools:tool_id(id, name, category, image_url, owner_id),
        profiles:borrower_id(full_name, avatar_url)
      `)
      .eq('id', id)
      .single()

    return { loan: data, error }
  },

  /**
   * Record tool return (Tool Owner only)
   * @param {string} id - Loan UUID
   * @param {string} condition_in - 'Good' | 'Fair' | 'Worn' | 'Damaged'
   * @returns {Promise<{ loan, error }>}
   */
  async recordReturn(id, condition_in) {
    const { data, error } = await supabase
      .from('loans')
      .update({
        returned_at: new Date().toISOString().split('T')[0],
        condition_in
      })
      .eq('id', id)
      .select(`
        *,
        tools:tool_id(id, name, image_url, owner_id),
        profiles:borrower_id(full_name, avatar_url)
      `)
      .single()

    // Update tool status back to Available
    if (!error && data) {
      await supabase
        .from('tools')
        .update({ status: 'Available' })
        .eq('id', data.tool_id)

      // Notify borrower
      await this._notifyBorrowerOfReturn(data)
    }

    return { loan: data, error }
  },

  /**
   * Get active loans for tools owned by current user
   * @returns {Promise<{ loans, error }>}
   */
  async getMyToolLoans() {
    const { data: { user }, error: userError } = await supabase.auth.getUser()

    if (userError || !user) {
      return {
        loans: [],
        error: userError || new Error('Not authenticated')
      }
    }

    const { data, error } = await supabase
      .from('loans')
      .select(`
        *,
        tools:tool_id(id, name, image_url),
        profiles:borrower_id(full_name, avatar_url)
      `)
      .eq('tools.owner_id', user.id)
      .is('returned_at', null)
      .order('due_date', { ascending: true })

    return { loans: data || [], error }
  },

  /**
   * Get loan history for tools owned by current user
   * @returns {Promise<{ loans, error }>}
   */
  async getMyToolLoanHistory() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { loans: [], error: new Error('Not authenticated') }

    const { data, error } = await supabase
      .from('loans')
      .select(`
        *,
        tools:tool_id(id, name, image_url),
        profiles:borrower_id(full_name, avatar_url)
      `)
      .eq('tools.owner_id', user.id)
      .not('returned_at', 'is', null)
      .order('returned_at', { ascending: false })

    return { loans: data || [], error }
  },

  /**
   * Get active loans for current borrower
   * @returns {Promise<{ loans, error }>}
   */
  async getMyActiveLoans() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { loans: [], error: new Error('Not authenticated') }

    const { data, error } = await supabase
      .from('loans')
      .select(`
        *,
        tools:tool_id(id, name, category, image_url),
        profiles:borrower_id(full_name, avatar_url)
      `)
      .eq('borrower_id', user.id)
      .is('returned_at', null)
      .order('due_date', { ascending: true })

    return { loans: data || [], error }
  },

  /**
   * Get loan history for current borrower
   * @returns {Promise<{ loans, error }>}
   */
  async getMyLoanHistory() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { loans: [], error: new Error('Not authenticated') }

    const { data, error } = await supabase
      .from('loans')
      .select(`
        *,
        tools:tool_id(id, name, category, image_url),
        profiles:borrower_id(full_name, avatar_url)
      `)
      .eq('borrower_id', user.id)
      .not('returned_at', 'is', null)
      .order('returned_at', { ascending: false })

    return { loans: data || [], error }
  },

  /**
   * Get overdue loans (for notifications/dashboard)
   * @returns {Promise<{ loans, error }>}
   */
  async getOverdueLoans() {
    const today = new Date().toISOString().split('T')[0]

    const { data, error } = await supabase
      .from('loans')
      .select(`
        *,
        tools:tool_id(id, name, image_url, owner_id),
        profiles:borrower_id(full_name, avatar_url)
      `)
      .is('returned_at', null)
      .lt('due_date', today)
      .order('due_date', { ascending: true })

    return { loans: data || [], error }
  },

  /**
   * Notify borrower that tool was returned/accepted (internal)
   * @param {Object} loan - Loan data after return
   */
  async _notifyBorrowerOfReturn(loan) {
    const tool = loan.tools
    if (!tool) return

    await supabase
      .from('notifications')
      .insert({
        user_id: loan.borrower_id,
        type: 'loan_returned',
        title: 'Tool Return Confirmed',
        message: `Your return of "${tool.name}" has been confirmed. Condition: ${loan.condition_in}`,
        related_id: loan.id
      })
  },

  /**
   * List all profiles (Administrator only - RLS enforced)
   * @returns {Promise<{ profiles, error }>}
   */
  async listProfiles() {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role')
    return { profiles: data || [], error }
  }
}
