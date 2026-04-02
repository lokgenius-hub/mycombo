'use client'

import { useState, useEffect, useCallback, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { getPublicMenu, placeOnlineOrder, CartItem } from '@/lib/supabase-public'
import { useSiteImages } from '@/lib/use-site-images'
import { useSiteConfig } from '@/lib/use-site-config'
import Image from 'next/image'
import EditableImage from '@/components/EditableImage'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import {
  UtensilsCrossed, Phone, ChevronLeft, Loader2,
  ShoppingCart, Plus, Minus, X, CheckCircle,
  Bike, Utensils, Package2, ChevronRight, Table2, BedDouble, AlertCircle,
} from 'lucide-react'

type MenuItem = {
  id: string
  name: string
  category: string
  price: number
  description?: string
  is_veg: boolean
  tax_rate?: number
}

type OrderType = 'dine-in' | 'takeaway' | 'delivery' | 'room-service'

function MenuPageInner() {
  const { images } = useSiteImages()
  const { config } = useSiteConfig()
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(true)
  const searchParams = useSearchParams()

  // ── Cart state ────────────────────────────────────────────────────────────
  const [cart, setCart] = useState<CartItem[]>([])
  const [cartOpen, setCartOpen] = useState(false)

  // ── Order form ────────────────────────────────────────────────────────────
  const [orderType, setOrderType] = useState<OrderType>('dine-in')
  const [customerName, setCustomerName] = useState('')
  const [phone, setPhone] = useState('')
  const [tableName, setTableName] = useState('')
  const [roomNumber, setRoomNumber] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [placing, setPlacing] = useState(false)
  const [placed, setPlaced] = useState<{ order_number: string } | null>(null)
  const [orderError, setOrderError] = useState('')

  // Pre-fill table from QR code URL param (?table=T-1)
  const tableFromQr = searchParams.get('table') || ''

  useEffect(() => {
    if (tableFromQr) {
      setTableName(tableFromQr)
      setOrderType('dine-in')
    }
  }, [tableFromQr])

  useEffect(() => {
    getPublicMenu()
      .then((raw) => setMenuItems(raw as MenuItem[]))
      .catch(() => setMenuItems([]))
      .finally(() => setLoading(false))
  }, [])

  const categories = Array.from(new Set(menuItems.map(i => i.category)))

  const CATEGORY_IMAGES: Record<string, string> = {
    Starters:     images.cuisineNorthIndian,
    'Main Course': images.cuisineNorthIndian,
    Rice:         images.cuisineNorthIndian,
    Breads:       images.cuisineNorthIndian,
    Desserts:     images.cuisineSweets,
    Beverages:    images.cuisineVeg,
  }

  // ── Cart helpers ──────────────────────────────────────────────────────────
  const addToCart = useCallback((item: MenuItem) => {
    setCart(prev => {
      const existing = prev.find(c => c.id === item.id)
      if (existing) return prev.map(c => c.id === item.id ? { ...c, qty: c.qty + 1 } : c)
      return [...prev, {
        id: item.id,
        name: item.name,
        category: item.category,
        price: item.price,
        qty: 1,
        tax_rate: item.tax_rate ?? 5,
        is_veg: item.is_veg,
      }]
    })
  }, [])

  const removeFromCart = useCallback((id: string) => {
    setCart(prev => {
      const existing = prev.find(c => c.id === id)
      if (existing && existing.qty > 1) return prev.map(c => c.id === id ? { ...c, qty: c.qty - 1 } : c)
      return prev.filter(c => c.id !== id)
    })
  }, [])

  const deleteFromCart = useCallback((id: string) => {
    setCart(prev => prev.filter(c => c.id !== id))
  }, [])

  const cartCount = cart.reduce((s, c) => s + c.qty, 0)
  const cartSubtotal = cart.reduce((s, c) => s + c.price * c.qty, 0)
  const cartTax = cart.reduce((s, c) => s + c.price * c.qty * (c.tax_rate / 100), 0)
  const cartTotal = cartSubtotal + cartTax

  const qtyInCart = (id: string) => cart.find(c => c.id === id)?.qty ?? 0

  // ── Place order ───────────────────────────────────────────────────────────
  async function handlePlaceOrder() {
    setOrderError('')
    if (!customerName.trim()) { setOrderError('Please enter your name'); return }
    if (!phone.trim() || phone.trim().length < 10) { setOrderError('Please enter a valid 10-digit phone number'); return }
    if (orderType === 'room-service' && !roomNumber.trim()) { setOrderError('Please enter your room number'); return }
    if (orderType === 'delivery' && !deliveryAddress.trim()) { setOrderError('Please enter your delivery address'); return }
    if (cart.length === 0) { setOrderError('Add at least one item to your cart'); return }

    // Build table_name / notes for different order types
    let effectiveTableName: string | undefined
    let effectiveNotes = notes.trim()
    if (orderType === 'room-service') {
      effectiveTableName = `Room ${roomNumber.trim()}`
    } else if (orderType === 'dine-in') {
      effectiveTableName = tableName.trim() || undefined
      // If no table set, flag as outside/pre-order needing confirmation
      if (!tableName.trim()) {
        effectiveNotes = `[OUTSIDE ORDER — confirm by phone before preparing]${effectiveNotes ? '\n' + effectiveNotes : ''}`
      }
    }

    setPlacing(true)
    try {
      const result = await placeOnlineOrder({
        customer_name: customerName.trim(),
        phone: phone.trim(),
        order_type: orderType === 'room-service' ? 'dine-in' : orderType,
        table_name: effectiveTableName,
        delivery_address: orderType === 'delivery' ? deliveryAddress.trim() : undefined,
        items: cart,
        special_notes: effectiveNotes || undefined,
      })
      setPlaced(result)
      setCart([])
    } catch (e: unknown) {
      setOrderError(e instanceof Error ? e.message : 'Failed to place order. Please try again.')
    } finally {
      setPlacing(false)
    }
  }

  function resetOrder() {
    setPlaced(null)
    setCartOpen(false)
    setCustomerName('')
    setPhone('')
    setTableName('')
    setRoomNumber('')
    setDeliveryAddress('')
    setNotes('')
    setOrderType('dine-in')
  }

  return (
    <>
      <Navbar />
      {/* ── TABLE BANNER (shown when opened via table QR code) ── */}
      {tableFromQr && (
        <div className="fixed top-0 left-0 right-0 z-40 flex items-center justify-center gap-3 py-2.5 px-4"
          style={{ background: 'var(--primary)', color: '#000' }}>
          <Table2 className="w-4 h-4 shrink-0" />
          <span className="font-bold text-sm">Table {tableFromQr}</span>
          <span className="text-black/60 text-sm">— Add items and tap the cart to order</span>
        </div>
      )}
      <main className={tableFromQr ? 'pt-10' : ''}>

        {/* HERO */}
        <section className="relative h-[50vh] min-h-[420px] flex items-end overflow-hidden">
          <EditableImage
            imageKey="heroMenu"
            src={images.heroMenu}
            alt="Sharda Palace Menu" fill priority className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-deep)] via-black/50 to-black/20" />
          <div className="relative z-10 w-full pb-12 px-4">
            <div className="max-w-7xl mx-auto">
              <Link href="/restaurant" className="inline-flex items-center gap-2 text-white/50 hover:text-[var(--primary)] text-sm mb-6 transition-colors">
                <ChevronLeft className="w-4 h-4" /> Back to Restaurant
              </Link>
              <p className="text-[var(--primary)] text-xs uppercase tracking-[0.3em] mb-2">Sharda Palace</p>
              <h1 className="text-4xl md:text-6xl font-bold text-white" style={{ fontFamily: 'Playfair Display, serif' }}>
                Our Menu
              </h1>
              <p className="text-white/50 text-lg mt-3 max-w-xl">
                A handcrafted selection of authentic dishes — tap <strong className="text-white/80">+</strong> to add and order online
              </p>
            </div>
          </div>
        </section>

        {/* VEG / NON-VEG KEY */}
        <section className="bg-[#0a0a1a] border-b border-white/[0.06] py-4 px-4">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-sm border-2 border-green-500 bg-green-500 inline-block" />
              <span className="text-white/50 text-sm">Pure Vegetarian</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-sm border-2 border-red-500 bg-red-500 inline-block" />
              <span className="text-white/50 text-sm">Non-Vegetarian</span>
            </div>
            <div className="flex-1" />
            <p className="text-white/25 text-xs">Prices inclusive of applicable taxes</p>
          </div>
        </section>

        {/* LOADING SPINNER */}
        {loading ? (
          <div className="py-40 flex items-center justify-center">
            <Loader2 className="w-10 h-10 text-[var(--primary)] animate-spin" />
          </div>
        ) : menuItems.length === 0 ? (
          <div className="py-40 text-center text-white/30">
            <UtensilsCrossed className="w-16 h-16 mx-auto mb-4 opacity-20" />
            <p className="text-xl">Menu coming soon</p>
            <p className="text-sm mt-2">Add menu items from the Admin panel</p>
          </div>
        ) : (
          <div className="py-16 px-4 pb-32">
            <div className="max-w-7xl mx-auto space-y-16">
              {categories.map(cat => {
                const items = menuItems.filter(i => i.category === cat)
                const catImg = CATEGORY_IMAGES[cat]
                return (
                  <div key={cat}>
                    {/* Category header */}
                    <div className="flex items-center gap-4 mb-8">
                      {catImg && (
                        <div className="w-12 h-12 rounded-xl overflow-hidden relative shrink-0">
                          <Image src={catImg} alt={cat} fill className="object-cover" />
                        </div>
                      )}
                      <div>
                        <h2 className="text-2xl font-bold text-white" style={{ fontFamily: 'Playfair Display, serif' }}>{cat}</h2>
                        <p className="text-white/30 text-sm">{items.length} item{items.length !== 1 ? 's' : ''}</p>
                      </div>
                      <div className="flex-1 h-px bg-gradient-to-r from-[var(--primary)]/20 to-transparent ml-2" />
                    </div>

                    {/* Items grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {items.map(item => {
                        const qty = qtyInCart(item.id)
                        return (
                          <div
                            key={item.id}
                            className="flex items-start gap-4 p-4 rounded-2xl glass hover:border-white/10 transition-all"
                          >
                            {/* Veg/non-veg indicator */}
                            <div className="mt-1 shrink-0 w-5 h-5 rounded-sm border-2 flex items-center justify-center"
                              style={{ borderColor: item.is_veg ? '#22c55e' : '#ef4444' }}>
                              <span className="w-2.5 h-2.5 rounded-sm"
                                style={{ backgroundColor: item.is_veg ? '#22c55e' : '#ef4444' }} />
                            </div>

                            {/* Details */}
                            <div className="flex-1 min-w-0">
                              <p className="text-white/90 font-semibold leading-tight">{item.name}</p>
                              {item.description && (
                                <p className="text-white/35 text-sm mt-1 leading-relaxed line-clamp-2">{item.description}</p>
                              )}
                            </div>

                            {/* Price + Add to cart */}
                            <div className="text-right shrink-0 flex flex-col items-end gap-2">
                              <div>
                                <p className="text-[var(--primary)] font-black text-lg">₹{item.price}</p>
                                {item.tax_rate && item.tax_rate > 0 && (
                                  <p className="text-white/25 text-[10px]">+{item.tax_rate}% tax</p>
                                )}
                              </div>
                              {qty === 0 ? (
                                <button
                                  onClick={() => addToCart(item)}
                                  className="w-8 h-8 rounded-full bg-[var(--primary)]/20 border border-[var(--primary)]/40 flex items-center justify-center text-[var(--primary)] hover:bg-[var(--primary)]/30 transition-colors"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              ) : (
                                <div className="flex items-center gap-1">
                                  <button onClick={() => removeFromCart(item.id)}
                                    className="w-7 h-7 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-white/60 hover:bg-white/10 transition-colors">
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="text-[var(--primary)] font-bold text-sm w-5 text-center">{qty}</span>
                                  <button onClick={() => addToCart(item)}
                                    className="w-7 h-7 rounded-full bg-[var(--primary)]/20 border border-[var(--primary)]/40 flex items-center justify-center text-[var(--primary)] hover:bg-[var(--primary)]/30 transition-colors">
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* CTA */}
        <section className="py-20 px-4 bg-[#0a0a1a]">
          <div className="max-w-4xl mx-auto text-center">
            <div className="glass-gold rounded-3xl p-12">
              <h2 className="text-3xl font-bold text-white mb-4" style={{ fontFamily: 'Playfair Display, serif' }}>
                Prefer to Speak With Us?
              </h2>
              <p className="text-white/50 mb-8">
                Reserve your table or call us for a group order — we cater for all sizes.
              </p>
              <div className="flex flex-wrap gap-4 justify-center">
                <Link href="/contact?type=restaurant" className="btn-gold">Reserve a Table</Link>
                <a href={`tel:${config.phone}`} className="btn-outline">
                  <Phone className="w-4 h-4" /> {config.phone}
                </a>
              </div>
            </div>
          </div>
        </section>

      </main>
      <Footer />

      {/* ── FLOATING CART BUTTON ──────────────────────────────────────────────── */}
      {cartCount > 0 && !cartOpen && (
        <button
          onClick={() => setCartOpen(true)}
          className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3.5 rounded-full shadow-2xl text-black font-bold text-sm"
          style={{ background: 'var(--primary)' }}
        >
          <ShoppingCart className="w-5 h-5" />
          <span>{cartCount} item{cartCount !== 1 ? 's' : ''}</span>
          <span className="opacity-70">·</span>
          <span>₹{Math.round(cartTotal)}</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

      {/* ── CART PANEL (slide-in from right) ─────────────────────────────────── */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div className="flex-1 bg-black/60 backdrop-blur-sm" onClick={() => setCartOpen(false)} />

          {/* Panel */}
          <div className="w-full max-w-md bg-[#0d0d20] border-l border-white/10 flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-5 py-4 border-b border-white/[0.06] flex items-center gap-3">
              <ShoppingCart className="w-5 h-5 text-[var(--primary)]" />
              <span className="text-white font-semibold flex-1">Your Order</span>
              <button onClick={() => setCartOpen(false)} className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-white/50 hover:text-white transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content */}
            {placed ? (
              /* ── SUCCESS SCREEN ── */
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <div className="w-20 h-20 rounded-full bg-green-500/10 border border-green-500/20 flex items-center justify-center mb-6">
                  <CheckCircle className="w-10 h-10 text-green-400" />
                </div>
                <h3 className="text-2xl font-bold text-white mb-2">Order Placed!</h3>
                {placed?.order_number && placed.order_number !== '' && (
                  <div className="glass rounded-2xl px-6 py-4 mb-4">
                    <p className="text-white/30 text-xs mb-1">Your Order Number</p>
                    <p className="text-[var(--primary)] font-black text-xl tracking-wide">{placed.order_number}</p>
                    <p className="text-white/30 text-xs mt-1">Save this for reference</p>
                  </div>
                )}
                {orderType === 'dine-in' && !tableName.trim() && !tableFromQr ? (
                  <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-yellow-500/10 border border-yellow-500/20 text-yellow-400/90 text-sm mb-4 text-left">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>Our team will call you on <strong>{phone}</strong> to confirm your order before preparing it.</span>
                  </div>
                ) : (
                  <p className="text-white/50 text-sm mb-4">We&apos;ve received your order and the kitchen has been notified.</p>
                )}
                <button onClick={resetOrder} className="btn-gold w-full">
                  Continue Browsing
                </button>
              </div>
            ) : (
              <>
                {/* ── CART ITEMS ── */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {cart.length === 0 ? (
                    <div className="py-16 text-center text-white/30">
                      <UtensilsCrossed className="w-10 h-10 mx-auto mb-3 opacity-30" />
                      <p>Your cart is empty</p>
                    </div>
                  ) : (
                    cart.map(item => (
                      <div key={item.id} className="flex items-center gap-3 p-3 glass rounded-xl">
                        <div className="w-4 h-4 rounded-sm border-2 shrink-0"
                          style={{ borderColor: item.is_veg ? '#22c55e' : '#ef4444',
                                   backgroundColor: item.is_veg ? '#22c55e' : '#ef4444' }} />
                        <div className="flex-1 min-w-0">
                          <p className="text-white/90 text-sm font-medium truncate">{item.name}</p>
                          <p className="text-white/40 text-xs">₹{item.price} × {item.qty}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button onClick={() => removeFromCart(item.id)}
                            className="w-6 h-6 rounded-full bg-white/5 flex items-center justify-center text-white/50 hover:text-white transition-colors">
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-[var(--primary)] font-bold text-sm w-4 text-center">{item.qty}</span>
                          <button onClick={() => addToCart({ id: item.id, name: item.name, category: item.category, price: item.price, description: '', is_veg: item.is_veg, tax_rate: item.tax_rate })}
                            className="w-6 h-6 rounded-full bg-[var(--primary)]/20 flex items-center justify-center text-[var(--primary)] hover:bg-[var(--primary)]/30 transition-colors">
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <p className="text-white/80 text-sm font-bold shrink-0 w-14 text-right">₹{item.price * item.qty}</p>
                        <button onClick={() => deleteFromCart(item.id)} className="text-white/20 hover:text-red-400 transition-colors">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {cart.length > 0 && (
                  /* ── ORDER FORM ── */
                  <div className="border-t border-white/[0.06] p-4 space-y-4 bg-[#0a0a1a]">
                    {/* Price summary */}
                    <div className="glass rounded-xl p-3 space-y-1.5 text-sm">
                      <div className="flex justify-between text-white/50">
                        <span>Subtotal</span><span>₹{Math.round(cartSubtotal)}</span>
                      </div>
                      <div className="flex justify-between text-white/50">
                        <span>Tax</span><span>₹{Math.round(cartTax)}</span>
                      </div>
                      <div className="flex justify-between text-white font-bold text-base pt-1 border-t border-white/[0.06]">
                        <span>Total</span><span className="text-[var(--primary)]">₹{Math.round(cartTotal)}</span>
                      </div>
                    </div>

                    {/* Order type */}
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { type: 'dine-in',      icon: Utensils,  label: 'Dine In' },
                        { type: 'room-service', icon: BedDouble, label: 'Room Service' },
                        { type: 'takeaway',     icon: Package2,  label: 'Takeaway' },
                        { type: 'delivery',     icon: Bike,      label: 'Delivery' },
                      ] as { type: OrderType; icon: React.ElementType; label: string }[]).map(({ type, icon: Icon, label }) => (
                        <button key={type} onClick={() => setOrderType(type)}
                          className={`flex flex-col items-center gap-1.5 py-3 rounded-xl border text-xs font-medium transition-all ${
                            orderType === type
                              ? 'border-[var(--primary)]/50 bg-[var(--primary)]/10 text-[var(--primary)]'
                              : 'border-white/10 bg-white/5 text-white/40 hover:text-white/60'
                          }`}>
                          <Icon className="w-4 h-4" />
                          {label}
                        </button>
                      ))}
                    </div>

                    {/* Customer details */}
                    <div className="space-y-2">
                      <input type="text" placeholder="Your name *" value={customerName}
                        onChange={e => setCustomerName(e.target.value)}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[var(--primary)]/40" />
                      <input type="tel" placeholder="Phone number *" value={phone}
                        onChange={e => setPhone(e.target.value)}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[var(--primary)]/40" />

                      {/* Room Service */}
                      {orderType === 'room-service' && (
                        <input type="text" placeholder="Room number *  (e.g. 101)" value={roomNumber}
                          onChange={e => setRoomNumber(e.target.value)}
                          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[var(--primary)]/40" />
                      )}

                      {/* Dine In — table optional */}
                      {orderType === 'dine-in' && (
                        tableFromQr ? (
                          <div className="w-full flex items-center gap-3 bg-[var(--primary)]/10 border border-[var(--primary)]/30 rounded-xl px-4 py-2.5">
                            <Table2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
                            <span className="text-white/80 text-sm flex-1">Table <strong className="text-[var(--primary)]">{tableName}</strong></span>
                            <span className="text-white/30 text-xs">pre-filled</span>
                          </div>
                        ) : (
                          <>
                            <input type="text" placeholder="Table number (optional)" value={tableName}
                              onChange={e => setTableName(e.target.value)}
                              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[var(--primary)]/40" />
                            {!tableName.trim() && (
                              <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-yellow-500/8 border border-yellow-500/20 text-yellow-400/80 text-xs">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>No table number? No problem — our team will call you to confirm your order before preparing.</span>
                              </div>
                            )}
                          </>
                        )
                      )}

                      {/* Delivery */}
                      {orderType === 'delivery' && (
                        <textarea placeholder="Delivery address *" value={deliveryAddress}
                          onChange={e => setDeliveryAddress(e.target.value)} rows={2}
                          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[var(--primary)]/40 resize-none" />
                      )}

                      <textarea placeholder="Special instructions (optional)" value={notes}
                        onChange={e => setNotes(e.target.value)} rows={2}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[var(--primary)]/40 resize-none" />
                    </div>

                    {orderError && (
                      <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">{orderError}</p>
                    )}

                    <button
                      onClick={handlePlaceOrder}
                      disabled={placing}
                      className="w-full py-3.5 rounded-xl font-bold text-black text-sm flex items-center justify-center gap-2 transition-opacity disabled:opacity-60"
                      style={{ background: 'var(--primary)' }}
                    >
                      {placing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                      {placing ? 'Placing order…' : `Place Order · ₹${Math.round(cartTotal)}`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}

export default function MenuPage() {
  return (
    <Suspense fallback={null}>
      <MenuPageInner />
    </Suspense>
  )
}
