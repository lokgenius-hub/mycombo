'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  Webhook, Plus, Trash2, Save, RefreshCw, CheckCircle,
  XCircle, AlertCircle, Eye, EyeOff, ExternalLink,
  Zap, Globe, ChefHat,
} from 'lucide-react'
import { adminListAll, adminInsert, adminUpdate } from '@/lib/supabase-admin-client'

// ─── Types ────────────────────────────────────────────────────────────────────
type WebhookConfig = {
  id: string
  name: string
  platform: string
  url: string
  secret?: string
  trigger_on: string[]
  is_active: boolean
  last_called?: string
  last_status?: number
}

type PlatformInfo = {
  label: string
  color: string
  icon: React.ElementType
  docsUrl: string
  hint: string
}

const PLATFORMS: Record<string, PlatformInfo> = {
  petpuja:  {
    label: 'PetPooja',
    color: 'text-orange-400 bg-orange-500/10 border-orange-500/20',
    icon: ChefHat,
    docsUrl: 'https://www.petpooja.com/integration-partner',
    hint: 'Get your API endpoint + token from the PetPooja integration partner portal.',
  },
  posist: {
    label: 'Posist',
    color: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
    icon: ChefHat,
    docsUrl: 'https://posist.com',
    hint: 'Use your Posist webhook URL. Set the Bearer token in the Secret field.',
  },
  rista: {
    label: 'Rista',
    color: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
    icon: ChefHat,
    docsUrl: 'https://rista.in',
    hint: 'Rista POS/billing webhook. Contact Rista support for your inbound endpoint.',
  },
  eazydiner: {
    label: 'EazyDiner',
    color: 'text-green-400 bg-green-500/10 border-green-500/20',
    icon: Globe,
    docsUrl: 'https://eazydiner.com',
    hint: 'EazyDiner reservation/order integration endpoint.',
  },
  custom: {
    label: 'Custom URL',
    color: 'text-white/60 bg-white/5 border-white/10',
    icon: Globe,
    docsUrl: '',
    hint: 'POST any webhook URL — your own server, WhatsApp gateway, Zapier, Make.com, etc.',
  },
}

const EMPTY: Omit<WebhookConfig, 'id'> = {
  name: '',
  platform: 'custom',
  url: '',
  secret: '',
  trigger_on: ['new_order'],
  is_active: true,
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function AdminWebhooksPage() {
  const [webhooks, setWebhooks] = useState<WebhookConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState<Omit<WebhookConfig, 'id'> & { id?: string }>(EMPTY)
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [secretVisible, setSecretVisible] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [testing, setTesting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const data = await adminListAll('webhook_configs', 'created_at')
    setWebhooks(data as WebhookConfig[])
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  function openCreate() {
    setForm({ ...EMPTY })
    setShowForm(true)
    setTestResult(null)
    setSecretVisible(false)
  }

  function openEdit(wh: WebhookConfig) {
    setForm({ ...wh })
    setShowForm(true)
    setTestResult(null)
    setSecretVisible(false)
  }

  async function save() {
    if (!form.name.trim() || !form.url.trim()) return
    setSaving(true)
    try {
      if (form.id) {
        await adminUpdate('webhook_configs', form.id, {
          name: form.name, platform: form.platform, url: form.url,
          secret: form.secret, trigger_on: form.trigger_on, is_active: form.is_active,
        })
      } else {
        await adminInsert('webhook_configs', {
          name: form.name, platform: form.platform, url: form.url,
          secret: form.secret, trigger_on: form.trigger_on, is_active: form.is_active,
        })
      }
      await load()
      setShowForm(false)
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(wh: WebhookConfig) {
    await adminUpdate('webhook_configs', wh.id, { is_active: !wh.is_active })
    setWebhooks(prev => prev.map(w => w.id === wh.id ? { ...w, is_active: !w.is_active } : w))
  }

  async function del(id: string) {
    if (!confirm('Delete this webhook?')) return
    const { getSupabaseAdmin } = await import('@/lib/supabase-admin-client')
    await getSupabaseAdmin().from('webhook_configs').delete().eq('id', id)
    setWebhooks(prev => prev.filter(w => w.id !== id))
  }

  // ── Test webhook by sending a sample payload ────────────────────────────
  async function testWebhook() {
    if (!form.url.trim()) return
    setTesting(true)
    setTestResult(null)
    try {
      const samplePayload = {
        event:     'new_order',
        platform:  'website',
        tenant_id: 'test',
        order: {
          id:            'test-001',
          order_number:  'WEB-TEST-001',
          customer_name: 'Test Customer',
          phone:         '+910000000000',
          order_type:    'dine-in',
          table_name:    'T-1',
          items: [{ name: 'Paneer Tikka', qty: 2, price: 280 }],
          subtotal: 560,
          tax:      28,
          total:    588,
          special_notes: 'This is a test order from Sharda Palace admin panel',
        },
      }
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (form.secret) headers['Authorization'] = `Bearer ${form.secret}`

      const res = await fetch(form.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(samplePayload),
      })
      setTestResult({ ok: res.ok, msg: `${res.status} ${res.statusText}` })
    } catch (e: unknown) {
      setTestResult({ ok: false, msg: e instanceof Error ? e.message : 'Network error' })
    } finally {
      setTesting(false)
    }
  }

  const pInfo = PLATFORMS[form.platform] ?? PLATFORMS.custom

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* ── Header ── */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-3">
          <Webhook className="w-6 h-6 text-[var(--primary)]" />
          <div>
            <h1 className="text-2xl font-bold text-white">Outbound Webhooks</h1>
            <p className="text-white/40 text-sm">Push new orders to PetPooja, your own server, WhatsApp, or any URL</p>
          </div>
        </div>
        <div className="ml-auto flex gap-2">
          <button onClick={load} className="p-2 rounded-xl border border-white/10 text-white/40 hover:text-white transition-colors">
            <RefreshCw className="w-4 h-4" />
          </button>
          <button onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm text-black"
            style={{ background: 'var(--primary)' }}>
            <Plus className="w-4 h-4" /> Add Webhook
          </button>
        </div>
      </div>

      {/* ── How it works ── */}
      <div className="glass rounded-2xl p-5 border border-white/[0.06] space-y-3">
        <div className="flex items-center gap-2 text-white/70 font-semibold text-sm">
          <Zap className="w-4 h-4 text-[var(--primary)]" />
          How it works
        </div>
        <div className="flex items-start gap-3 text-sm text-white/50 leading-relaxed">
          <div className="flex flex-col items-center gap-1 shrink-0 mt-0.5">
            <span className="w-5 h-5 rounded-full bg-[var(--primary)]/20 border border-[var(--primary)]/30 text-[var(--primary)] text-xs flex items-center justify-center font-bold">1</span>
            <div className="w-px h-4 bg-white/10" />
            <span className="w-5 h-5 rounded-full bg-[var(--primary)]/20 border border-[var(--primary)]/30 text-[var(--primary)] text-xs flex items-center justify-center font-bold">2</span>
            <div className="w-px h-4 bg-white/10" />
            <span className="w-5 h-5 rounded-full bg-[var(--primary)]/20 border border-[var(--primary)]/30 text-[var(--primary)] text-xs flex items-center justify-center font-bold">3</span>
          </div>
          <div className="space-y-3">
            <p>Customer places an order on your <strong className="text-white/70">/menu</strong> page (or via Zomato/Swiggy).</p>
            <p>Supabase fires the <code className="text-[var(--primary)]/80 bg-[var(--primary)]/5 px-1 rounded">forward-order</code> Edge Function automatically via a Database Webhook.</p>
            <p>The function POSTs the order to every active URL below — PetPooja, your KOT printer server, WhatsApp, Zapier, etc.</p>
          </div>
        </div>
        <div className="mt-3 p-3 rounded-xl bg-yellow-500/5 border border-yellow-500/10 text-xs text-yellow-400/80 leading-relaxed">
          <strong>Setup required:</strong> Deploy the <code className="font-mono">forward-order</code> Edge Function
          (<code className="font-mono">supabase functions deploy forward-order --no-verify-jwt</code>),
          then in Supabase Dashboard → Database → Webhooks, create a hook on <code className="font-mono">online_orders INSERT</code>
          that calls the <code className="font-mono">forward-order</code> function.
          See <code className="font-mono">supabase/functions/forward-order/index.ts</code> for full instructions.
        </div>
      </div>

      {/* ── Webhook list ── */}
      {loading ? (
        <div className="py-16 flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-[var(--primary)]/30 border-t-[var(--primary)] rounded-full animate-spin" />
        </div>
      ) : webhooks.length === 0 ? (
        <div className="py-16 text-center text-white/30">
          <Webhook className="w-12 h-12 mx-auto mb-3 opacity-20" />
          <p>No webhooks configured yet</p>
          <p className="text-sm mt-1">Add one to push orders to PetPooja or any billing system</p>
        </div>
      ) : (
        <div className="space-y-3">
          {webhooks.map(wh => {
            const pi = PLATFORMS[wh.platform] ?? PLATFORMS.custom
            const PIcon = pi.icon
            const isOk    = wh.last_status && wh.last_status >= 200 && wh.last_status < 300
            const isFail  = wh.last_status && (wh.last_status < 200 || wh.last_status >= 300)
            return (
              <div key={wh.id}
                className={`flex items-start gap-4 p-4 rounded-2xl border transition-all ${
                  wh.is_active ? 'border-white/[0.08] bg-white/[0.02]' : 'border-white/[0.03] bg-transparent opacity-50'
                }`}>
                {/* Icon */}
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${pi.color}`}>
                  <PIcon className="w-5 h-5" />
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-white font-semibold text-sm">{wh.name}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${pi.color}`}>{pi.label}</span>
                    {wh.is_active
                      ? <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-500/10 border border-green-500/20 text-green-400">Active</span>
                      : <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-white/30">Inactive</span>
                    }
                  </div>
                  <p className="text-white/40 text-xs font-mono truncate mb-1">{wh.url}</p>
                  {wh.last_called && (
                    <div className="flex items-center gap-1.5 text-xs">
                      {isOk && <CheckCircle className="w-3 h-3 text-green-400" />}
                      {isFail && <XCircle className="w-3 h-3 text-red-400" />}
                      <span className={isOk ? 'text-green-400' : isFail ? 'text-red-400' : 'text-white/30'}>
                        Last: {wh.last_status} at {new Date(wh.last_called).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => toggleActive(wh)}
                    className={`text-xs px-3 py-1.5 rounded-xl border transition-colors ${
                      wh.is_active
                        ? 'border-white/10 text-white/40 hover:text-white hover:border-white/20'
                        : 'border-green-500/20 text-green-400/60 hover:text-green-400'
                    }`}>
                    {wh.is_active ? 'Disable' : 'Enable'}
                  </button>
                  <button onClick={() => openEdit(wh)}
                    className="text-xs px-3 py-1.5 rounded-xl border border-[var(--primary)]/20 text-[var(--primary)]/70 hover:text-[var(--primary)] transition-colors">
                    Edit
                  </button>
                  <button onClick={() => del(wh.id)}
                    className="p-1.5 rounded-xl border border-red-500/10 text-red-400/40 hover:text-red-400 hover:border-red-500/30 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ── Supported integrations ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {Object.entries(PLATFORMS).map(([key, pi]) => {
          const Icon = pi.icon
          return (
            <div key={key} className="glass rounded-xl p-4 border border-white/[0.06]">
              <div className={`inline-flex items-center gap-2 text-xs px-2.5 py-1 rounded-full border mb-2 ${pi.color}`}>
                <Icon className="w-3 h-3" />
                {pi.label}
              </div>
              <p className="text-white/40 text-xs leading-relaxed">{pi.hint}</p>
              {pi.docsUrl && (
                <a href={pi.docsUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] text-[var(--primary)]/60 hover:text-[var(--primary)] mt-2 transition-colors">
                  <ExternalLink className="w-2.5 h-2.5" /> Learn more
                </a>
              )}
            </div>
          )
        })}
      </div>

      {/* ── Form modal ── */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <div className="relative w-full max-w-md bg-[#0d0d20] border border-white/10 rounded-3xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.06] flex items-center gap-3">
              <Webhook className="w-5 h-5 text-[var(--primary)]" />
              <span className="text-white font-semibold flex-1">{form.id ? 'Edit' : 'Add'} Webhook</span>
              <button onClick={() => setShowForm(false)} className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-white/50 hover:text-white transition-colors">
                <span className="text-lg leading-none">×</span>
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Platform */}
              <div className="space-y-1.5">
                <label className="text-white/50 text-xs">Platform / App</label>
                <div className="grid grid-cols-3 gap-2">
                  {Object.entries(PLATFORMS).map(([key, pi]) => {
                    const Icon = pi.icon
                    return (
                      <button key={key} onClick={() => setForm(f => ({ ...f, platform: key }))}
                        className={`flex flex-col items-center gap-1.5 py-3 rounded-xl border text-xs transition-all ${
                          form.platform === key
                            ? `${pi.color} font-medium`
                            : 'border-white/10 text-white/40 hover:text-white/60'
                        }`}>
                        <Icon className="w-4 h-4" />
                        {pi.label}
                      </button>
                    )
                  })}
                </div>
                {pInfo.hint && (
                  <p className="text-white/30 text-xs flex items-start gap-1.5 mt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-yellow-400/50" />
                    {pInfo.hint}
                  </p>
                )}
              </div>

              {/* Name */}
              <div className="space-y-1.5">
                <label className="text-white/50 text-xs">Name</label>
                <input type="text" placeholder="e.g. PetPooja Main Branch" value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[var(--primary)]/40" />
              </div>

              {/* URL */}
              <div className="space-y-1.5">
                <label className="text-white/50 text-xs">Webhook URL *</label>
                <input type="url" placeholder="https://api.petpooja.com/v1/orders" value={form.url}
                  onChange={e => setForm(f => ({ ...f, url: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[var(--primary)]/40 font-mono" />
              </div>

              {/* Secret */}
              <div className="space-y-1.5">
                <label className="text-white/50 text-xs">API Key / Bearer Token (optional)</label>
                <div className="relative">
                  <input type={secretVisible ? 'text' : 'password'}
                    placeholder="Your API key or Bearer token"
                    value={form.secret ?? ''}
                    onChange={e => setForm(f => ({ ...f, secret: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 pr-10 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[var(--primary)]/40 font-mono" />
                  <button type="button" onClick={() => setSecretVisible(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60">
                    {secretVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-white/25 text-xs">Sent as <code>Authorization: Bearer …</code> and <code>X-Webhook-Secret</code> header</p>
              </div>

              {/* Active toggle */}
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setForm(f => ({ ...f, is_active: !f.is_active }))}
                  className={`w-10 h-5 rounded-full border relative transition-colors ${
                    form.is_active ? 'bg-[var(--primary)]/30 border-[var(--primary)]/50' : 'bg-white/5 border-white/10'
                  }`}>
                  <span className={`absolute top-0.5 w-4 h-4 rounded-full transition-all ${
                    form.is_active ? 'left-5 bg-[var(--primary)]' : 'left-0.5 bg-white/30'
                  }`} />
                </button>
                <span className="text-white/60 text-sm">{form.is_active ? 'Active — will receive orders' : 'Inactive — paused'}</span>
              </div>

              {/* Test result */}
              {testResult && (
                <div className={`flex items-center gap-2 p-3 rounded-xl border text-sm ${
                  testResult.ok
                    ? 'bg-green-500/10 border-green-500/20 text-green-400'
                    : 'bg-red-500/10 border-red-500/20 text-red-400'
                }`}>
                  {testResult.ok ? <CheckCircle className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                  <span>{testResult.ok ? 'Success! ' : 'Failed: '}{testResult.msg}</span>
                </div>
              )}

              {/* Buttons */}
              <div className="flex gap-2 pt-1">
                <button onClick={testWebhook} disabled={!form.url.trim() || testing}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/10 text-white/60 hover:text-white text-sm transition-colors disabled:opacity-40">
                  {testing
                    ? <div className="w-3.5 h-3.5 border border-white/30 border-t-white rounded-full animate-spin" />
                    : <Zap className="w-3.5 h-3.5" />}
                  Test
                </button>
                <button onClick={save} disabled={saving || !form.name.trim() || !form.url.trim()}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-sm text-black disabled:opacity-50 transition-opacity"
                  style={{ background: 'var(--primary)' }}>
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving…' : 'Save Webhook'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
