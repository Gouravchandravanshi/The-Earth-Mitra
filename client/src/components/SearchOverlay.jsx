import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Search, X } from 'lucide-react';
import { getProducts } from '../api';
import { cloudinaryImage, IMAGE_SIZES } from '../utils/cloudinaryImage';

const SUGGESTION_LIMIT = 6;
const EMPTY = { query: '', products: [], total: 0, error: false };

export default function SearchOverlay({ onClose }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(EMPTY);
  const navigate = useNavigate();
  const term = query.trim();
  const ready = term.length >= 2;
  const loading = ready && results.query !== term;

  useEffect(() => {
    const onKeyDown = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    const timer = setTimeout(() => {
      getProducts({ search: term, limit: SUGGESTION_LIMIT })
        .then(result => { if (active) setResults({ query: term, products: result.products, total: result.total, error: false }); })
        .catch(() => { if (active) setResults({ ...EMPTY, query: term, error: true }); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [term, ready]);

  function submit(event) {
    event.preventDefault();
    navigate(term ? `/products?search=${encodeURIComponent(term)}` : '/products');
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-white/96 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Search products">
      <div className="mx-auto w-full max-w-3xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <span className="text-sm uppercase tracking-widest text-gray-500">Switch to Purity, Switch to Organic</span>
          <button type="button" onClick={onClose} aria-label="Close search" className="text-gray-400 hover:text-brand-green focus-visible:text-brand-green"><X size={24} /></button>
        </div>
        <form onSubmit={submit} role="search" className="flex items-center gap-3 border-b-2 border-brand-green pb-3">
          <Search size={20} className="shrink-0 text-gray-400" aria-hidden="true" />
          <input autoFocus type="text" enterKeyHint="search" maxLength={100} value={query} onChange={event => setQuery(event.target.value)} aria-label="Search products" placeholder="Search products" className="min-w-0 flex-1 bg-transparent text-lg text-brand-charcoal placeholder-gray-400 outline-none" />
          <button type="submit" className="shrink-0 rounded-md bg-brand-green px-4 py-2 text-sm font-bold text-white hover:bg-brand-green-dark focus-visible:bg-brand-green-dark">Search</button>
        </form>
        {ready && <div className="mt-4" aria-live="polite">
          {loading ? <p className="py-3 text-sm text-gray-500">Searching…</p>
            : results.error ? <p className="py-3 text-sm text-red-700">Search is not available right now. Please try again.</p>
              : results.products.length === 0 ? <p className="py-3 text-sm text-gray-500">No products found for “{term}”.</p>
                : <>
                  <ul className="divide-y divide-gray-100">
                    {results.products.map(product => <li key={product.id}>
                      <Link to={`/products/${product.slug || product.id}`} onClick={onClose} className="flex items-center gap-3 py-3 hover:text-brand-green focus-visible:text-brand-green">
                        {product.img ? <img src={cloudinaryImage(product.img, IMAGE_SIZES.thumb)} alt="" className="h-14 w-14 shrink-0 rounded border border-gray-100 object-cover" /> : <span className="h-14 w-14 shrink-0 rounded border border-gray-100 bg-gray-50" />}
                        <span className="min-w-0 flex-1 text-sm font-semibold">{product.name}</span>
                        <span className="shrink-0 text-sm font-bold text-brand-charcoal">₹{Number(product.price).toLocaleString('en-IN')}</span>
                      </Link>
                    </li>)}
                  </ul>
                  {results.total > results.products.length && <button type="button" onClick={submit} className="mt-3 text-sm font-semibold text-brand-green underline hover:text-brand-green-dark focus-visible:text-brand-green-dark">View all {results.total} results</button>}
                </>}
        </div>}
      </div>
    </div>
  );
}
