/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { usePricingData } from '@/features/pricing/hooks'
import type { PricingModel } from '@/features/pricing/types'
import { copyToClipboard } from '@/lib/copy-to-clipboard'
import { cn } from '@/lib/utils'

// Groups that should not get their own card: `auto` has no models of its
// own and `default` duplicates kiro-特价.
const HIDDEN_GROUPS = new Set(['auto', 'default'])

type VendorKey = 'anthropic' | 'openai' | 'google' | 'xai' | 'other'

const VENDORS: { key: VendorKey; label: string; dot: string }[] = [
  { key: 'anthropic', label: 'Anthropic', dot: 'bg-[#D9774A]' },
  { key: 'openai', label: 'OpenAI', dot: 'bg-[#2FA77A]' },
  { key: 'google', label: 'Google', dot: 'bg-[#4F7FEA]' },
  { key: 'xai', label: 'xAI', dot: 'bg-[#8A909C]' },
  { key: 'other', label: '', dot: 'bg-[#9C7CF0]' },
]
const VENDOR_DOT = Object.fromEntries(VENDORS.map((v) => [v.key, v.dot]))

function vendorOf(m: PricingModel): VendorKey {
  const vendor = (m.vendor_name || '').toLowerCase()
  if (vendor.includes('anthropic') || vendor.includes('claude')) {
    return 'anthropic'
  }
  if (vendor.includes('openai')) return 'openai'
  if (vendor.includes('google') || vendor.includes('gemini')) return 'google'
  if (vendor.includes('xai') || vendor.includes('grok')) return 'xai'
  const n = m.model_name.toLowerCase()
  if (n.startsWith('claude')) return 'anthropic'
  if (/^(gpt|codex|o\d)/.test(n)) return 'openai'
  if (/banana|gemini|veo|imagen/.test(n)) return 'google'
  if (n.startsWith('grok')) return 'xai'
  return 'other'
}

type TokenPrices = {
  p: number
  c: number
  cr: number | null
  cc: number | null
  long: { p: number; c: number; limit: number | null } | null
}

const TIER_RE =
  /tier\("([^"]+)",\s*p\s*\*\s*([\d.]+)\s*\+\s*c\s*\*\s*([\d.]+)(?:\s*\+\s*cr\s*\*\s*([\d.]+))?(?:\s*\+\s*cc\s*\*\s*([\d.]+))?/g

/** Official USD prices per 1M tokens, before the group ratio. */
function tokenPrices(m: PricingModel): TokenPrices {
  if (m.billing_mode === 'tiered_expr' && m.billing_expr) {
    const tiers = [...m.billing_expr.matchAll(TIER_RE)].map((r) => ({
      p: Number(r[2]),
      c: Number(r[3]),
      cr: r[4] != null ? Number(r[4]) : null,
      cc: r[5] != null ? Number(r[5]) : null,
    }))
    if (tiers.length) {
      const limit = /len\s*<=\s*(\d+)/.exec(m.billing_expr)
      return {
        ...tiers[0],
        long: tiers[1]
          ? {
              p: tiers[1].p,
              c: tiers[1].c,
              limit: limit ? Number(limit[1]) : null,
            }
          : null,
      }
    }
  }
  const p = m.model_ratio * 2
  return {
    p,
    c: p * m.completion_ratio,
    cr: m.cache_ratio ? p * m.cache_ratio : null,
    cc: m.create_cache_ratio ? p * m.create_cache_ratio : null,
    long: null,
  }
}

function formatUsd(v: number, freeLabel: string) {
  if (v === 0) return freeLabel
  let digits = 4
  if (v >= 100) {
    digits = 0
  } else if (v >= 1) {
    digits = 2
  } else if (v >= 0.01) {
    digits = 3
  }
  let s = v.toFixed(digits)
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '')
  return `$${s}`
}

function groupDescription(raw: unknown): string {
  if (typeof raw === 'string') return raw
  if (raw && typeof raw === 'object' && 'desc' in raw) {
    return String((raw as { desc: unknown }).desc ?? '')
  }
  return ''
}

function Chip(props: {
  pressed: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type='button'
      aria-pressed={props.pressed}
      onClick={props.onClick}
      className={cn(
        'inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-[13.5px] transition-colors',
        props.pressed
          ? 'bg-primary text-primary-foreground'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground'
      )}
    >
      {props.children}
    </button>
  )
}

/**
 * Pricing table on the home page: filter by vendor and group, search,
 * and optionally show the official list price next to the site price.
 */
export function TaobaPricing() {
  const { t } = useTranslation()
  const { models, groupRatio, usableGroup, autoGroups, isLoading, error } =
    usePricingData()
  const [vendor, setVendor] = useState<VendorKey | 'all'>('all')
  const [group, setGroup] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [official, setOfficial] = useState(false)

  const free = t('taobaHome.free')
  const fmt = (v: number) => formatUsd(v, free)

  const groups = useMemo(() => {
    const names = Object.keys(usableGroup).filter((g) => !HIDDEN_GROUPS.has(g))
    return [
      ...autoGroups.filter((g) => names.includes(g)),
      ...names.filter((g) => !autoGroups.includes(g)),
    ]
  }, [usableGroup, autoGroups])

  const vendorsPresent = useMemo(() => {
    const present = new Set(models.map(vendorOf))
    return VENDORS.filter((v) => present.has(v.key))
  }, [models])

  const q = query.trim().toLowerCase()
  const visibleGroups = (group === 'all' ? groups : [group]).flatMap((g) => {
    const inGroup = models.filter((m) => (m.enable_groups || []).includes(g))
    const shown = inGroup
      .filter(
        (m) =>
          (vendor === 'all' || vendorOf(m) === vendor) &&
          (!q || m.model_name.toLowerCase().includes(q))
      )
      .sort((a, b) => a.model_name.localeCompare(b.model_name))
    if (!shown.length) return []
    const [title, ...rest] = groupDescription(usableGroup[g]).split(' · ')
    return [
      {
        name: g,
        title: title && title !== g ? title : '',
        sub: rest.join(' · '),
        ratio: groupRatio[g] ?? 1,
        total: inGroup.length,
        tokens: shown.filter((m) => m.quota_type === 0),
        perCall: shown.filter((m) => m.quota_type === 1),
      },
    ]
  })

  let statusText = ''
  if (isLoading) {
    statusText = t('Loading...')
  } else if (error) {
    statusText = t('taobaHome.loadFailed')
  } else if (visibleGroups.length === 0) {
    statusText = t('taobaHome.empty')
  }

  const perCallLabel = (name: string) => {
    if (name === '生图') {
      return t('taobaHome.imageModels')
    }
    if (name === '视频') {
      return t('taobaHome.videoModels')
    }
    return t('taobaHome.perCall')
  }

  const copy = async (name: string) => {
    const ok = await copyToClipboard(name)
    if (ok) toast.success(t('taobaHome.copied', { name }))
  }

  const priceCell = (ours: number | null, list: number | null) => (
    <td className='px-[18px] py-2.5 text-right whitespace-nowrap tabular-nums'>
      {ours == null ? (
        '—'
      ) : (
        <>
          {fmt(ours)}
          {official && list != null && Math.abs(list - ours) > 1e-9 && (
            <span className='text-muted-foreground mt-0.5 block text-[11.5px] line-through'>
              {fmt(list)}
            </span>
          )}
        </>
      )}
    </td>
  )

  const modelName = (m: PricingModel) => (
    <button
      type='button'
      onClick={() => copy(m.model_name)}
      className='hover:text-primary inline-flex items-center gap-2 text-left font-mono text-[13px]'
    >
      <span
        className={cn(
          'size-[7px] shrink-0 rounded-full',
          VENDOR_DOT[vendorOf(m)]
        )}
      />
      {m.model_name}
    </button>
  )

  const th =
    'text-muted-foreground px-[18px] py-2 text-right text-[12.5px] font-medium whitespace-nowrap'

  return (
    <section
      id='pricing'
      className='relative z-10 mx-auto -mt-28 max-w-[1180px] scroll-mt-24 px-5 pb-24'
    >
      <div className='mb-4 flex flex-col gap-3'>
        <div
          className='flex flex-wrap gap-1.5'
          role='group'
          aria-label={t('taobaHome.allVendors')}
        >
          <Chip pressed={vendor === 'all'} onClick={() => setVendor('all')}>
            {t('taobaHome.allVendors')}
          </Chip>
          {vendorsPresent.map((v) => (
            <Chip
              key={v.key}
              pressed={vendor === v.key}
              onClick={() => setVendor(v.key)}
            >
              <span className={cn('size-[7px] rounded-full', v.dot)} />
              {v.label || t('taobaHome.other')}
            </Chip>
          ))}
        </div>
        <div
          className='flex flex-wrap gap-1.5'
          role='group'
          aria-label={t('taobaHome.allGroups')}
        >
          <Chip pressed={group === 'all'} onClick={() => setGroup('all')}>
            {t('taobaHome.allGroups')}
          </Chip>
          {groups.map((g) => (
            <Chip key={g} pressed={group === g} onClick={() => setGroup(g)}>
              {g}
            </Chip>
          ))}
        </div>
        <div className='mt-1 flex flex-wrap items-center justify-between gap-3'>
          <div className='relative w-full max-w-xs'>
            <Search className='text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2' />
            <Input
              type='search'
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('taobaHome.search')}
              aria-label={t('taobaHome.search')}
              className='h-10 pl-9'
            />
          </div>
          <label className='text-muted-foreground inline-flex cursor-pointer items-center gap-2.5 text-sm select-none'>
            <Switch
              checked={official}
              onCheckedChange={(v) => setOfficial(Boolean(v))}
            />
            {t('taobaHome.showOfficial')}
          </label>
        </div>
      </div>

      {official && (
        <p className='text-muted-foreground mb-4 text-[12.5px]'>
          {t('taobaHome.officialNote')}
        </p>
      )}

      {statusText ? (
        <div className='text-muted-foreground border-border rounded-2xl border border-dashed py-12 text-center'>
          {statusText}
        </div>
      ) : (
        visibleGroups.map((g) => (
          <div
            key={g.name}
            className='bg-card border-border mb-4 overflow-hidden rounded-2xl border'
          >
            <div className='border-border flex flex-wrap items-center justify-between gap-2.5 border-b px-[18px] py-4'>
              <div>
                <h3 className='m-0 flex flex-wrap items-center gap-2 text-[15px] font-semibold'>
                  {g.name}
                  {g.title && (
                    <span className='text-muted-foreground font-normal'>
                      · {g.title}
                    </span>
                  )}
                </h3>
                {g.sub && (
                  <div className='text-muted-foreground mt-1 text-[13px] leading-relaxed'>
                    {g.sub}
                  </div>
                )}
              </div>
              <div className='flex flex-wrap gap-1.5'>
                <span className='border-border text-muted-foreground rounded-md border px-2 py-0.5 text-xs whitespace-nowrap'>
                  {t('taobaHome.modelCount', { count: g.total })}
                </span>
                <span className='border-primary/40 text-primary rounded-md border px-2 py-0.5 text-xs whitespace-nowrap'>
                  {t('taobaHome.ratio', { ratio: g.ratio })}
                </span>
              </div>
            </div>

            {g.tokens.length > 0 && (
              <div className='pt-1 pb-1.5'>
                <div className='flex items-center gap-2 px-[18px] pt-3.5 pb-2 text-[13.5px] font-semibold'>
                  <i className='size-1.5 rounded-full bg-emerald-500' />
                  {t('taobaHome.textModels')}
                  <span className='text-muted-foreground text-[12.5px] font-normal'>
                    · {t('taobaHome.perMillion')}
                  </span>
                </div>
                <div className='overflow-x-auto'>
                  <table className='w-full min-w-[640px] border-collapse text-[13.5px]'>
                    <thead>
                      <tr>
                        <th className={cn(th, 'text-left')}>
                          {t('taobaHome.model')}
                        </th>
                        <th className={th}>{t('taobaHome.input')}</th>
                        <th className={th}>{t('taobaHome.output')}</th>
                        <th className={th}>{t('taobaHome.cacheRead')}</th>
                        <th className={th}>{t('taobaHome.cacheWrite')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.tokens.map((m) => {
                        const o = tokenPrices(m)
                        const r = (v: number | null) =>
                          v == null ? null : v * g.ratio
                        return (
                          <tr
                            key={m.model_name}
                            className='border-border hover:bg-muted/50 border-t'
                          >
                            <td className='px-[18px] py-2.5 whitespace-nowrap'>
                              {modelName(m)}
                              {o.long && (
                                <span className='text-muted-foreground mt-0.5 block text-[11.5px]'>
                                  {t('taobaHome.longContext', {
                                    limit: o.long.limit
                                      ? Math.round(o.long.limit / 1000)
                                      : '',
                                    input: fmt(o.long.p * g.ratio),
                                    output: fmt(o.long.c * g.ratio),
                                  })}
                                </span>
                              )}
                            </td>
                            {priceCell(r(o.p), o.p)}
                            {priceCell(r(o.c), o.c)}
                            {priceCell(r(o.cr), o.cr)}
                            {priceCell(r(o.cc), o.cc)}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {g.perCall.length > 0 && (
              <div className='pt-1 pb-1.5'>
                <div className='flex items-center gap-2 px-[18px] pt-3.5 pb-2 text-[13.5px] font-semibold'>
                  <i className='size-1.5 rounded-full bg-violet-500' />
                  {perCallLabel(g.name)}
                  <span className='text-muted-foreground text-[12.5px] font-normal'>
                    · {t('taobaHome.perRequest')}
                  </span>
                </div>
                <div className='overflow-x-auto'>
                  <table className='w-full min-w-[420px] border-collapse text-[13.5px]'>
                    <thead>
                      <tr>
                        <th className={cn(th, 'text-left')}>
                          {t('taobaHome.model')}
                        </th>
                        <th className={th}>{t('taobaHome.price')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.perCall.map((m) => (
                        <tr
                          key={m.model_name}
                          className='border-border hover:bg-muted/50 border-t'
                        >
                          <td className='px-[18px] py-2.5 whitespace-nowrap'>
                            {modelName(m)}
                          </td>
                          {priceCell(
                            (m.model_price ?? 0) * g.ratio,
                            m.model_price ?? 0
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ))
      )}

      <p className='text-muted-foreground mt-6 text-[12.5px]'>
        {t('taobaHome.footnote')}
      </p>
    </section>
  )
}
