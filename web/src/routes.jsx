// All 32 routes of spec 12.2, grouped by layout. Each protected group sits behind its guard;
// pages that later phases build show a placeholder that names the phase.
import { createBrowserRouter } from 'react-router-dom';
import { GuestOnly, RequireLogin, RequireRole } from './auth/RequireRole.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';
import RiderLayout from './layouts/RiderLayout.jsx';
import ShopLayout from './layouts/ShopLayout.jsx';
import Categories from './pages/admin/Categories.jsx';
import AdminOrderDetail from './pages/admin/OrderDetail.jsx';
import AdminOrders from './pages/admin/Orders.jsx';
import ProductForm from './pages/admin/ProductForm.jsx';
import Products from './pages/admin/Products.jsx';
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
      { index: true, element: soon('Dashboard', 6) },
      { path: 'orders', element: <AdminOrders /> },
      { path: 'orders/:id', element: <AdminOrderDetail /> },
      { path: 'products', element: <Products /> },
      { path: 'products/new', element: <ProductForm /> },
      { path: 'products/:id', element: <ProductForm /> },
      { path: 'categories', element: <Categories /> },
      { path: 'hostels', element: soon('Hostels', 6) },
      { path: 'slots', element: soon('Delivery slots', 6) },
      { path: 'riders', element: soon('Riders', 6) },
      { path: 'users', element: soon('Users', 6) },
      { path: 'users/:id', element: soon('User details', 6) },
      { path: 'stats', element: soon('Statistics', 6) },
      { path: 'settings', element: soon('Landing page editor', 6) },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
