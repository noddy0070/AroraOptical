import User from "../models/user.model.js";
import bcryptjs from 'bcryptjs';
import mongoose from "mongoose";
import Product from "../models/product.model.js";
import { analyzeCart, MAX_LINE_QUANTITY, stockProblem, validQuantity } from "../utils/inventory.js";
import { canAssignRole, canManageUser, isValidRole } from "../utils/roles.js";
export const test=(req,res)=>{;
    res.json({message:'Hello World'});
}


// Editing User Profile Function
export const update=async (req,res)=>{
    if (String(req.user?.id) !== String(req.params.id)) {
        return res.status(403).json({ success: false, message: 'You can only update your own profile.' });
    }
    if (Object.prototype.hasOwnProperty.call(req.body, 'role')) {
        return res.status(400).json({ success: false, message: 'Role cannot be changed through profile updates.' });
    }

    try{
        const updateUser=await User.findByIdAndUpdate(req.user.id,
            {$set:{
                name:req.body.name,
                gender:req.body.gender,
                number:req.body.number,
                city:req.body.city,
                state:req.body.state,
                address:req.body.address,
                zipcode:req.body.zipcode,
            }},{new:true, runValidators:true, projection:'-password'}
        )
        if (!updateUser) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }
        const safeUser = updateUser.toObject();
        delete safeUser.password;
        return res.status(200).json({success:true,message:safeUser});
    }catch(error){
        console.error('Profile update error:', error);
        return res.status(500).json({ success: false, message: 'Failed to update profile.' });
    }
}


// Fetching All User
export const getUsers = async (req, res, next) => {
  try {
    const users = await User.aggregate([
      {
        $project: {
          name: 1,
          email: 1,
          number: 1,
          gender: 1,
          blocked: 1,
          role: 1,
          createdAt: 1,
          orderCount: { $size: { $ifNull: ['$orders', []] } },
        },
      },
      { $sort: { createdAt: -1 } },
    ]);

    res.status(200).json({
      users,
    });
  } catch (err) {
    console.error('Error fetching users:', err);
    res.status(500).json({ message: 'Server error fetching prousersducts' });
  }
};


export const addUser= async (req,res,next)=>{
    const {email,name,state,city,password,role,gender,address,zipcode,number}=req.body;
    if (!name?.trim() || !email?.trim() || !password || !role) {
      return res.status(400).json({ success: false, message: 'Name, email, password, and role are required.' });
    }
    if (!isValidRole(role)) {
      return res.status(400).json({ success: false, message: 'Invalid user role.' });
    }
    if (!canAssignRole(req.userRole, role)) {
      return res.status(403).json({ success: false, message: 'You cannot assign the super-admin role.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
    }

    try{
        const hashedPassword=await bcryptjs.hash(password,10);
        const newUser= new User({email:email.trim().toLowerCase(),name:name.trim(),state,city,password:hashedPassword,role,gender,address,zipcode,number});
        await newUser.save();
        res.status(201).json('User created successfully');
    }catch(error){
        next(error);
    }
    
}

export const getUser = async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, message: "Invalid user ID." });
  }
  try {
    const user = await User.findById(id).select('-password -cart -wishlist -addressList -prescriptions -orders');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (!canManageUser(req.user.id, req.userRole, user, 'view')) {
      return res.status(403).json({ success: false, message: 'You cannot view this user.' });
    }
    res.status(200).json({success:true,message:user});
  } catch (err) {
    console.error('Error fetching product:', err);
    res.status(500).json({ message: 'Server error fetching product' });
  }
};

export const deleteUser = async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, message: "Invalid user ID" });
  }
  try {
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    if (!canManageUser(req.user.id, req.userRole, user, 'delete')) {
      return res.status(403).json({ success: false, message: 'You cannot delete this user.' });
    }
    await User.deleteOne({ _id: user._id });
    res.status(200).json({ success: true, message: "User deleted successfully" });
  } catch (err) {
    console.error('Error deleting user:', err);
    res.status(500).json({ success: false, message: 'Server error deleting user' });
  }
};

// Admin: update a user's profile/role data
export const adminUpdateUser = async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, message: "Invalid user ID" });
  }
  try {
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    const requestedRole = Object.prototype.hasOwnProperty.call(req.body, 'role')
      ? req.body.role
      : user.role;
    if (!isValidRole(requestedRole)) {
      return res.status(400).json({ success: false, message: 'Invalid user role.' });
    }
    const roleChanged = requestedRole !== user.role;
    if (!canManageUser(req.user.id, req.userRole, user, roleChanged ? 'role' : 'update')) {
      return res.status(403).json({ success: false, message: 'You cannot modify this user.' });
    }
    if (roleChanged && !canAssignRole(req.userRole, requestedRole)) {
      return res.status(403).json({ success: false, message: 'You cannot assign the super-admin role.' });
    }
    if (
      (Object.prototype.hasOwnProperty.call(req.body, 'name') && !String(req.body.name || '').trim()) ||
      (Object.prototype.hasOwnProperty.call(req.body, 'email') && !String(req.body.email || '').trim())
    ) {
      return res.status(400).json({ success: false, message: 'Name and email cannot be empty.' });
    }

    const allowedFields = ['name', 'email', 'number', 'gender', 'address', 'city', 'state', 'zipcode'];
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        user[field] = field === 'name' || field === 'email'
          ? String(req.body[field] || '').trim()
          : req.body[field];
      }
    }
    if (roleChanged) user.role = requestedRole;
    await user.save();

    const safeUser = user.toObject();
    delete safeUser.password;
    res.status(200).json({ success: true, user: safeUser });
  } catch (err) {
    console.error('Error updating user:', err);
    if (err.code === 11000) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }
    if (err.name === 'ValidationError' || err.name === 'CastError') {
      return res.status(400).json({ success: false, message: err.message });
    }
    res.status(500).json({ success: false, message: 'Server error updating user' });
  }
};

// Cart Controllers
// The signed-in user is always taken from the session, never from the request body.
// Stock is judged by utils/inventory.js, the same rules checkout uses. Lines that share a
// product and size share one stock pool, whatever their lens options.

const cartPool = (cart, productId, size, excludeItemId = null) =>
  cart
    .filter((item) =>
      String(item.productId) === String(productId) &&
      (item.size || null) === (size || null) &&
      String(item._id) !== String(excludeItemId))
    .reduce((sum, item) => sum + item.quantity, 0);

const stockRejection = (res, problem, inCart) => {
  const note = inCart > 0 && problem.reason === 'INSUFFICIENT_STOCK' ? ` You already have ${inCart} in your cart.` : '';
  return res.status(409).json({
    success: false,
    code: problem.reason,
    message: problem.message + note,
    availableStock: problem.available,
  });
};

const findCartLine = (cart, { itemId, productId, size }) =>
  itemId
    ? cart.find((item) => String(item._id) === String(itemId))
    : cart.find((item) => String(item.productId) === String(productId) && (size === undefined || (item.size || null) === (size || null)));

export const addToCart = async (req, res) => {
  try {
    const { productId, quantity = 1, lensType='None', lensCoating='None', lensThickness='None', prescriptionId, totalAmount } = req.body;
    const size = req.body.size ? String(req.body.size) : undefined;

    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({ success: false, message: 'A valid product is required' });
    }
    if (!validQuantity(quantity)) {
      return res.status(400).json({ success: false, message: 'Quantity must be a whole number between 1 and 99' });
    }

    const [user, product] = await Promise.all([
      User.findById(req.user.id),
      Product.findById(productId).select('modelName modelTitle isSellable size stock').lean(),
    ]);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const inCart = cartPool(user.cart, productId, size);
    const problem = stockProblem(product, size, inCart + quantity);
    if (problem) return stockRejection(res, problem, inCart);
    if (inCart + quantity > MAX_LINE_QUANTITY) {
      return res.status(409).json({ success: false, code: 'MAX_QUANTITY', message: `You can buy at most ${MAX_LINE_QUANTITY} of one item.` });
    }

    // Same product, size and lens options is the same cart line
    const existingCartItem = user.cart.find(item =>
      item.productId.toString() === String(productId) &&
      item.lensType == lensType &&
      item.lensCoating == lensCoating &&
      item.lensThickness == lensThickness &&
      (item.size || undefined) == size
    );

    if (existingCartItem) {
      existingCartItem.quantity += quantity;
    } else {
      const cartEntry = { productId, quantity, lensType, lensCoating, lensThickness, totalAmount };
      if (prescriptionId) cartEntry.prescriptionId = prescriptionId;
      if (size) cartEntry.size = size;
      user.cart.push(cartEntry);
    }
    await user.save();
    res.status(200).json({ success: true, message: 'Product added to cart successfully' });
  } catch (error) {
    console.error('Add to cart error:', error);

    res.status(500).json({ success: false, message: 'Failed to add product to cart' });
  }
};

export const removeFromCart = async (req, res) => {
  try {
    const { productId, itemId } = req.body;

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // itemId removes one variant; productId alone keeps the old behaviour of removing every line of it
    user.cart = user.cart.filter(item =>
      itemId ? String(item._id) !== String(itemId) : item.productId.toString() !== String(productId)
    );

    await user.save();
    res.status(200).json({ success: true, message: 'Product removed from cart successfully' });
  } catch (error) {
    console.error('Remove from cart error:', error);
    res.status(500).json({ success: false, message: 'Failed to remove product from cart' });
  }
};

export const updateCartQuantity = async (req, res) => {
  try {
    const { productId, itemId, quantity } = req.body;
    const size = req.body.size === undefined ? undefined : req.body.size || null;

    if (!validQuantity(quantity)) {
      return res.status(400).json({ success: false, message: 'Quantity must be a whole number between 1 and 99' });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const cartItem = findCartLine(user.cart, { itemId, productId, size });
    if (!cartItem) {
      return res.status(404).json({ success: false, message: 'Product not found in cart' });
    }

    const product = await Product.findById(cartItem.productId).select('modelName modelTitle isSellable size stock').lean();
    const others = cartPool(user.cart, cartItem.productId, cartItem.size, cartItem._id);
    // Lowering a quantity is always allowed, so a cart that is over stock can be repaired
    if (quantity > cartItem.quantity) {
      const problem = stockProblem(product, cartItem.size, others + quantity);
      if (problem) return stockRejection(res, problem, others + cartItem.quantity);
    }

    cartItem.quantity = quantity;
    await user.save();
    res.status(200).json({ success: true, message: 'Cart quantity updated successfully' });
  } catch (error) {
    console.error('Update cart quantity error:', error);
    res.status(500).json({ success: false, message: 'Failed to update cart quantity' });
  }
};

// Wishlist Controllers
export const addToWishlist = async (req, res) => {
  try {
    const { userId, productId } = req.body;
    
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Check if product already exists in wishlist
    const existingItem = user.wishlist.find(item => 
      item.toString() === productId
    );

    if (!existingItem) {
      user.wishlist.push(productId);
      await user.save();
    }

    res.status(200).json({ success: true, message: 'Product added to wishlist successfully' });
  } catch (error) {
    console.error('Add to wishlist error:', error);
    res.status(500).json({ success: false, message: 'Failed to add product to wishlist' });
  }
};

export const removeFromWishlist = async (req, res) => {
  try {
    const { userId, productId } = req.body;
    
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.wishlist = user.wishlist.filter(item => 
      item.toString() !== productId
    );

    await user.save();
    res.status(200).json({ success: true, message: 'Product removed from wishlist successfully' });
  } catch (error) {
    console.error('Remove from wishlist error:', error);
    res.status(500).json({ success: false, message: 'Failed to remove product from wishlist' });
  }
};

// Get cart items with product details, each marked with its current stock status
export const getCartItems = async (req, res) => {
  try {
    const { userId } = req.params;
    if (String(req.user?.id) !== String(userId)) {
      return res.status(403).json({ success: false, message: 'You can only view your own cart.' });
    }

    const user = await User.findById(userId).populate('cart.productId');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.status(200).json({ success: true, cart: analyzeCart(user.cart) });
  } catch (error) {
    console.error('Get cart items error:', error);
    res.status(500).json({ success: false, message: 'Failed to get cart items' });
  }
};

// Get wishlist items with product details
export const getWishlistItems = async (req, res) => {
  try {
    const { userId } = req.params;
    
    const user = await User.findById(userId).populate('wishlist');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.status(200).json({ success: true, wishlist: user.wishlist });
  } catch (error) {
    console.error('Get wishlist items error:', error);
    res.status(500).json({ success: false, message: 'Failed to get wishlist items' });
  }
};

// Toggle user's blocked status
export const toggleBlockUser = async (req, res, next) => {
  const { id } = req.params;
  
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid user ID" });
  }

  try {
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    if (!canManageUser(req.user.id, req.userRole, user, 'block')) {
      return res.status(403).json({ success: false, message: 'You cannot change this user status.' });
    }

    // Toggle the blocked status
    user.blocked = user.blocked === "true" ? "false" : "true";
    await user.save();

    res.status(200).json({
      success: true,
      message: `User ${user.blocked === "true" ? "blocked" : "unblocked"} successfully`,
      blocked: user.blocked
    });
  } catch (err) {
    console.error('Error toggling user block status:', err);
    res.status(500).json({ message: 'Server error while updating user status' });
  }
};

// Add address to user's addressList
export const addAddressToList = async (req, res) => {
  try {
    const userId = req.params.id;
    const address = req.body.address;
    console.log(userId, address);
    if (!userId || !address) {
      return res.status(400).json({ success: false, message: 'User ID and address are required.' });
    }
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    user.addressList.push(address);
    await user.save();
    res.status(200).json({ success: true, addressList: user.addressList });
  } catch (error) {
    console.error('Add address error:', error);
    res.status(500).json({ success: false, message: 'Failed to add address.' });
  }
};

export const removeAddressFromList = async (req, res) => {
  try {
    const userId = req.params.id;
    const addressIndex = req.body.index;
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    if (addressIndex < 0 || addressIndex >= user.addressList.length) {
      return res.status(400).json({ success: false, message: 'Invalid address index.' });
    }
    user.addressList.splice(addressIndex, 1);
    await user.save();
    res.status(200).json({ success: true, addressList: user.addressList });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to remove address.' });
  }
};

export const editAddressInList = async (req, res) => {
  try {
    const userId = req.params.id;
    const addressIndex = req.body.index;
    const newAddress = req.body.address;
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    if (addressIndex < 0 || addressIndex >= user.addressList.length) {
      return res.status(400).json({ success: false, message: 'Invalid address index.' });
    }
    user.addressList[addressIndex] = newAddress;
    await user.save();
    res.status(200).json({ success: true, addressList: user.addressList });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to edit address.' });
  }
};

// Get user orders
export const getOrders = async (req, res) => {
  try {
    const { userId } = req.params;
    if (String(req.user.id) !== String(userId)) {
      return res.status(403).json({ success: false, message: 'You can only view your own orders.' });
    }
    
    // Find user and populate orders with order details
    const user = await User.findById(req.user.id)
      .populate({
        path: 'orders.orderId',
        model: 'Order'
      })
      .populate({
        path: 'orders.items.productId',
        model: 'Products'
      })
      .populate({
        path: 'orders.items.prescriptionId',
        model: 'Prescription'
      });
    
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    res.status(200).json({ success: true, orders: user.orders });
  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({ success: false, message: 'Failed to get orders' });
  }
};