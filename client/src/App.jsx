// =========================
// Main React App Component
// =========================
// This file sets up the main application, routing, layout logic, and responsive design for both user and admin interfaces.

// ========== REACT AND ROUTING IMPORTS ==========
import {BrowserRouter,Routes, Route,useLocation } from "react-router-dom";
import {useState,useEffect,lazy,Suspense} from "react";
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

// ========== NAVIGATION COMPONENTS ==========
import PrimaryNavbar from './components/PrimaryNavbar.jsx'
import SecondaryNavbar from './components/SecondaryNavbar.jsx'
import Footer from "./components/footer.jsx";

// ========== PUBLIC PAGES ==========
import SearchResults from "./pages/Search/SearchResults.jsx";

// ========== AUTHENTICATION PAGES ==========

// ========== USER PAGES (PROTECTED) ==========
import ShopURL from "./Routes/shopRoutes.jsx";
import ShopAll from "./pages/Shop/ShopAll.jsx";

// ========== ADMIN PAGES ==========

// ========== ADMIN - PRODUCT MANAGEMENT ==========

// ========== ADMIN - ORDER MANAGEMENT ==========

// ========== ADMIN - USER MANAGEMENT ==========

// ========== ADMIN - ANALYTICS & SEARCH ==========

// ========== ADMIN - SYSTEM MANAGEMENT ==========

// ========== ADMIN - POLICY MANAGEMENT ==========

// ========== POLICY PAGES (PUBLIC) ==========

// ========== UTILITIES & PROVIDERS ==========
import {ProtectedRoute} from "./providers/RoutesProvider.jsx";
import ScrollToTop from "./Routes/ScrollToTop.jsx";

// ========== LOADED ON DEMAND ==========
// Each of these is fetched the first time its route is opened, keeping the first download small.
const Home = lazy(() => import("./pages/Home/Home"));
const Product = lazy(() => import("./pages/Product/Product"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));
const FeeEyeTest = lazy(() => import("./pages/Home/Sections/FreeEyeTest"));
const AboutUs = lazy(() => import("./pages/About-us.jsx"));
const ThankYou = lazy(() => import("./pages/Product/ThankYou"));
const PaymentFailed = lazy(() => import("./pages/Product/PaymentFailed"));
const Accessories = lazy(() => import("./pages/Shop/Accessories.jsx"));
const Signup = lazy(() => import("./pages/Auth/SignUp"));
const Login = lazy(() => import("./pages/Auth/Login.jsx"));
const ForgotPassword = lazy(() => import("./pages/Auth/ForgotPassword.jsx"));
const ResetPassword = lazy(() => import("./pages/Auth/ResetPassword.jsx"));
const Settings = lazy(() => import("./pages/Settings/Setting.jsx"));
const Cart = lazy(() => import("./pages/Product/Cart.jsx"));
const Checkout = lazy(() => import("./pages/Product/Checkout.jsx"));
const OrderDetails = lazy(() => import("./pages/Product/OrderDetails.jsx"));
const Lens = lazy(() => import("./pages/Lens/Lens.jsx"));
const BookingForm = lazy(() => import("./components/EyeTest/BookingForm.jsx"));
const DashBoard = lazy(() => import("./pages/Admin/Dashboard.jsx"));
const AdminHome = lazy(() => import("./pages/Admin/Home.jsx"));
const Products = lazy(() => import("./pages/Admin/Products/Products.jsx"));
const AddProduct = lazy(() => import("./pages/Admin/Products/AddProduct.jsx"));
const EditProduct = lazy(() => import("./pages/Admin/Products/EditProduct.jsx"));
const BulkUploadProducts = lazy(() => import("./pages/Admin/Products/BulkUploadProducts.jsx"));
const GoogleMerchant = lazy(() => import("./pages/Admin/Products/GoogleMerchant.jsx"));
const Shopping = lazy(() => import("./pages/Admin/Shopping.jsx"));
const OrderManagement = lazy(() => import("./pages/Admin/OrderManagement.jsx"));
const User = lazy(() => import("./pages/Admin/Users/User.jsx"));
const AddUser = lazy(() => import("./pages/Admin/Users/AddUser.jsx"));
const ViewUser = lazy(() => import("./pages/Admin/Users/ViewUser.jsx"));
const Trending = lazy(() => import("./pages/Admin/Trending.jsx"));
const Search = lazy(() => import("./pages/Admin/Search.jsx"));
const Attributes = lazy(() => import("./pages/Admin/Attributes.jsx"));
const EyeTestManagement = lazy(() => import("./pages/Admin/EyeTestManagement.jsx"));
const CancellationPolicy = lazy(() => import("./pages/Admin/CancellationPolicy.jsx"));
const PrivacyPolicyAdmin = lazy(() => import("./pages/Admin/PrivacyPolicy.jsx"));
const ShippingPolicyAdmin = lazy(() => import("./pages/Admin/ShippingPolicy.jsx"));
const TermsAndConditionsAdmin = lazy(() => import("./pages/Admin/TermsAndConditions.jsx"));
const PrivacyPolicy = lazy(() => import("./pages/Policies/PrivacyPolicy.jsx"));
const ContactUs = lazy(() => import("./pages/Policies/ContactUs.jsx"));
const RefundPolicy = lazy(() => import("./pages/Policies/RefundPolicy.jsx"));
const ShippingPolicy = lazy(() => import("./pages/Policies/ShippingPolicy.jsx"));
const TermsAndConditions = lazy(() => import("./pages/Policies/TermsAndConditions.jsx"));

/**
 * Page Component - Sets document title for each route
 */
const Page = ({ title, children }) => {
  useEffect(() => {
    document.title = title;
  }, [title]);

  return children;
};

/**
 * Layout Component - Handles Navigation Display Logic
 * Controls when to show/hide navigation bars based on current route
 */
const Layout = () => {
  const location = useLocation();
  const [isMobileView, setIsMobileView] = useState(false);

  // Routes where navigation bars should be hidden (exact matches)
  const hideNavbarsExact = ["/login", "/signup", "/forgot-password", "/reset-password"];

  // Check if current route should hide navigation bars
  const shouldHideNavbar =
    hideNavbarsExact.includes(location.pathname) || location.pathname.includes("/Admin")||location.pathname.includes("/admin")  || location.pathname.includes("/lens");

  // Handle responsive viewport changes
  useEffect(() => {
    const checkViewportWidth = () => {
      setIsMobileView(window.innerWidth < 768);
    };

    checkViewportWidth(); // Check width on mount
    window.addEventListener("resize", checkViewportWidth); // Listen for window resize

    return () => window.removeEventListener("resize", checkViewportWidth); // Cleanup
  }, []);

  const isAdminRoute = location.pathname.includes("/Admin") || location.pathname.includes("/admin");

  // Show desktop-only message for admin routes on mobile
  if (isAdminRoute && isMobileView) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 text-center px-4">
        <div className="bg-white p-8 rounded-lg shadow-lg max-w-md">
          <h1 className="text-2xl font-bold text-red-500 mb-4">Desktop Access Required</h1>
          <p className="text-gray-700">
            This page can only be accessed from a desktop device. Please switch to a device with a larger screen (≥768px).
          </p>
        </div>
      </div>
    );
  }

  // Render navigation bars conditionally
  return (
    <>
      {/* Show navbars unless on login/signup/admin/lens routes */}
      {!shouldHideNavbar && (
        <>
        <div className=" top-0 left-0 z-[9999] flex min-h-10 w-full items-center justify-center gap-3 border-b border-[#e5484d]/30 bg-[#0a0a0a]/95 px-4 py-2 text-center backdrop-blur-md">
  <span className="relative flex h-2 w-2 shrink-0">
    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#e5484d] opacity-75" />
    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#e5484d]" />
  </span>

  <p className="font-mono text-[10px] leading-relaxed tracking-[0.08em] text-white/70 sm:text-xs">
    <span className="font-semibold text-[#e5484d]">
      SYSTEM NOTICE
    </span>
    <span className="mx-2 text-white/20">|</span>
    Website currently under maintenance. Some features may not work as expected.
    <span className="ml-1 text-white/40">
      We apologize for the inconvenience.
    </span>
  </p>
</div>
          <PrimaryNavbar />
          <SecondaryNavbar />
        </>
      )}
    </>
  );
};

/**
 * Layout2 Component - Handles Footer Display Logic
 * Controls when to show/hide footer based on current route
 */
const Layout2 = () => {
  const location = useLocation();
  const [isMobileView, setIsMobileView] = useState(false);

  // Routes where footer should be hidden (exact matches)
  const hideNavbarsExact = ["/login", "/signup", "/forgot-password", "/reset-password", "/admin"];

  // Check if current route should hide footer
  const shouldHideNavbar =
    hideNavbarsExact.includes(location.pathname) || location.pathname.includes("/Admin") ||location.pathname.includes("/admin") || location.pathname.includes("/lens");

  // Handle responsive viewport changes
  useEffect(() => {
    const checkViewportWidth = () => {
      setIsMobileView(window.innerWidth < 768);
    };

    checkViewportWidth(); // Check width on mount
    window.addEventListener("resize", checkViewportWidth); // Listen for window resize

    return () => window.removeEventListener("resize", checkViewportWidth); // Cleanup
  }, []);

  const isAdminRoute = location.pathname.includes("/Admin");

  // Show desktop-only message for admin routes on mobile
  if (isAdminRoute && isMobileView) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 text-center px-4">
        <div className="bg-white p-8 rounded-lg shadow-lg max-w-md">
          <h1 className="text-2xl font-bold text-red-500 mb-4">Desktop Access Required</h1>
          <p className="text-gray-700">
            This page can only be accessed from a desktop device. Please switch to a device with a larger screen (≥768px).
          </p>
        </div>
      </div>
    );
  }

  // Render footer conditionally
  return (
    <>
      {/* Show footer unless on login/signup/admin/lens routes */}
      {!shouldHideNavbar && (
        <>
          <Footer />
        </>
      )}
    </>
  );
};

/**
 * Main App Component - Application Entry Point
 * Handles routing, layout management, and responsive design
 */
export default function App() {
 
  const [isMobileView, setIsMobileView] = useState(false);
  
  // Handle responsive viewport changes for main app
  useEffect(() => {
    const checkViewportWidth = () => {
      setIsMobileView(window.innerWidth < 768);
    };

    checkViewportWidth(); // Check on mount
    window.addEventListener('resize', checkViewportWidth); // Check on resize

    return () => window.removeEventListener('resize', checkViewportWidth); // Cleanup
  }, []);
  
  return <div className="h-screen">
    
    <BrowserRouter>
    <ScrollToTop/>
      <ToastContainer
        position="top-center"
        autoClose={2000}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        pauseOnHover
        draggable
        theme="colored"
        toastStyle={{ zIndex: 999999 }}
      />
     {/* Navigation Layout - Controls when to show/hide navbars */}
     <Layout />

    <Suspense fallback={<div role='status' className='flex justify-center items-center min-h-screen'>Loading...</div>}>
    <Routes>

      {/* ========== PUBLIC ROUTES ========== */}
      {/* These routes are accessible to all users without authentication */}
      
      <Route
        path="/"
        element={
          <Page title="Arora Opticals | Home">
            <Home />
          </Page>
        }
      />
      <Route
        path="/signup"
        element={
          <Page title="Arora Opticals | Sign Up">
            <Signup />
          </Page>
        }
      />
      <Route
        path="/login"
        element={
          <Page title="Arora Opticals | Login">
            <Login />
          </Page>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <Page title="Arora Opticals | Forgot password">
            <ForgotPassword />
          </Page>
        }
      />
      <Route
        path="/reset-password"
        element={
          <Page title="Arora Opticals | Reset password">
            <ResetPassword />
          </Page>
        }
      />
      <Route
        path="/shop"
        element={
          <Page title="Arora Opticals | Shop All Eyewear">
            <ShopAll />
          </Page>
        }
      />
      <Route
        path="/shop/:category/:audience"
        element={
          <Page title="Arora Opticals | Shop">
            <ShopURL />
          </Page>
        }
      />
      <Route
        path="/product/:id"
        element={
          <Page title="Arora Opticals | Product Details">
            <Product />
          </Page>
        }
      />
      <Route
        path="/search"
        element={
          <Page title="Arora Opticals | Search Results">
            <SearchResults />
          </Page>
        }
      />
      <Route
        path="/blog"
        element={
          <Page title="Arora Opticals | Blog">
            <Blog />
          </Page>
        }
      />
      <Route
        path="/blog/:slug"
        element={
          <Page title="Arora Opticals | Blog">
            <BlogPost />
          </Page>
        }
      />
      <Route
        path="/free-eye-test"
        element={
          <Page title="Arora Opticals | Free Eye Test">
            <FeeEyeTest />
          </Page>
        }
      />
      <Route
        path="/privacy-policy"
        element={
          <Page title="Arora Opticals | Privacy Policy">
            <PrivacyPolicy />
          </Page>
        }
      />
      <Route
        path="/contact-us"
        element={
          <Page title="Arora Opticals | Contact Us">
            <ContactUs />
          </Page>
        }
      />
      <Route
        path="/refund-policy"
        element={
          <Page title="Arora Opticals | Refund Policy">
            <RefundPolicy />
          </Page>
        }
      />
      <Route
        path="/shipping-policy"
        element={
          <Page title="Arora Opticals | Shipping Policy">
            <ShippingPolicy />
          </Page>
        }
      />
      <Route
        path="/terms-and-conditions"
        element={
          <Page title="Arora Opticals | Terms and Conditions">
            <TermsAndConditions />
          </Page>
        }
      />
      <Route
        path="/about-us"
        element={
          <Page title="Arora Opticals | About Us">
            <AboutUs />
          </Page>
        }
      />
      <Route
        path="/thank-you"
        element={
          <Page title="Arora Opticals | Thank You">
            <ThankYou />
          </Page>
        }
      />
      <Route
        path="/failed"
        element={
          <Page title="Arora Opticals | Payment Failed">
            <PaymentFailed />
          </Page>
        }
      />
      <Route
        path="/accessories"
        element={
          <Page title="Arora Opticals | Accessories">
            <Accessories />
          </Page>
        }
      />
      <Route
        path="*"
        element={
          <Page title="Arora Opticals | Page Not Found">
            <h1>Not Found</h1>
          </Page>
        }
      />

      {/* ========== PROTECTED USER ROUTES ========== */}
      {/* These routes require user authentication */}
      <Route element={<ProtectedRoute/>}>
        <Route
          path="/cart"
          element={
            <Page title="Arora Opticals | Cart">
              <Cart />
            </Page>
          }
        />
        <Route
          path="/checkout"
          element={
            <Page title="Arora Opticals | Checkout">
              <Checkout />
            </Page>
          }
        />
        <Route
          path="/order/:orderId"
          element={
            <Page title="Arora Opticals | Order Details">
              <OrderDetails />
            </Page>
          }
        />
        <Route
          path="/settings"
          element={
            <Page title="Arora Opticals | Settings">
              <Settings />
            </Page>
          }
        />
        <Route
          path="/lens/:id"
          element={
            <Page title="Arora Opticals | Lens">
              <Lens />
            </Page>
          }
        />
        <Route
          path="/eye-test"
          element={
            <Page title="Arora Opticals | Eye Test Booking">
              <BookingForm />
            </Page>
          }
        />
      </Route>

      {/* ========== ADMIN ROUTES ========== */}
      {/* These routes require admin authentication and desktop access */}
      <Route element={<ProtectedRoute/>}>
        <Route
          path="/admin"
          element={
            <Page title="Arora Opticals Admin | Dashboard">
              <DashBoard />
            </Page>
          }
        >
          {/* Admin Dashboard - Main admin interface */}
          <Route
            index
            element={
              <Page title="Arora Opticals Admin | Dashboard">
                <AdminHome />
              </Page>
            }
          />
          
          {/* Product Management */}
          <Route
            path="products"
            element={
              <Page title="Arora Opticals Admin | Products">
                <Products />
              </Page>
            }
          />
          <Route
            path="add-product"
            element={
              <Page title="Arora Opticals Admin | Add Product">
                <AddProduct />
              </Page>
            }
          />
          <Route
            path="edit-product/:id"
            element={
              <Page title="Arora Opticals Admin | Edit Product">
                <EditProduct />
              </Page>
            }
          />
          <Route
            path="products/bulk-upload"
            element={
              <Page title="Arora Opticals Admin | Bulk Upload Products">
                <BulkUploadProducts />
              </Page>
            }
          />
          
          <Route
            path="google-merchant"
            element={
              <Page title="Arora Opticals Admin | Google Merchant">
                <GoogleMerchant />
              </Page>
            }
          />

          {/* Order Management */}
          <Route
            path="orders"
            element={
              <Page title="Arora Opticals Admin | Orders">
                <Shopping />
              </Page>
            }
          />
          <Route
            path="order-management"
            element={
              <Page title="Arora Opticals Admin | Order Management">
                <OrderManagement />
              </Page>
            }
          />
          
          {/* User Management */}
          <Route
            path="user"
            element={
              <Page title="Arora Opticals Admin | Users">
                <User />
              </Page>
            }
          />
          <Route
            path="add-user"
            element={
              <Page title="Arora Opticals Admin | Add User">
                <AddUser />
              </Page>
            }
          />
          <Route
            path="view-user/:id"
            element={
              <Page title="Arora Opticals Admin | View User">
                <ViewUser />
              </Page>
            }
          />
          
          {/* Analytics and Search */}
          <Route
            path="analytics"
            element={
              <Page title="Arora Opticals Admin | Analytics">
                <Trending />
              </Page>
            }
          />
          <Route
            path="search"
            element={
              <Page title="Arora Opticals Admin | Search">
                <Search />
              </Page>
            }
          />
          
          {/* System Management */}
          <Route
            path="attributes"
            element={
              <Page title="Arora Opticals Admin | Attributes">
                <Attributes />
              </Page>
            }
          />
          <Route
            path="eye-test-management"
            element={
              <Page title="Arora Opticals Admin | Eye Test Management">
                <EyeTestManagement />
              </Page>
            }
          />
          
          {/* Policy Management */}
          <Route
            path="cancellation-policy"
            element={
              <Page title="Arora Opticals Admin | Cancellation Policy">
                <CancellationPolicy />
              </Page>
            }
          />
          <Route
            path="privacy-policy"
            element={
              <Page title="Arora Opticals Admin | Privacy Policy">
                <PrivacyPolicyAdmin />
              </Page>
            }
          />
          <Route
            path="shipping-policy"
            element={
              <Page title="Arora Opticals Admin | Shipping Policy">
                <ShippingPolicyAdmin />
              </Page>
            }
          />
          <Route
            path="terms-and-conditions"
            element={
              <Page title="Arora Opticals Admin | Terms and Conditions">
                <TermsAndConditionsAdmin />
              </Page>
            }
          />
          
          {/* Fallback for admin routes */}
          <Route
            path="*"
            element={
              <Page title="Arora Opticals Admin | Page Not Found">
                <p className="text-red-500 text-center">Page not found</p>
              </Page>
            }
          />
        </Route>
      </Route>
     
    </Routes>
    </Suspense>
    
    {/* Footer Layout - Controls when to show/hide footer */}
    <Layout2/>
  </BrowserRouter>
  </div>
  
}

