import { useState, useEffect } from 'react'
import { SECTIONS } from '../lib/constants'
import { useLaundry } from '../hooks/useLaundry'
import { useItems } from '../context/ItemsContext'
import toast from 'react-hot-toast'

const EMPTY_FORM = { ar: '', en: '', sec: 3 }

function AddItemModal({ onClose, onSubmit, saving }) {
  const [form, setForm] = useState(EMPTY_FORM)

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      await onSubmit(form)
      onClose()
    } catch (err) {
      toast.error(err.message || 'تعذر إضافة الصنف')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-xl shadow-xl p-5 space-y-4"
      >
        <div>
          <h2 className="text-lg font-bold text-slate-800">إضافة صنف جديد</h2>
          <p className="text-xs text-slate-500 mt-0.5">سيظهر الصنف في الإدخال اليومي والأسعار والتسوية</p>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">اسم الصنف (عربي) *</label>
          <input
            autoFocus required maxLength={60}
            value={form.ar}
            onChange={e => setForm(f => ({ ...f, ar: e.target.value }))}
            placeholder="مثال: روب حمام"
            className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">الاسم بالإنجليزي (اختياري)</label>
          <input
            dir="ltr" maxLength={60}
            value={form.en}
            onChange={e => setForm(f => ({ ...f, en: e.target.value }))}
            placeholder="Bathrobe"
            className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">القسم</label>
          <select
            value={form.sec}
            onChange={e => setForm(f => ({ ...f, sec: Number(e.target.value) }))}
            className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
            {SECTIONS.map(sec => <option key={sec.id} value={sec.id}>{sec.label}</option>)}
          </select>
        </div>

        <div className="flex gap-2 pt-1">
          <button type="submit" disabled={saving}
            className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg font-medium transition-colors disabled:opacity-60">
            {saving ? 'جاري الإضافة...' : 'إضافة'}
          </button>
          <button type="button" onClick={onClose}
            className="px-4 py-2.5 border border-slate-200 text-slate-600 text-sm rounded-lg hover:bg-slate-50">
            إلغاء
          </button>
        </div>
      </form>
    </div>
  )
}

export default function PricesPage() {
  const { fetchPrices, savePrices, loading } = useLaundry()
  const { items: visibleItems, canManageItems, addCustomItem, archiveCustomItem, saving } = useItems()
  const [priceMap, setPriceMap] = useState({})
  const [showAdd, setShowAdd] = useState(false)

  useEffect(() => {
    fetchPrices().then(data => {
      const map = {}
      data.forEach(p => { map[p.item_id] = p.price })
      setPriceMap(map)
    })
  }, [])

  const handleSave = () => {
    savePrices(priceMap)
  }

  const handleArchive = async (item) => {
    if (!confirm(`هل تريد حذف الصنف "${item.ar}"؟\nالسجلات السابقة ستبقى كما هي.`)) return
    try {
      await archiveCustomItem(item.id)
    } catch (err) {
      toast.error(err.message || 'تعذر حذف الصنف')
    }
  }

  const itemLabel = (item) => (
    <>
      <div className="font-medium text-slate-700 text-sm flex items-center gap-2">
        <span>{item.ar}</span>
        {item.custom && (
          <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">مُضاف</span>
        )}
      </div>
      {item.en && <div className="text-slate-400 text-xs mt-0.5">{item.en}</div>}
    </>
  )

  const deleteButton = (item) => item.custom && canManageItems && (
    <button type="button" onClick={() => handleArchive(item)} title="حذف الصنف"
      className="text-red-500 hover:bg-red-50 rounded-lg px-2 py-1 text-sm">
      🗑️
    </button>
  )

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-800">الأسعار</h1>
          <p className="text-sm text-slate-500 mt-0.5">سعر الغسيل لكل قطعة بالريال السعودي</p>
        </div>
        <div className="flex w-full sm:w-auto gap-2">
          {canManageItems && (
            <button onClick={() => setShowAdd(true)}
              className="flex-1 sm:flex-none px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm rounded-lg font-medium transition-colors text-center">
              ➕ إضافة صنف
            </button>
          )}
          <button onClick={handleSave} disabled={loading}
            className="flex-1 sm:flex-none px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg font-medium transition-colors disabled:opacity-60 text-center">
            {loading ? 'جاري الحفظ...' : '💾 حفظ الأسعار'}
          </button>
        </div>
      </div>

      {SECTIONS.map(sec => {
        const sectionItems = visibleItems.filter(i => i.sec === sec.id)
        if (!sectionItems.length) return null

        return (
          <div key={sec.id} className="bg-white rounded-xl border border-slate-200 mb-4 overflow-hidden">
            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-100">
              <span className="text-sm font-medium text-slate-600">{sec.label}</span>
            </div>
            <div className="sm:hidden divide-y divide-slate-100">
              {sectionItems.map(item => (
                <div key={item.id} className="p-4">
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div>{itemLabel(item)}</div>
                    {deleteButton(item)}
                  </div>
                  <input
                    type="number" min="0" step="0.5"
                    value={priceMap[item.id] || ''}
                    onChange={e => setPriceMap(prev => ({ ...prev, [item.id]: parseFloat(e.target.value) || 0 }))}
                    placeholder="0.00"
                    className="w-full text-center border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              ))}
            </div>
            <table className="hidden sm:table w-full text-sm">
              <thead className="border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-2.5 font-medium text-slate-500 text-xs w-1/2">الصنف</th>
                  <th className="text-center px-4 py-2.5 font-medium text-slate-500 text-xs">السعر (ر.س / قطعة)</th>
                  {canManageItems && <th className="w-12" />}
                </tr>
              </thead>
              <tbody>
                {sectionItems.map(item => (
                  <tr key={item.id} className="border-b border-slate-50 hover:bg-slate-50/50">
                    <td className="px-4 py-2.5">{itemLabel(item)}</td>
                    <td className="text-center px-4 py-2">
                      <input
                        type="number" min="0" step="0.5"
                        value={priceMap[item.id] || ''}
                        onChange={e => setPriceMap(prev => ({ ...prev, [item.id]: parseFloat(e.target.value) || 0 }))}
                        placeholder="0.00"
                        className="w-24 text-center border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </td>
                    {canManageItems && <td className="text-center px-2">{deleteButton(item)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })}

      {showAdd && canManageItems && (
        <AddItemModal
          saving={saving}
          onClose={() => setShowAdd(false)}
          onSubmit={addCustomItem}
        />
      )}
    </div>
  )
}
