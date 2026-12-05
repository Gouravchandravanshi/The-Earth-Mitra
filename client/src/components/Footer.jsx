import { useState } from 'react';
import { Link } from 'react-router';
import BrandLogo from './BrandLogo';
const EXPLORE = [
    { label: 'Home', to: '/' },
    { label: 'Products', to: '/products' },
    { label: 'Collections', to: '/collections' },
    { label: 'Blogs', to: '/blogs' },
    { label: 'About Us', to: '/about' },
    { label: 'Contact Us', to: '/contact' },
];
const POLICIES = [
    { label: 'Privacy Policy', to: '/pages/privacy-policy' },
    { label: 'Refund Policy', to: '/pages/refund-policy' },
    { label: 'Shipping Policy', to: '/pages/shipping-policy' },
    { label: 'Terms of Service', to: '/pages/terms-of-service' },
    { label: 'Cancellation Policy', to: '/pages/cancellation-policy' },
];
const SOCIALS = [
    {
        name: 'Facebook',
        icon: (<svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
        <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>
      </svg>),
    },
    {
        name: 'Instagram',
        icon: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
        <circle cx="12" cy="12" r="4"/>
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>
      </svg>),
    },
    {
        name: 'YouTube',
        icon: (<svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
        <path d="M22.54 6.42a2.78 2.78 0 0 0-1.95-1.96C18.88 4 12 4 12 4s-6.88 0-8.59.46a2.78 2.78 0 0 0-1.95 1.96A29 29 0 0 0 1 12a29 29 0 0 0 .46 5.58A2.78 2.78 0 0 0 3.41 19.6C5.12 20 12 20 12 20s6.88 0 8.59-.46a2.78 2.78 0 0 0 1.95-1.95A29 29 0 0 0 23 12a29 29 0 0 0-.46-5.58zM10 15.5l.01-7 6 3.5-6.01 3.5z"/>
      </svg>),
    },
    {
        name: 'LinkedIn',
        icon: (<svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
        <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2z"/><circle cx="4" cy="4" r="2"/>
      </svg>),
    },
];
const PAYMENT_ICONS = [
    { label: 'Visa', bg: '#1A1F71', text: 'white', abbr: 'VISA', style: { fontStyle: 'italic', fontSize: '9px', fontWeight: 700 } },
    { label: 'Mastercard', bg: '#EB001B', text: 'white', abbr: 'MC', style: { fontSize: '9px', fontWeight: 700 } },
    { label: 'RuPay', bg: '#008C44', text: 'white', abbr: 'RuPay', style: { fontSize: '7px', fontWeight: 700 } },
    { label: 'UPI', bg: '#6B3FA0', text: 'white', abbr: 'UPI', style: { fontSize: '9px', fontWeight: 700 } },
    { label: 'PayTM', bg: '#00BAF2', text: 'white', abbr: 'Paytm', style: { fontSize: '7px', fontWeight: 700 } },
    { label: 'Amazon Pay', bg: '#FF9900', text: 'white', abbr: 'APay', style: { fontSize: '7px', fontWeight: 700 } },
    { label: 'LazyPay', bg: '#F15A29', text: 'white', abbr: 'Lazy', style: { fontSize: '7px', fontWeight: 700 } },
];
export default function Footer() {
    const [email, setEmail] = useState('');
    const [subbed, setSubbed] = useState(false);
    function handleSubscribe(e) {
        e.preventDefault();
        if (email) {
            setSubbed(true);
            setEmail('');
        }
    }
    return (<footer className="bg-brand-charcoal text-white border-t-4 border-brand-accent">
      {/* Top strip */}
      <div className="border-b border-white/10">
        <div className="max-w-[1680px] mx-auto px-5 lg:px-10 py-10">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-8">

            {/* Brand column */}
            <div className="col-span-2 md:col-span-3 lg:col-span-1">
              <Link to="/" aria-label="Earth Mitra Farmers home" className="brand-logo-link mb-4 inline-flex">
                <BrandLogo className="w-28" />
              </Link>
              <p className="text-xs text-white/75 leading-relaxed mb-5">
                Traditional Indian foods, thoughtfully sourced from trusted farmers and brought from farms to kitchens.
              </p>
              <div className="flex gap-2">
                {SOCIALS.map(s => (<a key={s.name} href="#" aria-label={s.name} className="w-8 h-8 rounded-full border border-white/20 flex items-center justify-center text-white/75 hover:bg-brand-green hover:text-white hover:border-brand-accent focus-visible:bg-brand-green focus-visible:text-white transition-all focus-visible:border-brand-accent">
                    {s.icon}
                  </a>))}
              </div>
            </div>

            {/* Explore */}
            <div>
              <div className="text-sm font-semibold text-brand-mint mb-4 uppercase tracking-wider">Explore</div>
              <ul className="space-y-2.5">
                {EXPLORE.map(l => (<li key={l.label}>
                    <Link to={l.to} className="text-xs text-white/75 hover:text-brand-mint focus-visible:text-brand-mint transition-colors">{l.label}</Link>
                  </li>))}
              </ul>
            </div>

            {/* Policies */}
            <div>
              <div className="text-sm font-semibold text-brand-mint mb-4 uppercase tracking-wider">Policies</div>
              <ul className="space-y-2.5">
                {POLICIES.map(l => (<li key={l.label}>
                    <Link to={l.to} className="text-xs text-white/75 hover:text-brand-mint focus-visible:text-brand-mint transition-colors">{l.label}</Link>
                  </li>))}
              </ul>
            </div>

            {/* Cities */}
            <div>
              <div className="text-sm font-semibold text-brand-mint mb-4 uppercase tracking-wider">Delivery</div>
              <p className="text-xs text-white/75 leading-relaxed">We deliver across most locations in India. Availability depends on courier serviceability for your address.</p>
            </div>

            {/* Subscribe */}
            <div className="col-span-2 md:col-span-3 lg:col-span-1">
              <div className="text-sm font-semibold text-brand-mint mb-4 uppercase tracking-wider">Subscribe</div>
              <p className="text-xs text-white/75 leading-relaxed mb-4">
                Get exclusive offers, recipes, and organic living tips straight to your inbox.
              </p>
              {subbed ? (<p className="text-xs text-brand-mint font-medium">✓ You're subscribed!</p>) : (<form onSubmit={handleSubscribe} className="flex gap-2">
                  <input type="email" aria-label="Email for newsletter" value={email} placeholder="Your email" onChange={e => setEmail(e.target.value)} className="min-w-0 flex-1 bg-white/10 border border-white/20 rounded-lg px-3 py-2.5 text-xs text-white placeholder:text-white/75 outline-none focus:border-brand-mint transition-all"/>
                  <button type="submit" aria-label="Subscribe to newsletter" className="shrink-0 bg-brand-green hover:bg-brand-green-dark text-white rounded-lg px-3 py-2.5 transition-colors focus-visible:bg-brand-green-dark">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M5 12h14M12 5l7 7-7 7"/>
                    </svg>
                  </button>
                </form>)}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="max-w-[1680px] mx-auto px-5 lg:px-10 py-5">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-xs text-white/60">© 2026 The Earth Mitra Farmers. All rights reserved.</p>

          {/* We Accept */}
          <div className="flex max-w-full flex-wrap items-center justify-center gap-2">
            <span className="text-xs text-white/60 mr-1">We Accept</span>
            {PAYMENT_ICONS.map(p => (<span key={p.label} className="h-6 min-w-[36px] rounded flex items-center justify-center px-1" style={{ backgroundColor: p.bg, color: p.text, ...p.style }}>
                {p.abbr}
              </span>))}
          </div>
        </div>
      </div>
    </footer>);
}
