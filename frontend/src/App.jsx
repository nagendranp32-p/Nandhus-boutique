import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import BrandSplash from './components/BrandSplash';
import LoadingScreen from './components/LoadingScreen';
import Navbar from './components/Navbar';
import MenuDrawer from './components/MenuDrawer';
import Home from './pages/Home';
import ProductDetails from './pages/ProductDetails';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import SalesDetails from './pages/SalesDetails';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';
const CACHE_KEY = 'nandhus_products_cache_v1';

const api = axios.create({
  baseURL: API_URL,
  timeout: 25000,
});

export default function App() {
  const [products, setProducts] = useState(() => {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  const [loading, setLoading] = useState(() => {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      return !cached || JSON.parse(cached).length === 0;
    } catch {
      return true;
    }
  });

  const [showSplash, setShowSplash] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [currentView, setCurrentView] = useState('home'); // 'home' | 'details' | 'admin-login' | 'admin' | 'sales'
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [isAdminAuthed, setIsAdminAuthed] = useState(false);

  const syncProducts = useCallback((updater) => {
    setProducts((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const fetchProducts = useCallback(async () => {
    try {
      const res = await api.get('/products');
      const list = Array.isArray(res.data) ? res.data : [];
      syncProducts(list);
    } catch (err) {
      console.error('Failed to fetch products:', err);
    } finally {
      setLoading(false);
    }
  }, [syncProducts]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleSelectProduct = useCallback((product) => {
    setSelectedProduct(product);
    setCurrentView('details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // 0ms Instant Optimistic Delete
  const handleDeleteProduct = useCallback(
    async (id) => {
      let deletedItem = null;
      let deletedIndex = -1;

      syncProducts((prev) => {
        deletedIndex = prev.findIndex((item) => item.id === id);
        if (deletedIndex !== -1) deletedItem = prev[deletedIndex];
        return prev.filter((item) => item.id !== id);
      });

      try {
        await api.delete(`/products/${id}`);
      } catch (err) {
        console.error('Delete failed, restoring item:', err);
        if (deletedItem) {
          syncProducts((prev) => {
            const restored = [...prev];
            restored.splice(Math.max(0, deletedIndex), 0, deletedItem);
            return restored;
          });
        }
        alert('Delete failed. Please check your connection.');
      }
    },
    [syncProducts]
  );

  // 0ms Instant Add / Update
  const handleProductSaved = useCallback(
    (savedProduct) => {
      if (savedProduct && savedProduct.id) {
        syncProducts((prev) => {
          const exists = prev.some((p) => p.id === savedProduct.id);
          return exists
            ? prev.map((p) => (p.id === savedProduct.id ? savedProduct : p))
            : [savedProduct, ...prev];
        });
      } else {
        fetchProducts();
      }
    },
    [syncProducts, fetchProducts]
  );

  const handleNavigate = useCallback(
    (view) => {
      setMenuOpen(false);
      if (view === 'admin' && !isAdminAuthed) {
        setCurrentView('admin-login');
      } else {
        setCurrentView(view);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [isAdminAuthed]
  );

  const handleOpenMenu = useCallback(() => {
    setMenuOpen(true);
  }, []);

  const handleToggleMenu = useCallback(() => {
    setMenuOpen((prev) => !prev);
  }, []);

  const handleCloseMenu = useCallback(() => {
    setMenuOpen(false);
  }, []);

  if (showSplash) {
    return <BrandSplash onFinish={() => setShowSplash(false)} />;
  }

  return (
    <div className="app-shell">
      <Navbar
        currentView={currentView}
        onNavigate={handleNavigate}
        onOpenMenu={handleOpenMenu}
        onMenuClick={handleOpenMenu}
        onToggleMenu={handleToggleMenu}
      />

      <MenuDrawer
        isOpen={menuOpen}
        open={menuOpen}
        onClose={handleCloseMenu}
        onNavigate={handleNavigate}
        isAdminAuthed={isAdminAuthed}
      />

      {loading && products.length === 0 ? (
        <LoadingScreen />
      ) : currentView === 'details' && selectedProduct ? (
        <ProductDetails
          product={selectedProduct}
          allProducts={products}
          onSelectProduct={handleSelectProduct}
          onBack={() => handleNavigate('home')}
        />
      ) : currentView === 'admin-login' ? (
        <AdminLogin
          onSuccess={() => {
            setIsAdminAuthed(true);
            setCurrentView('admin');
          }}
          onCancel={() => handleNavigate('home')}
        />
      ) : currentView === 'admin' && isAdminAuthed ? (
        <AdminDashboard
          products={products}
          onProductSaved={handleProductSaved}
          onDeleteProduct={handleDeleteProduct}
          onRefresh={fetchProducts}
          onOpenSales={() => handleNavigate('sales')}
          onBack={() => handleNavigate('home')}
          onLogout={() => {
            setIsAdminAuthed(false);
            handleNavigate('home');
          }}
        />
      ) : currentView === 'sales' && isAdminAuthed ? (
        <SalesDetails
          products={products}
          onBack={() => handleNavigate('admin')}
        />
      ) : (
        <Home
          products={products}
          loading={loading}
          onSelectProduct={handleSelectProduct}
        />
      )}
    </div>
  );
}