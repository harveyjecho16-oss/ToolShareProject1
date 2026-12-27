import { supabase } from '../lib/supabaseClient.js'

/**
 * Tools Service
 * Handles all tool/equipment related operations
 */

export const toolsService = {
  /**
   * List tools with optional filters
   * @param {Object} filters - { category, status, search, ownerId, limit, offset }
   * @returns {Promise<{ tools, error, count }>}
   */
  async list({ category, status, search, ownerId, limit = 50, offset = 0 } = {}) {
    let query = supabase
      .from('tools')
      .select('*, profiles:owner_id(full_name)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (category && category !== 'All') {
      query = query.eq('category', category)
    }
    if (status && status !== 'All') {
      query = query.eq('status', status)
    }
    if (search) {
      query = query.ilike('name', `%${search}%`)
    }
    if (ownerId) {
      query = query.eq('owner_id', ownerId)
    }

    const { data, error, count } = await query
    return { tools: data || [], error, count }
  },

  /**
   * Get a single tool by ID
   * @param {string} id - Tool UUID
   * @returns {Promise<{ tool, error }>}
   */
  async getById(id) {
    const { data, error } = await supabase
      .from('tools')
      .select('*, profiles:owner_id(full_name, avatar_url)')
      .eq('id', id)
      .single()

    return { tool: data, error }
  },

  /**
   * Create a new tool (Tool Owner only)
   * @param {Object} tool - { name, category, description, condition, image_url }
   * @returns {Promise<{ tool, error }>}
   */
  async create({ name, category, description, condition, image_url }) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { tool: null, error: new Error('Not authenticated') }

    const { data, error } = await supabase
      .from('tools')
      .insert({
        owner_id: user.id,
        name,
        category,
        description,
        condition: condition || 'Good',
        status: 'Available',
        image_url
      })
      .select()
      .single()

    return { tool: data, error }
  },

  /**
   * Update a tool (Tool Owner only)
   * @param {string} id - Tool UUID
   * @param {Object} updates - { name, category, description, condition, status, image_url }
   * @returns {Promise<{ tool, error }>}
   */
  async update(id, updates) {
    const { data, error } = await supabase
      .from('tools')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    return { tool: data, error }
  },

  /**
   * Delete a tool (Tool Owner only)
   * @param {string} id - Tool UUID
   * @returns {Promise<{ error }>}
   */
  async delete(id) {
    const { error } = await supabase
      .from('tools')
      .delete()
      .eq('id', id)

    return { error }
  },

  /**
   * Update tool status (internal use for request/loan flow)
   * @param {string} id - Tool UUID
   * @param {string} status - 'Available' | 'Borrowed' | 'Requested'
   * @returns {Promise<{ tool, error }>}
   */
  async updateStatus(id, status) {
    const { data, error } = await supabase
      .from('tools')
      .update({ status })
      .eq('id', id)
      .select()
      .single()

    return { tool: data, error }
  },

  /**
   * Get tools owned by current user
   * @returns {Promise<{ tools, error }>}
   */
  async getMyTools() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { tools: [], error: new Error('Not authenticated') }

    const { data, error } = await supabase
      .from('tools')
      .select('*')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false })

    return { tools: data || [], error }
  },

  /**
   * Upload tool image to Supabase Storage
   * @param {File} file - Image file
   * @param {string} toolId - Tool UUID (used for filename)
   * @returns {Promise<{ url, error }>}
   */
  async uploadImage(file, toolId) {
    const fileExt = file.name.split('.').pop()
    const fileName = `${toolId}-${Date.now()}.${fileExt}`
    const filePath = `tools/${fileName}`

    const { error: uploadError } = await supabase.storage
      .from('tool-images')
      .upload(filePath, file, { upsert: true })

    if (uploadError) return { url: null, error: uploadError }

    const { data: { publicUrl } } = supabase.storage
      .from('tool-images')
      .getPublicUrl(filePath)

    return { url: publicUrl, error: null }
  },

  /**
   * Delete tool image from storage
   * @param {string} imageUrl - Full public URL
   * @returns {Promise<{ error }>}
   */
  async deleteImage(imageUrl) {
    const url = new URL(imageUrl)
    const pathParts = url.pathname.split('/tool-images/')
    if (pathParts.length < 2) return { error: new Error('Invalid image URL') }

    const filePath = pathParts[1]
    const { error } = await supabase.storage
      .from('tool-images')
      .remove([filePath])

    return { error }
  }
}
