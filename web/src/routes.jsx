// All 32 routes of spec 12.2, grouped by layout. Each protected group sits behind its guard;
// pages that later phases build show a placeholder that names the phase.
import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { GuestOnly, RequireLogin, RequireRole } from './auth/RequireRole.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';
import RiderLayout from './layouts/RiderLayout.jsx';
import ShopLayout from './layouts/ShopLayout.jsx';
import Categories from './pages/admin/Categories.jsx';
import AdminOrderDetail from './pages/admin/OrderDetail.jsx';
import AdminOrders from './pages/admin/Orders.jsx';
import Hostels from './pages/admin/Hostels.jsx';
import Riders from './pages/admin/Riders.jsx';
import Settings from './pages/admin/Settings.jsx';
import Slots from './pages/admin/Slots.jsx';
import UserDetail from './pages/admin/UserDetail.jsx';
import Users from './pages/admin/Users.jsx';
import ProductForm from './pages/admin/ProductForm.jsx';
import Products from './pages/admin/Products.jsx';
import { FullPageSkeleton } from './components/ui/Skeleton.jsx';
import ComingSoon from './pages/ComingSoon.jsx';
import Cart from './pages/customer/Cart.jsx';
import Checkout from './pages/customer/Checkout.jsx';
import OrderDetail from './pages/customer/OrderDetail.jsx';
import Orders from './pages/customer/Orders.jsx';
import Profile from './pages/customer/Profile.jsx';
import ChangePassword from './pages/public/ChangePassword.jsx';
import Forbidden from './pages/public/Forbidden.jsx';
import Landing from './pages/public/Landing.jsx';
import Login from './pages/public/Login.jsx';
import NotFound from './pages/public/NotFound.jsx';
import Register from './pages/public/Register.jsx';
import ProductDetail from './pages/shop/ProductDetail.jsx';
import Shop from './pages/shop/Shop.jsx';
import Available from './pages/rider/Available.jsx';
import Deliveries from './pages/rider/Deliveries.jsx';
import EnterCode from './pages/rider/EnterCode.jsx';
import RiderStats from './pages/rider/Stats.jsx';

// Loaded only when opened: the chart library is large and only the admin needs it.
const Dashboard = lazy(() => import('./pages/admin/Dashboard.jsx'));
const Stats = lazy(() => import('./pages/admin/Stats.jsx'));
const lazyPage = (page) => <Suspense fallback={<FullPageSkeleton />}>{page}</Suspense>;

const soon = (title, phase) => <ComingSoon title={title} phase={phase} />;
const customer = (element) => <RequireRole roles={['CUSTOMER']}>{element}</RequireRole>;

export const router = createBrowserRouter([
  {
    // Guests and customers.
    element: <ShopLayout />,
    children: [
      { path: '/', element: <Landing /> },
      { path: '/shop', element: <Shop /> },
      { path: '/product/:id', element: <ProductDetail /> },
      {
        path: '/login',
        element: (
          <GuestOnly>
            <Login />
          </GuestOnly>
        ),
      },
      {
        path: '/register',
        element: (
          <GuestOnly>
            <Register />
          </GuestOnly>
        ),
      },
      {
        path: '/change-password',
        element: (
          <RequireLogin>
            <ChangePassword />
          </RequireLogin>
        ),
      },
      { path: '/cart', element: customer(<Cart />) },
      { path: '/checkout', element: customer(<Checkout />) },
      { path: '/orders', element: customer(<Orders />) },
      { path: '/orders/:id', element: customer(<OrderDetail />) },
      { path: '/profile', element: customer(<Profile />) },
      { path: '/wishlist', element: customer(soon('Wishlist', 7)) },
      { path: '/403', element: <Forbidden /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    // Riders.
    path: '/rider',
    element: (
      <RequireRole roles={['RIDER']}>
        <RiderLayout />
      </RequireRole>
    ),
    children: [
      { index: true, element: <Available /> },
      { path: 'deliveries', element: <Deliveries /> },
      { path: 'deliveries/:id/complete', element: <EnterCode /> },
      { path: 'stats', element: <RiderStats /> },
    ],
  },
  {
    // The admin.
    path: '/admin',
    element: (
      <RequireRole roles={['ADMIN']}>
        <AdminLayout />
      </RequireRole>
    ),
    children: [
      { index: true, element: lazyPage(<Dashboard />) },
      { path: 'orders', element: <AdminOrders /> },
      { path: 'orders/:id', element: <AdminOrderDetail /> },
      { path: 'products', element: <Products /> },
      { path: 'products/new', element: <ProductForm /> },
      { path: 'products/:id', element: <ProductForm /> },
      { path: 'categories', element: <Categories /> },
      { path: 'hostels', element: <Hostels /> },
      { path: 'slots', element: <Slots /> },
      { path: 'riders', element: <Riders /> },
      { path: 'users', element: <Users /> },
      { path: 'users/:id', element: <UserDetail /> },
      { path: 'stats', element: lazyPage(<Stats />) },
      { path: 'settings', element: <Settings /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
