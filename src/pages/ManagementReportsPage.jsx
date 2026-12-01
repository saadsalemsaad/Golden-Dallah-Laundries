import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useLaundry } from '../hooks/useLaundry'
import { ARABIC_MONTHS, getAllItems } from '../lib/constants'
import { calculateRecordTotals } from '../lib/recordMath'
import toast from 'react-hot-toast'

const TAX_RATE = 0.15

function currentYear() {
  return new Date().getFullYear()
}

function money(value) {
  return Number(value || 0).toFixed(2)
}

function roundMoney(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100
}

function yearOptions() {
  const year = currentYear()
  return Array.from({ length: 5 }, (_, index) => year - index)
}

function monthKey(year, monthIndex) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`
}

function sumRecordAmount(record) {
  return (record.record_items || []).reduce((sum, item) => {
    return sum + Number(item.washed || 0) * Number(item.price || 0)
  }, 0)
}

function emptyItemStats() {
  const stats = {}
  getAllItems().forEach(item => {
    stats[item.id] = {
      ...item,
      washed: 0,
      treatment: 0,
      remaining: 0,
      amount: 0,
    }
  })
  return stats
}

function analyzeMonth(records, monthIndex) {
  const itemStats = emptyItemStats()
  const totals = records.reduce(
    (acc, record) => {
      const recordTotals = calculateRecordTotals(record)
      ;(record.record_items || []).forEach(item => {
        if (!itemStats[item.item_id]) return
        itemStats[item.item_id].washed += Number(item.washed || 0)
        itemStats[item.item_id].treatment += Number(item.for_treatment || 0)
        itemStats[item.item_id].remaining += Number(item.remaining || 0)
        itemStats[item.item_id].amount += Number(item.washed || 0) * Number(item.price || 0)
      })
      return {
        workDays: acc.workDays + 1,
        received: acc.received + recordTotals.received,
        washed: acc.washed + recordTotals.washed,
        treatment: acc.treatment + recordTotals.forTreatment,
        remaining: acc.remaining + recordTotals.remaining,
        net: acc.net + sumRecordAmount(record),
      }
    },
    { workDays: 0, received: 0, washed: 0, treatment: 0, remaining: 0, net: 0 }
  )
  const net = roundMoney(totals.net)
  const tax = roundMoney(net * TAX_RATE)
  return {
    ...totals,
    monthIndex,
    monthName: ARABIC_MONTHS[monthIndex],
    net,
    tax,
    total: net,
    itemStats,
  }
}

function trendPercent(current, previous) {
  if (!previous) return null
  return ((current - previous) / previous) * 100
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

export default function ManagementReportsPage() {
  const { fetchMonthRecords } = useLaundry()
  const { isLaundryOwner, activeBranch, branch, hasFeature } = useAuth()
  const navigate = useNavigate()
  const [year, setYear] = useState(currentYear())
  const [months, setMonths] = useState([])
  const [loading, setLoading] = useState(false)
  const [activeOnly, setActiveOnly] = useState(false)

  const enabled = hasFeature('management_reports')
  const reportMode = isLaundryOwner ? 'laundry' : 'hotel'
  const entityLabel = isLaundryOwner ? 'العميل' : 'الفرع'
  const valueLabel = isLaundryOwner ? 'الإيراد' : 'التكلفة'
  const entityName = isLaundryOwner ? activeBranch?.name : branch

  useEffect(() => {
    if (!enabled) {
      navigate('/', { replace: true })
    }
  }, [enabled, navigate])

  const load = useCallback(async (targetYear) => {
    if (!enabled) return
    if (isLaundryOwner && !activeBranch) return
    setLoading(true)
    try {
      const allMonths = await Promise.all(
        Array.from({ length: 12 }, async (_, index) => {
          const records = await fetchMonthRecords(monthKey(targetYear, index))
          return analyzeMonth(records, index)
        })
      )
      setMonths(allMonths)
    } catch (error) {
      console.error('management report load error:', error)
      toast.error('تعذر تحميل تقرير الإدارة')
    } finally {
      setLoading(false)
    }
  }, [activeBranch, enabled, fetchMonthRecords, isLaundryOwner])

  useEffect(() => {
    load(year)
  }, [year, load])

  const summary = useMemo(() => {
    const activeMonths = months.filter(month => month.workDays > 0)
    const net = roundMoney(months.reduce((sum, month) => sum + month.net, 0))
    const tax = roundMoney(months.reduce((sum, month) => sum + month.tax, 0))
    const total = net
    const workDays = months.reduce((sum, month) => sum + month.workDays, 0)
    const washed = months.reduce((sum, month) => sum + month.washed, 0)
    const treatment = months.reduce((sum, month) => sum + month.treatment, 0)
    const highestMonth = activeMonths.reduce((high, month) => (!high || month.net > high.net ? month : high), null)
    const lowestMonth = activeMonths.reduce((low, month) => (!low || month.net < low.net ? month : low), null)
    const itemTotals = emptyItemStats()
    months.forEach(month => {
      Object.entries(month.itemStats || {}).forEach(([itemId, item]) => {
        if (!itemTotals[itemId]) return
        itemTotals[itemId].washed += item.washed
        itemTotals[itemId].treatment += item.treatment
        itemTotals[itemId].remaining += item.remaining
        itemTotals[itemId].amount += item.amount
      })
    })
    const itemAnalysis = Object.values(itemTotals)
      .filter(item => item.washed > 0 || item.treatment > 0 || item.remaining > 0 || item.amount > 0)
      .sort((a, b) => b.amount - a.amount)
    return {
      net,
      tax,
      total,
      workDays,
      washed,
      treatment,
      activeMonthsCount: activeMonths.length,
      treatmentRate: washed > 0 ? (treatment / washed) * 100 : 0,
      dailyAverage: workDays > 0 ? net / workDays : 0,
      pieceAverage: washed > 0 ? net / washed : 0,
      highestMonth,
      lowestMonth,
      itemAnalysis,
    }
  }, [months])

  const displayedMonths = useMemo(() => {
    return activeOnly ? months.filter(month => month.workDays > 0) : months
  }, [activeOnly, months])

  const insights = useMemo(() => {
    const messages = []
    if (summary.highestMonth) {
      messages.push(
        reportMode === 'laundry'
          ? `أفضل شهر من حيث ${valueLabel}: ${summary.highestMonth.monthName} بقيمة ${money(summary.highestMonth.net)} ر.س.`
          : `أعلى شهر تكلفة: ${summary.highestMonth.monthName} بقيمة ${money(summary.highestMonth.net)} ر.س.`
      )
    }
    if (summary.lowestMonth && summary.highestMonth && summary.lowestMonth.monthIndex !== summary.highestMonth.monthIndex) {
      messages.push(
        reportMode === 'laundry'
          ? `أضعف شهر من حيث ${valueLabel}: ${summary.lowestMonth.monthName} بقيمة ${money(summary.lowestMonth.net)} ر.س.`
          : `أقل شهر تكلفة: ${summary.lowestMonth.monthName} بقيمة ${money(summary.lowestMonth.net)} ر.س.`
      )
    }
    if (summary.treatmentRate > 10) {
      messages.push(`نسبة المعالجة مرتفعة (${summary.treatmentRate.toFixed(1)}%) وتستحق مراجعة تشغيلية.`)
    }
    const lastActiveMonth = [...months].reverse().find(month => month.workDays > 0)
    if (lastActiveMonth?.remaining > 0) {
      messages.push(`آخر شهر عليه متبقي ${lastActiveMonth.remaining} قطعة، راجع الإقفال قبل التسوية النهائية.`)
    }
    return messages.length ? messages : ['لا توجد تنبيهات واضحة على بيانات السنة المختارة.']
  }, [months, reportMode, summary, valueLabel])

  const executiveAnalysis = useMemo(() => {
    const lines = []
    const subject = reportMode === 'laundry' ? 'الإيراد' : 'التكلفة'
    const topItem = summary.itemAnalysis[0]
    const topItemShare = topItem && summary.total > 0 ? (topItem.amount / summary.total) * 100 : 0

    if (summary.workDays === 0) {
      return ['لا توجد بيانات تشغيل كافية في السنة المختارة لإنتاج تحليل إداري.']
    }

    lines.push(
      `بلغ إجمالي ${subject} المستحق خلال سنة ${year} مبلغ ${money(summary.total)} ر.س، مقابل ${summary.washed} قطعة مغسولة خلال ${summary.workDays} يوم عمل.`
    )
    lines.push(
      `متوسط ${subject} اليومي بلغ ${money(summary.dailyAverage)} ر.س، ومتوسط ${subject} للقطعة الواحدة بلغ ${money(summary.pieceAverage)} ر.س.`
    )

    if (summary.highestMonth) {
      lines.push(
        reportMode === 'laundry'
          ? `أعلى شهر إيراد كان ${summary.highestMonth.monthName} بقيمة ${money(summary.highestMonth.net)} ر.س.`
          : `أعلى شهر تكلفة كان ${summary.highestMonth.monthName} بقيمة ${money(summary.highestMonth.net)} ر.س، وهو شهر يستحق مراجعة حجم التشغيل فيه.`
      )
    }

    if (summary.lowestMonth && summary.highestMonth && summary.lowestMonth.monthIndex !== summary.highestMonth.monthIndex) {
      lines.push(
        reportMode === 'laundry'
          ? `أضعف شهر إيراد كان ${summary.lowestMonth.monthName} بقيمة ${money(summary.lowestMonth.net)} ر.س.`
          : `أقل شهر تكلفة كان ${summary.lowestMonth.monthName} بقيمة ${money(summary.lowestMonth.net)} ر.س.`
      )
    }

    if (topItem) {
      lines.push(
        `أكثر صنف تأثيرًا على ${subject} هو ${topItem.ar} بقيمة ${money(topItem.amount)} ر.س، ويمثل ${topItemShare.toFixed(1)}% من إجمالي ${subject}.`
      )
    }

    if (summary.treatmentRate > 0) {
      lines.push(
        `نسبة المعالجة بلغت ${summary.treatmentRate.toFixed(1)}% من إجمالي القطع المغسولة، وينصح بمتابعة أسباب المعالجة إذا كانت النسبة أعلى من المعتاد.`
      )
    } else {
      lines.push('لم يتم تسجيل معالجة خلال الفترة، وهذا مؤشر جيد على استقرار جودة التشغيل والفرز.')
    }

    const lastActiveMonth = [...months].reverse().find(month => month.workDays > 0)
    if (lastActiveMonth?.remaining > 0) {
      lines.push(`يوجد متبقي في آخر شهر نشط بعدد ${lastActiveMonth.remaining} قطعة، ويستحسن إقفاله أو مراجعته قبل اعتماد التسوية النهائية.`)
    } else {
      lines.push('لا يوجد متبقي ظاهر في آخر شهر نشط، مما يدعم جاهزية التقرير للمراجعة الإدارية.')
    }

    return lines
  }, [months, reportMode, summary, valueLabel, year])

  const handlePrint = () => {
    const reportTitle = reportMode === 'laundry' ? 'تقرير تحليل إدارة المغسلة' : 'تقرير تحليل إدارة الفندق'
    const printedMonths = displayedMonths
    const monthRows = printedMonths.map(month => {
      const previous = months.slice(0, month.monthIndex).reverse().find(item => item.workDays > 0)
      const trend = trendPercent(month.net, previous?.net)
      return `
        <tr>
          <td>${escapeHtml(month.monthName)}</td>
          <td>${month.workDays}</td>
          <td>${month.washed}</td>
          <td>${month.treatment}</td>
          <td>${month.remaining}</td>
          <td>${money(month.net)}</td>
          <td>${money(month.tax)}</td>
          <td>${money(month.total)}</td>
          <td>${trend == null ? '--' : `${trend >= 0 ? '+' : ''}${trend.toFixed(1)}%`}</td>
        </tr>
      `
    }).join('')
    const itemRows = summary.itemAnalysis.map(item => `
      <tr>
        <td>${escapeHtml(item.ar)}<div class="muted">${escapeHtml(item.en)}</div></td>
        <td>${item.washed}</td>
        <td>${item.treatment}</td>
        <td>${item.remaining}</td>
        <td>${money(item.amount)}</td>
        <td>${item.washed > 0 ? money(item.amount / item.washed) : '--'}</td>
      </tr>
    `).join('')
    const analysisRows = executiveAnalysis.map(line => `<li>${escapeHtml(line)}</li>`).join('')
    const developerFooter = isLaundryOwner
      ? '<div class="footer">تم تطوير النظام بواسطة سعد سالم | الدعم: 0507911674</div>'
      : ''

    const win = window.open('', '_blank')
    if (!win) {
      toast.error('يرجى السماح بالنوافذ المنبثقة لطباعة التقرير')
      return
    }

    win.document.write(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(reportTitle)} ${year}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #1f2937; font-family: Tahoma, Arial, sans-serif; font-size: 11px; }
    h1, h2 { margin: 0; }
    .top { border-bottom: 3px solid #1d4ed8; padding-bottom: 12px; margin-bottom: 14px; display: flex; justify-content: space-between; gap: 16px; }
    .top h1 { color: #1d4ed8; font-size: 22px; }
    .meta { color: #64748b; line-height: 1.8; margin-top: 6px; }
    .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 12px 0; }
    .card { border: 1px solid #dbe3ef; background: #f8fafc; border-radius: 6px; padding: 9px; text-align: center; }
    .card strong { display: block; font-size: 15px; color: #0f172a; margin-bottom: 4px; }
    section { margin-top: 16px; break-inside: avoid; }
    section h2 { font-size: 14px; color: #0f172a; margin-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #eff6ff; color: #1d4ed8; font-weight: 700; }
    th, td { border: 1px solid #dbe3ef; padding: 6px 7px; text-align: center; }
    td:first-child, th:first-child { text-align: right; }
    tfoot td { background: #f8fafc; font-weight: 700; }
    .analysis { border: 1px solid #dbe3ef; border-radius: 6px; padding: 10px 14px; background: #fff; }
    .analysis li { margin: 0 0 7px; line-height: 1.8; }
    .muted { color: #94a3b8; font-size: 9px; margin-top: 2px; }
    .footer { margin-top: 18px; padding-top: 10px; border-top: 1px solid #dbe3ef; color: #94a3b8; text-align: center; font-size: 9px; }
  </style>
</head>
<body>
  <header class="top">
    <div>
      <h1>${escapeHtml(reportTitle)}</h1>
      <div class="meta">السنة: ${year} | ${escapeHtml(entityLabel)}: ${escapeHtml(entityName || 'غير محدد')}</div>
    </div>
    <div class="meta">تاريخ الطباعة: ${new Date().toLocaleDateString('ar-SA')}</div>
  </header>

  <div class="cards">
    <div class="card"><strong>${money(summary.total)} ر.س</strong><span>${escapeHtml(valueLabel)} المستحق</span></div>
    <div class="card"><strong>${summary.washed}</strong><span>إجمالي القطع المغسولة</span></div>
    <div class="card"><strong>${money(summary.dailyAverage)} ر.س</strong><span>متوسط اليوم</span></div>
    <div class="card"><strong>${money(summary.pieceAverage)} ر.س</strong><span>${reportMode === 'laundry' ? 'متوسط إيراد القطعة' : 'متوسط تكلفة القطعة'}</span></div>
    <div class="card"><strong>${summary.activeMonthsCount}</strong><span>الشهور النشطة</span></div>
    <div class="card"><strong>${summary.treatmentRate.toFixed(1)}%</strong><span>نسبة المعالجة</span></div>
  </div>

  <section>
    <h2>التحليل الإداري</h2>
    <ul class="analysis">${analysisRows}</ul>
  </section>

  <section>
    <h2>تحليل الشهور</h2>
    <table>
      <thead><tr><th>الشهر</th><th>أيام العمل</th><th>المغسول</th><th>المعالجة</th><th>المتبقي</th><th>الصافي</th><th>الضريبة التوضيحية</th><th>المستحق</th><th>مقارنة السابق</th></tr></thead>
      <tbody>${monthRows}</tbody>
      <tfoot><tr><td>الإجمالي</td><td>${summary.workDays}</td><td>${summary.washed}</td><td>${summary.treatment}</td><td></td><td>${money(summary.net)}</td><td>${money(summary.tax)}</td><td>${money(summary.total)}</td><td></td></tr></tfoot>
    </table>
  </section>

  <section>
    <h2>تحليل الأصناف</h2>
    <table>
      <thead><tr><th>الصنف</th><th>المغسول</th><th>المعالجة</th><th>المتبقي</th><th>${escapeHtml(valueLabel)}</th><th>متوسط القطعة</th></tr></thead>
      <tbody>${itemRows || '<tr><td colspan="6">لا توجد حركة أصناف في السنة المختارة.</td></tr>'}</tbody>
    </table>
  </section>

  ${developerFooter}
</body>
</html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 250)
  }

  if (!enabled) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500">
        تقارير الإدارة غير مفعلة لهذا الحساب.
      </div>
    )
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-800">
            {reportMode === 'laundry' ? 'تحليل إدارة المغسلة' : 'تحليل إدارة الفندق'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            تقرير إداري سنوي حسب {entityLabel}: {entityName || 'غير محدد'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm text-slate-500">السنة</label>
          <select
            value={year}
            onChange={event => setYear(Number(event.target.value))}
            className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {yearOptions().map(option => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handlePrint}
            disabled={loading || summary.workDays === 0}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            طباعة التقرير
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400">جاري تحليل السنة...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-3 mb-5">
            {[
              { label: `${valueLabel} المستحق`, value: `${money(summary.total)} ر.س`, color: 'text-blue-700' },
              { label: 'إجمالي القطع المغسولة', value: summary.washed, color: 'text-slate-800' },
              { label: 'متوسط اليوم', value: `${money(summary.dailyAverage)} ر.س`, color: 'text-emerald-700' },
              { label: reportMode === 'laundry' ? 'متوسط إيراد القطعة' : 'متوسط تكلفة القطعة', value: `${money(summary.pieceAverage)} ر.س`, color: 'text-indigo-700' },
              { label: 'الشهور النشطة', value: summary.activeMonthsCount, color: 'text-slate-700' },
              { label: 'نسبة المعالجة', value: `${summary.treatmentRate.toFixed(1)}%`, color: 'text-yellow-600' },
            ].map(card => (
              <div key={card.label} className="bg-white rounded-xl border border-slate-200 p-4 text-center">
                <div className={`text-xl font-bold ${card.color}`}>{card.value}</div>
                <div className="text-xs text-slate-500 mt-1">{card.label}</div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 mb-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-700">خيارات العرض</h2>
                <p className="text-xs text-slate-400 mt-1">تحكم في ظهور الشهور الفارغة داخل جدول السنة.</p>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={activeOnly}
                  onChange={event => setActiveOnly(event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                عرض الشهور النشطة فقط
              </label>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 mb-5">
            <h2 className="text-sm font-bold text-slate-700 mb-3">تنبيهات إدارية</h2>
            <div className="space-y-2">
              {insights.map(message => (
                <div key={message} className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 text-sm text-slate-600">
                  {message}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[760px]">
                <thead className="bg-slate-50 border-b border-slate-100">
                  <tr>
                    <th className="text-right px-4 py-3 font-medium text-slate-500 text-xs">الشهر</th>
                    <th className="text-center px-4 py-3 font-medium text-slate-500 text-xs">أيام العمل</th>
                    <th className="text-center px-4 py-3 font-medium text-slate-500 text-xs">المغسول</th>
                    <th className="text-center px-4 py-3 font-medium text-yellow-500 text-xs">المعالجة</th>
                    <th className="text-center px-4 py-3 font-medium text-blue-500 text-xs">المتبقي</th>
                    <th className="text-center px-4 py-3 font-medium text-slate-500 text-xs">الصافي</th>
                    <th className="text-center px-4 py-3 font-medium text-slate-500 text-xs">الضريبة التوضيحية</th>
                    <th className="text-center px-4 py-3 font-medium text-slate-500 text-xs">المستحق</th>
                    <th className="text-center px-4 py-3 font-medium text-slate-500 text-xs">مقارنة السابق</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedMonths.map((month) => {
                    const previous = months.slice(0, month.monthIndex).reverse().find(item => item.workDays > 0)
                    const trend = trendPercent(month.net, previous?.net)
                    return (
                      <tr key={month.monthName} className="border-b border-slate-50 hover:bg-slate-50/50">
                        <td className="px-4 py-3 font-medium text-slate-700">{month.monthName}</td>
                        <td className="text-center px-4 py-3 text-slate-600">{month.workDays}</td>
                        <td className="text-center px-4 py-3 text-slate-600">{month.washed}</td>
                        <td className="text-center px-4 py-3 text-yellow-600 font-medium">{month.treatment}</td>
                        <td className="text-center px-4 py-3 text-blue-600 font-medium">{month.remaining}</td>
                        <td className="text-center px-4 py-3 text-slate-700">{money(month.net)} ر.س</td>
                        <td className="text-center px-4 py-3 text-slate-500">{money(month.tax)} ر.س</td>
                        <td className="text-center px-4 py-3 font-bold text-slate-800">{money(month.total)} ر.س</td>
                        <td className={`text-center px-4 py-3 font-medium ${
                          trend == null ? 'text-slate-300' : trend >= 0 ? 'text-emerald-600' : 'text-red-500'
                        }`}>
                          {trend == null ? '--' : `${trend >= 0 ? '+' : ''}${trend.toFixed(1)}%`}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot className="bg-slate-50 border-t border-slate-100">
                  <tr>
                    <td className="px-4 py-3 font-bold text-slate-700">الإجمالي</td>
                    <td className="text-center px-4 py-3 font-bold text-slate-700">{summary.workDays}</td>
                    <td className="text-center px-4 py-3 font-bold text-slate-700">{summary.washed}</td>
                    <td className="text-center px-4 py-3 font-bold text-yellow-600">{summary.treatment}</td>
                    <td></td>
                    <td className="text-center px-4 py-3 font-bold text-slate-800">{money(summary.net)} ر.س</td>
                    <td className="text-center px-4 py-3 font-bold text-slate-700">{money(summary.tax)} ر.س</td>
                    <td className="text-center px-4 py-3 font-bold text-blue-700">{money(summary.total)} ر.س</td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden mt-5">
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-700">تحليل الأصناف</h2>
              <p className="text-xs text-slate-400 mt-1">
                ترتيب الأصناف حسب {reportMode === 'laundry' ? 'الإيراد' : 'التكلفة'} في سنة {year}.
              </p>
            </div>
            {summary.itemAnalysis.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">لا توجد حركة أصناف في السنة المختارة.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[620px]">
                  <thead className="bg-slate-50 border-b border-slate-100">
                    <tr>
                      <th className="text-right px-4 py-3 font-medium text-slate-500 text-xs">الصنف</th>
                      <th className="text-center px-4 py-3 font-medium text-slate-500 text-xs">المغسول</th>
                      <th className="text-center px-4 py-3 font-medium text-yellow-500 text-xs">المعالجة</th>
                      <th className="text-center px-4 py-3 font-medium text-blue-500 text-xs">المتبقي</th>
                      <th className="text-center px-4 py-3 font-medium text-slate-500 text-xs">{valueLabel}</th>
                      <th className="text-center px-4 py-3 font-medium text-slate-500 text-xs">متوسط القطعة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.itemAnalysis.map(item => (
                      <tr key={item.id} className="border-b border-slate-50 hover:bg-slate-50/50">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-700">{item.ar}</div>
                          <div className="text-xs text-slate-400">{item.en}</div>
                        </td>
                        <td className="text-center px-4 py-3 text-slate-700">{item.washed}</td>
                        <td className="text-center px-4 py-3 text-yellow-600 font-medium">{item.treatment}</td>
                        <td className="text-center px-4 py-3 text-blue-600 font-medium">{item.remaining}</td>
                        <td className="text-center px-4 py-3 font-bold text-slate-800">{money(item.amount)} ر.س</td>
                        <td className="text-center px-4 py-3 text-slate-500">
                          {item.washed > 0 ? `${money(item.amount / item.washed)} ر.س` : '--'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
