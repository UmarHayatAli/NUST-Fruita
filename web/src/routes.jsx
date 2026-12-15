// All 32 routes of spec 12.2, /credits (D77), and /forgot-password and /admin/reset-requests
// (D81), grouped by layout. Each protected group sits behind its guard.
import { lazy } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { GuestOnly, RequireLogin, RequireRole } from './auth/RequireRole.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';
import RiderLayout from './layouts/RiderLayout.jsx';
import ShopLayout from './layouts/ShopLayout.jsx';
import Landing from './pages/public/Landing.jsx';

// Every page except the landing page is loaded when it is first opened, so a visitor never
// downloads the admin's code. The layouts show a skeleton meanwhile.
const Categories = lazy(() => import('./pages/admin/Categories.jsx'));
const AdminOrderDetail = lazy(() => import('./pages/admin/OrderDetail.jsx'));
const AdminOrders = lazy(() => import('./pages/admin/Orders.jsx'));
const Hostels = lazy(() => import('./pages/admin/Hostels.jsx'));
const Riders = lazy(() => import('./pages/admin/Riders.jsx'));
const Settings = lazy(() => import('./pages/admin/Settings.jsx'));
const Slots = lazy(() => import('./pages/admin/Slots.jsx'));
const UserDetail = lazy(() => import('./pages/admin/UserDetail.jsx'));
const Users = lazy(() => import('./pages/admin/Users.jsx'));
const ProductForm = lazy(() => import('./pages/admin/ProductForm.jsx'));
const ResetRequests = lazy(() => import('./pages/admin/ResetRequests.jsx'));
const Products = lazy(() => import('./pages/admin/Products.jsx'));
const Cart = lazy(() => import('./pages/customer/Cart.jsx'));
const Checkout = lazy(() => import('./pages/customer/Checkout.jsx'));
const OrderDetail = lazy(() => import('./pages/customer/OrderDetail.jsx'));
const Orders = lazy(() => import('./pages/customer/Orders.jsx'));
const Profile = lazy(() => import('./pages/customer/Profile.jsx'));
const Wishlist = lazy(() => import('./pages/customer/Wishlist.jsx'));
const ChangePassword = lazy(() => import('./pages/public/ChangePassword.jsx'));
const Credits = lazy(() => import('./pages/public/Credits.jsx'));
const Forbidden = lazy(() => import('./pages/public/Forbidden.jsx'));
const ForgotPassword = lazy(() => import('./pages/public/ForgotPassword.jsx'));
const Login = lazy(() => import('./pages/public/Login.jsx'));
const NotFound = lazy(() => import('./pages/public/NotFound.jsx'));
const Register = lazy(() => import('./pages/public/Register.jsx'));
const ProductDetail = lazy(() => import('./pages/shop/ProductDetail.jsx'));
const Shop = lazy(() => import('./pages/shop/Shop.jsx'));
const Available = lazy(() => import('./pages/rider/Available.jsx'));
const Deliveries = lazy(() => import('./pages/rider/Deliveries.jsx'));
const EnterCode = lazy(() => import('./pages/rider/EnterCode.jsx'));
const RiderStats = lazy(() => import('./pages/rider/Stats.jsx'));
const RiderCash = lazy(() => import('./pages/rider/Cash.jsx'));
const Cash = lazy(() => import('./pages/admin/Cash.jsx'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard.jsx'));
const Stats = lazy(() => import('./pages/admin/Stats.jsx'));

const customer = (element) => <RequireRole roles={['CUSTOMER']}>{element}</RequireRole>;

export const router = createBrowserRouter([
  {
    // Guests and customers.
    element: <ShopLayout />,
    children: [
      { path: '/', element: <Landing /> },
      { path: '/shop', element: <Shop /> },
      { path: '/product/:id', element: <ProductDetail /> },
      { path: '/credits', element: <Credits /> },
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
        path: '/forgot-password',
        element: (
          <GuestOnly>
            <ForgotPassword />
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
      { path: '/wishlist', element: customer(<Wishlist />) },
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
      { path: 'cash', element: <RiderCash /> },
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
      { index: true, element: <Dashboard /> },
      { path: 'orders', element: <AdminOrders /> },
      { path: 'orders/:id', element: <AdminOrderDetail /> },
      { path: 'products', element: <Products /> },
      { path: 'products/new', element: <ProductForm /> },
      { path: 'products/:id', element: <ProductForm /> },
      { path: 'categories', element: <Categories /> },
      { path: 'hostels', element: <Hostels /> },
      { path: 'slots', element: <Slots /> },
      { path: 'riders', element: <Riders /> },
      { path: 'cash', element: <Cash /> },
      { path: 'users', element: <Users /> },
      { path: 'users/:id', element: <UserDetail /> },
      { path: 'reset-requests', element: <ResetRequests /> },
      { path: 'stats', element: <Stats /> },
      { path: 'settings', element: <Settings /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
