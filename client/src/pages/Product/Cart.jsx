import React,{useState,useEffect} from 'react';
import { useSelector } from 'react-redux';
import replacementPolicyIcon from '../../assets/images/icons/replacementPolicy.svg';
import deliveryTimeIcon from '../../assets/images/icons/deliveryTime.svg';
import { api } from '@/lib/axios';
import { useNavigate } from 'react-router-dom';
import CartOrderSummary from './CartOrderSummary';
import CartItem from './CartItem';
import { formatINR } from '@/components/IntToPrice';
import { toast } from 'react-toastify';
import { MAX_LINE_QUANTITY } from '@/lib/inventory';

export default function Cart(){
    const [cartItems, setCartItems] = useState([]);
    const [totalPrice, setTotalPrice] = useState(0);
    const [deliveryPrice, setDeliveryPrice] = useState(0);
    const [discount, setDiscount] = useState(0);
    const [finalPrice, setFinalPrice] = useState(0);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const { user } = useSelector((state) => state.auth);
    const navigate = useNavigate();

    // Fetch cart items on mount, and again when the tab becomes visible so stock bought by
    // others (or a cart changed in another browser) is noticed without a manual refresh.
    useEffect(() => {
        fetchCartItems();
        const onVisible = () => { if (document.visibilityState === 'visible') fetchCartItems(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [user]);

    const fetchCartItems = async () => {
        if (!user) return;

        try {
            const response = await api.get(`/api/user/cart/${user._id}`, {
            });
            
            if (response.data.success) {
                setCartItems(response.data.cart);
                calculateTotalPrice(response.data.cart);
                setError('');
            }
        } catch (error) {
            console.error('Error fetching cart items:', error);
            setError('Failed to load cart items');
        }
    };

    // Lines of one size share its stock, so a line's limit is what the others leave over
    const limitFor = (item) => {
        if (item.availableStock === null || item.availableStock === undefined) return MAX_LINE_QUANTITY;
        const others = cartItems
            .filter((o) => o._id !== item._id && o.productId?._id === item.productId?._id && (o.size || null) === (item.size || null))
            .reduce((sum, o) => sum + o.quantity, 0);
        return Math.max(0, Math.min(item.availableStock - others, MAX_LINE_QUANTITY));
    };

    const problems = cartItems.filter((item) => item.stockStatus && item.stockStatus !== 'OK');

    const calculateTotalPrice = (items) => {
        const total = items.reduce((acc, item) => {
            return acc + ((item.totalAmount ?? item.productId.price) * item.quantity);
        }, 0);
        setTotalPrice(total);
    };

    useEffect(() => {
        setFinalPrice(totalPrice + deliveryPrice - discount);
    }, [totalPrice, deliveryPrice, discount]);

    const handleRemoveItem = async (itemId) => {
        if (!user) return;

        setLoading(true);
        try {
            const response = await api.post('/api/user/cart/remove', {
                userId: user._id,
                itemId
            }, {
            });

            if (response.data.success) {
                // Remove item from local state
                const updatedCart = cartItems.filter(item => item._id !== itemId);
                setCartItems(updatedCart);
                calculateTotalPrice(updatedCart);
                // Dispatch custom event for cart update
                window.dispatchEvent(new CustomEvent('cartUpdated'));
            }
        } catch (error) {
            console.error('Error removing item from cart:', error);
            setError('Failed to remove item');
        } finally {
            setLoading(false);
        }
    };

    // Sets one cart line to an exact quantity. The server has the final say on the limit.
    const setLineQuantity = async (itemId, newQuantity) => {
        if (!user || loading) return;
        if (newQuantity < 1) return;

        setLoading(true);
        try {
            const response = await api.post('/api/user/cart/update-quantity', {
                userId: user._id,
                itemId,
                quantity: newQuantity
            }, {
            });

            if (response.data.success) {
                await fetchCartItems(); // also refreshes the stock picture of every line
                window.dispatchEvent(new CustomEvent('cartUpdated'));
            }
        } catch (error) {
            const message = error.response?.data?.message || 'Failed to update quantity';
            console.error('Error updating quantity:', error);
            toast.error(message);
            if (error.response?.status === 409) await fetchCartItems(); // stock changed under us
        } finally {
            setLoading(false);
        }
    };

    const updateQuantity = (itemId, change) => {
        const item = cartItems.find((i) => i._id === itemId);
        if (!item) return;
        if (change > 0 && item.quantity + change > limitFor(item)) {
            toast.warn(item.availableStock === 0 ? 'This item is out of stock.' : `Only ${item.availableStock} available in this size.`);
            return;
        }
        setLineQuantity(itemId, item.quantity + change);
    };
    return (
        <div className='bg-[#F5F5F5]'>
        <div className='mx-[5vw] md:mx-[2vw] bg-white rounded-[5vw] md:rounded-[2vw] p-[5vw] md:p-[2vw] mt-[6vw] md:mt-[3vw]'>
            <div className='flex flex-col md:flex-row items-start md:items-center mb-[4vw] md:mb-[2vw] gap-[2vw] md:gap-0'>
                <h4 className='font-dyeLine font-bold text-h4TextPhone md:text-h4Text'>Items in your cart ({cartItems.reduce((total, item) => total + item.quantity, 0)})</h4>
                <h5 className='md:ml-auto font-dyeLine font-bold text-h5TextPhone md:text-h5Text'>Cart Total: {formatINR(finalPrice)}</h5>
            </div>
            <div className='flex flex-col md:flex-row text-regularTextPhone md:text-regularText roboto gap-[6vw] md:gap-[3.75vw]'>
                <div className='flex flex-col gap-[4vw] md:gap-[2vw] w-full md:w-[57.6875vw] overflow-y-auto hide-scrollbar'>
                    {error && <p className='text-red-500 text-center text-regularTextPhone md:text-regularText'>{error}</p>}
                    {problems.length > 0 && (
                        <div role='alert' className='rounded-[3vw] md:rounded-xl border border-red-200 bg-red-50 p-[4vw] md:p-[1vw] text-smallTextPhone md:text-sm text-red-700'>
                            <p className='font-bold'>Some items in your cart are no longer available in the quantity you chose.</p>
                            <p>Update or remove them to continue to checkout.</p>
                        </div>
                    )}
                    {cartItems.map((item) =>
  item.productId?._id ? (
    <CartItem
      key={item._id}
      item={item}
      limit={limitFor(item)}
      busy={loading}
      handleRemoveItem={handleRemoveItem}
      updateQuantity={updateQuantity}
      setLineQuantity={setLineQuantity}
    />
  ) : (
    // the product was deleted: the line can only be removed
    <div key={item._id} className='flex items-center justify-between rounded-[3vw] md:rounded-xl border border-red-200 bg-red-50 p-[4vw] md:p-[1vw] text-smallTextPhone md:text-sm text-red-700'>
      <span>This product is no longer available.</span>
      <button onClick={() => handleRemoveItem(item._id)} className='font-semibold underline'>Remove</button>
    </div>
  )
)}
                </div>
                <CartOrderSummary cartItems={cartItems} totalPrice={totalPrice} discount={discount} deliveryPrice={deliveryPrice} finalPrice={finalPrice} replacementPolicyIcon={replacementPolicyIcon} deliveryTimeIcon={deliveryTimeIcon} loading={loading} hasStockIssues={problems.length > 0}/>
            </div>
        </div></div>
    );
};
