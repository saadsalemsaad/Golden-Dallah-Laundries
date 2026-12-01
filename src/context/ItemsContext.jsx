import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'
import { ITEMS, setCustomItemsRegistry } from '../lib/constants'
import toast from 'react-hot-toast'

const ItemsContext = createContext({})

function mapRow(row) {
  return {
    id: row.item_id,
    sec: row.sec,
    ar: row.ar,
    en: row.en || '',
    custom: true,
    active: row.active !== false,
    dbId: row.id,
  }
}

function newItemId() {
  const random = (globalThis.crypto?.randomUUID?.() || `${Date.now()}${Math.random()}`)
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 10)
  return `custom_${random}`
}

export function ItemsProvider({ children }) {
  const { user, branch, isLaundryOwner } = useAuth()
  // Custom items are a HOTEL-only feature (legacy branch accounts), never for laundry owners.
  const canManageItems = Boolean(user && branch && !isLaundryOwner)
  const [customItems, setCustomItems] = useState([])
  const [saving, setSaving] = useState(false)

  const loadCustomItems = useCallback(async () => {
    if (!canManageItems) {
      setCustomItemsRegistry([])
      setCustomItems([])
      return
    }
    const { data, error } = await supabase
      .from('custom_items')
      .select('*')
      .eq('branch', branch)
      .order('created_at', { ascending: true })
    if (error) {
      console.error('Error fetching custom items:', error)
      return
    }
    const mapped = (data || []).map(mapRow)
    setCustomItemsRegistry(mapped)
    setCustomItems(mapped)
  }, [canManageItems, branch])

  useEffect(() => { loadCustomItems() }, [loadCustomItems])

  const baseItems = useMemo(
    () => ITEMS.filter(item => !item.hotelOnly || !isLaundryOwner),
    [isLaundryOwner]
  )

  // Items shown for new entry / prices
  const items = useMemo(
    () => [...baseItems, ...customItems.filter(item => item.active)],
    [baseItems, customItems]
  )

  // Includes archived custom items (for history, settlement, reports)
  const allItems = useMemo(() => [...baseItems, ...customItems], [baseItems, customItems])

  const addCustomItem = useCallback(async ({ ar, en, sec }) => {
    if (!canManageItems) throw new Error('إضافة الأصناف متاحة لقطاع الفنادق فقط')
    const name = String(ar || '').trim()
    if (!name) throw new Error('اسم الصنف مطلوب')
    const exists = items.some(item => item.ar.trim() === name)
    if (exists) throw new Error('يوجد صنف بنفس الاسم')

    setSaving(true)
    try {
      const { data, error } = await supabase
        .from('custom_items')
        .insert({
          branch,
          item_id: newItemId(),
          ar: name,
          en: String(en || '').trim() || null,
          sec: Number(sec) || 3,
        })
        .select()
        .single()
      if (error) throw error
      setCustomItems(current => {
        const next = [...current, mapRow(data)]
        setCustomItemsRegistry(next)
        return next
      })
      toast.success('تمت إضافة الصنف ✅')
      return data
    } finally {
      setSaving(false)
    }
  }, [canManageItems, branch, items])

  const archiveCustomItem = useCallback(async (itemId) => {
    if (!canManageItems) throw new Error('غير مسموح')
    const { error } = await supabase
      .from('custom_items')
      .update({ active: false })
      .eq('branch', branch)
      .eq('item_id', itemId)
    if (error) throw error
    setCustomItems(current => {
      const next = current.map(item => item.id === itemId ? { ...item, active: false } : item)
      setCustomItemsRegistry(next)
      return next
    })
    toast.success('تم حذف الصنف')
  }, [canManageItems, branch])

  return (
    <ItemsContext.Provider value={{
      items,
      allItems,
      customItems,
      canManageItems,
      saving,
      addCustomItem,
      archiveCustomItem,
      reloadCustomItems: loadCustomItems,
    }}>
      {children}
    </ItemsContext.Provider>
  )
}

export const useItems = () => useContext(ItemsContext)
