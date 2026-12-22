import { cartItemKey } from '../utils/productVariants';
import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { getCurrentUser, logoutUser, trackPageView, trackProductClick } from '../api';
export default function Root() {
    const [cartItems, setCartItems] = useState([]);
    const [user, setUser] = useState(null);
    const userActionRef = useRef(false);
    useEffect(() => {
        let active = true;
        getCurrentUser().then((currentUser) => {
            if (active && !userActionRef.current) setUser(currentUser);
        }).catch(() => {
            if (active && !userActionRef.current) setUser(null);
        });
        return () => { active = false; };
    }, []);
    function addToCart(product, quantity = 1, { track = 'add_to_cart' } = {}) {
        trackProductClick(track, product?.slug);
        setCartItems(prev => {
            const key = cartItemKey(product);
            const limit = Math.min(product.stock ?? 100, 100);
            if (limit < 1) return prev;
            const existing = prev.find(i => cartItemKey(i) === key);
            if (existing)
                return prev.map(i => cartItemKey(i) === key ? { ...i, qty: Math.min(limit, i.qty + quantity) } : i);
            return [...prev, { ...product, cartKey: key, qty: Math.min(limit, quantity) }];
        });
    }
    function removeFromCart(key) {
        setCartItems(prev => prev.filter(i => cartItemKey(i) !== key));
    }
    function clearCart() {
        setCartItems([]);
    }
    function login(currentUser) {
        userActionRef.current = true;
        setUser(currentUser);
    }
    async function logout() {
        userActionRef.current = true;
        setUser(null);
        try { await logoutUser(); } catch { /* A missing/expired session is already logged out locally. */ }
    }
    const ctx = { addToCart, cartItems, clearCart, user, login, logout };
    const { pathname } = useLocation();
    const lastTrackedRef = useRef({ path: '', at: 0 });
    useEffect(() => {
        // StrictMode runs effects twice in development; count a path once per 2s.
        const now = Date.now();
        if (lastTrackedRef.current.path === pathname && now - lastTrackedRef.current.at < 2000) return;
        lastTrackedRef.current = { path: pathname, at: now };
        trackPageView(pathname);
    }, [pathname]);
    // ADDED (new flow): checkout page has its own minimal header, so hide the main Navbar/Footer there
    const isCheckout = pathname === '/checkout';
    return (<div className="min-h-screen flex flex-col bg-white" style={{ fontFamily: 'Poppins, sans-serif' }}>
      {!isCheckout && <Navbar cartItems={cartItems} onRemoveCart={removeFromCart} user={user} onLogin={login} onLogout={logout}/>}
      <main className="flex-1">
        <Outlet context={ctx}/>
      </main>
      {!isCheckout && <Footer />}
    </div>);
}
