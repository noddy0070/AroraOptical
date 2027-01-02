import Product from "../models/product.model.js";
import Review from "../models/review.model.js";
import mongoose from "mongoose";
import { onProductDeleted, onProductsChanged } from "../services/merchantSyncService.js";
import { availabilityFilter } from "../utils/inventory.js";
import { ATTRIBUTE_NAME_PATTERN, buildFilterOptions } from "../utils/filterOptions.js";
import { parsePagination } from "../utils/pagination.js";
import {
  CARD_FIELDS, buildListingFilter, buildListingSort, escapeRegex, parseListingFilters,
} from "../utils/listingQuery.js";
import * as XLSX from "xlsx";

const MAX_PAGE_SIZE = 100;
const BESTSELLER_COUNT = 20;

// One page of product cards plus the count of everything that matches.
const findPage = async (query, sort, { page, limit }) => {
  const [products, total] = await Promise.all([
    Product.find(query).sort(sort).skip((page - 1) * limit).limit(limit).select(CARD_FIELDS).lean(),
    Product.countDocuments(query),
  ]);
  const totalPages = Math.ceil(total / limit);
  return {
    products,
    pagination: { page, limit, total, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 },
  };
};

// Adds the filter panel's choices to a page's own conditions.
const withFilters = (base, filters) => {
  const extra = buildListingFilter(parseListingFilters(filters));
  return extra.$and ? { ...base, $and: [...(base.$and ?? []), ...extra.$and] } : base;
};

export const addProduct = async (req, res, next) => {
  const {
    modelName,
    modelTitle,
    modelCode,
    brand,
    isSellable,
    category,
    gender,
    description,
    price,
    taxRate,
    discount,
    hashtags,
    images,
    size,
    stock,
    lensAttributes,
    frameAttributes,
    generalAttributes,
    rx,
  } = req.body;
  const newProduct = new Product({
    modelName,
    modelTitle,
    modelCode,
    brand,
    isSellable,
    category,
    gender,
    description,
    price,
    taxRate,
    discount,
    hashtags,
    images,
    size,
    stock,
    lensAttributes,
    frameAttributes,
    generalAttributes,
    rx,
  });

  try {
    await newProduct.save();
    await onProductsChanged(newProduct._id);
    res.status(201).json("Product created successfully");
  } catch (error) {
    next(error);
  }
};

export const getProducts = async (req, res, next) => {
  try {
    const { category, gender, brand, newArrivals, bestsellers, accessories, limit, stock } = req.query;
    let query = {};
    // Add filters if they exist
    if (category) {
      if(category==='accessories'){
        query.category = 'Accessories';
      } else if(category==='glasses'){
        query.category = { $in: ['Sunglasses', 'Eyeglasses'] };
      }
      else{
        query.category = category[0].toUpperCase() + category.slice(1);
      }
    }
    if (gender) {
      // Map the URL parameter to the actual gender value
      const genderMap = {
        'women': 'Women',
        'men': 'Men',
        'kids': 'Kids'
      };
      
      // Kids is a distinct catalog — don't leak Unisex/adult products into it.
      // Men/Women still include Unisex products. "unisex" itself means
      // Men + Women + Unisex, i.e. everything except Kids.
      if (gender.toLowerCase() === 'kids') {
        query.gender = genderMap.kids;
      } else if (gender.toLowerCase() === 'unisex') {
        query.gender = { $in: ['Men', 'Women', 'Unisex'] };
      } else {
        query.gender = { $in: [genderMap[gender.toLowerCase()], 'Unisex'] };
      }
    }

    // Optional brand filter
    if (brand) {
      query.brand = brand;
    }

    // Check if new arrivals filter is requested
    if (newArrivals === 'true') {
      // Case-insensitive regex pattern for various "new arrival" hashtag formats
      query.hashtags = {
        $regex: /new\s*arrival|new\s*arrivals/i
      };
    }
    
    // Filtered in the database so that limits and totals count only matching products
    Object.assign(query, availabilityFilter(stock));
    
    // With `page`, the reply is one page of cards. Without it (home page, similar products)
    // the older unpaginated reply is kept.
    if (req.query.page !== undefined) {
      const pagination = parsePagination(req.query.page, limit, MAX_PAGE_SIZE);
      if (!pagination) {
        return res.status(400).json({ success: false, message: 'page and limit must be positive integers' });
      }
      let base = query;
      let fallbackSort = {};
      if (bestsellers === 'true') {
        // Filtering and paging stay within the top sellers
        const top = await Product.find(query).sort({ orders: -1, _id: 1 }).limit(BESTSELLER_COUNT).select('_id').lean();
        base = { _id: { $in: top.map((p) => p._id) } };
        fallbackSort = { orders: -1 };
      }
      const result = await findPage(
        withFilters(base, req.query.filters), buildListingSort(req.query.sort, fallbackSort), pagination);
      return res.status(200).json({ success: true, ...result });
    }

    let products;
    const parsedLimit =
      typeof limit === "string" && limit.trim().length > 0 ? Number.parseInt(limit, 10) : undefined;
    const safeLimit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : undefined;

    if (bestsellers === 'true') {
      // Get products sorted by orders (highest to lowest) and limit to top sellers
      products = await Product.find(query).sort({ orders: -1 }).limit(safeLimit ?? 20);
    } else {
      const q = Product.find(query);
      if (safeLimit) q.limit(safeLimit);
      products = await q;
    }
    
    res.status(200).json({
      success: true,
      products,
    });
  } catch (err) {
    console.error('Error fetching products:', err);
    res.status(500).json({ success: false, message: 'Server error fetching products' });
  }
};

// Every filter's values in one pass over the catalogue; no product documents are loaded.
export const getFilterOptions = async (req, res) => {
  const countBy = (id) => ({ $group: { _id: id, n: { $sum: 1 } } });
  try {
    const [facets] = await Product.aggregate([
      {
        $facet: {
          category: [countBy('$category')],
          price: [countBy('$price')],
          brand: [countBy('$brand')],
          gender: [countBy('$gender')],
          attributes: [
            { $unwind: '$frameAttributes' },
            { $match: { 'frameAttributes.name': ATTRIBUTE_NAME_PATTERN } },
            countBy({ name: '$frameAttributes.name', value: '$frameAttributes.value' }),
          ],
        },
      },
    ]);
    res.status(200).json({ success: true, options: buildFilterOptions(facets) });
  } catch (err) {
    console.error('Error fetching filter options:', err);
    res.status(500).json({ success: false, message: 'Server error fetching filter options' });
  }
};

export const getAccessories = async (req, res, next) => {
  try {
    const products = await Product.find({ category: 'Accessories' });
    res.status(200).json({
      success: true,
      products,
    });
  } catch (err) {
    console.error('Error fetching products:', err);
    res.status(500).json({ success: false, message: 'Server error fetching products' });
  }
};

export const getProductsColor = async (req, res, next) => {
  const { modelCode } = req.body;
  try {
    const products = await Product.find({ modelCode });
    res.status(200).json({ success: true, message: products });
  } catch (err) {
    console.error('Error fetching products:', err);
    res.status(500).json({ message: 'Server error fetching products' });
  }
};


export const getSingleProduct = async (req, res, next) => {
  const { attributeId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(attributeId)) {
    return res.status(400).json({ message: "Invalid product ID" });
  }
  try {
    const product = await Product.findById(attributeId).populate({
      path: 'reviews',
      populate: { path: 'userId', select: 'name' }
    });
    res.status(200).json(product);
  } catch (err) {
    console.error('Error fetching product:', err);
    res.status(500).json({ message: 'Server error fetching product' });
  }
};

export const addReview = async (req, res, next) => {
  const { attributeId } = req.params;
  const { userId, rating, comment } = req.body;

  if (!mongoose.Types.ObjectId.isValid(attributeId)) {
    return res.status(400).json({ message: "Invalid product ID" });
  }

  try {
    const existing = await Review.findOne({ userId, productId: attributeId });
    if (existing) {
      return res.status(400).json({ message: 'You have already reviewed this product' });
    }

    const review = new Review({ userId, productId: attributeId, rating, comment });
    await review.save();
    await Product.findByIdAndUpdate(attributeId, { $push: { reviews: review._id } });
    await review.populate({ path: 'userId', select: 'name' });

    res.status(201).json({ success: true, review });
  } catch (err) {
    next(err);
  }
};


export const updateProduct=async (req,res)=>{
    if(req.body._id!==req.params.id){
        console.log("error");
        return;
    }
    const {modelName,modelTitle,modelCode,brand,isSellable,category,gender,description,price,taxRate,discount,hashtags,images,size,stock,lensAttributes,frameAttributes,generalAttributes,rx}=req.body;
    try{

        const updatedProduct=await Product.findByIdAndUpdate(req.params.id,
            {$set:{
               modelName,modelTitle,modelCode,brand,isSellable,category,gender,description,price,taxRate,discount,hashtags,images,size,stock,lensAttributes,frameAttributes,generalAttributes,rx
            }},{new:true}
        )
        await onProductsChanged(updatedProduct?._id);
        res.status(200).json({success:true,message:updatedProduct});
    }catch(error){
        console.log(error.message);
    }
}

export const deleteProduct = async (req, res, next) => {
  const { id } = req.params;

  try {
    const deletedProduct = await Product.findByIdAndDelete(id);

    if (!deletedProduct) {
      return res.status(404).json({ message: 'Product not found' });
    }

    await onProductDeleted(deletedProduct._id);
    res.status(200).json({ message: 'Product deleted successfully' });
  } catch (error) {
    next(error);
  }
};

export const testProducts = async (req, res, next) => {
  try {
    const totalProducts = await Product.countDocuments();
    const sampleProducts = await Product.find().limit(5);
    
    res.status(200).json({
      success: true,
      totalProducts,
      sampleProducts: sampleProducts.map(p => ({
        id: p._id,
        modelTitle: p.modelTitle,
        modelName: p.modelName,
        brand: p.brand,
        isSellable: p.isSellable,
        category: p.category
      }))
    });
  } catch (error) {
    console.error('Test products error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching test products',
      error: error.message
    });
  }
};

export const searchProducts = async (req, res, next) => {
  try {
    const { q, limit = 20, stock } = req.query;

    if (typeof q !== 'string' || q.trim().length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'Search query is required' 
      });
    }

    const pagination = parsePagination(req.query.page, limit, MAX_PAGE_SIZE);
    if (!pagination) {
      return res.status(400).json({ success: false, message: 'page and limit must be positive integers' });
    }

    const searchTerm = q.trim();
    // Typed text is matched literally: "(" or "+" must not be read as a pattern
    const pattern = escapeRegex(searchTerm);

    // Create search query for multiple fields
    const searchQuery = {
      ...availabilityFilter(stock),
      $or: [
        // Text search in basic fields
        { modelTitle: { $regex: pattern, $options: 'i' } },
        { modelName: { $regex: pattern, $options: 'i' } },
        { modelCode: { $regex: pattern, $options: 'i' } },
        { brand: { $regex: pattern, $options: 'i' } },
        { description: { $regex: pattern, $options: 'i' } },
        { hashtags: { $regex: pattern, $options: 'i' } },
        
        // Search in frame attributes
        { 
          frameAttributes: { 
            $elemMatch: { 
              $or: [
                { name: { $regex: pattern, $options: 'i' } },
                { value: { $regex: pattern, $options: 'i' } }
              ]
            } 
          } 
        },
        
        // Search in lens attributes
        { 
          lensAttributes: { 
            $elemMatch: { 
              $or: [
                { name: { $regex: pattern, $options: 'i' } },
                { value: { $regex: pattern, $options: 'i' } }
              ]
            } 
          } 
        },
        
        // Search in general attributes
        { 
          generalAttributes: { 
            $elemMatch: { 
              $or: [
                { name: { $regex: pattern, $options: 'i' } },
                { value: { $regex: pattern, $options: 'i' } }
              ]
            } 
          } 
        }
      ]
    };

    const result = await findPage(
      withFilters(searchQuery, req.query.filters),
      buildListingSort(req.query.sort, { orders: -1, createdAt: -1 }),
      pagination);

    res.status(200).json({
      success: true,
      ...result,
      total: result.pagination.total,
      searchTerm,
    });

  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error during search',
    });
  }
};

export const bulkAddProducts = async (req, res) => {
  try {
    const { products } = req.body;

    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid payload: products array is required",
      });
    }

    const requiredFields = [
      "category",
      "modelName",
      "modelCode",
      "gender",
      "price",
    ];

    const invalidIndex = products.findIndex((product) =>
      requiredFields.some((field) => {
        const value = product[field];
        return (
          value === undefined ||
          value === null ||
          (typeof value === "string" && value.trim() === "")
        );
      })
    );

    if (invalidIndex !== -1) {
      return res.status(400).json({
        success: false,
        message: "Invalid Excel format: missing required fields",
        index: invalidIndex,
      });
    }

    const productsToInsert = products.map((p) => ({
      modelTitle: p.modelTitle,
      modelName: p.modelName,
      modelCode: p.modelCode,
      brand: p.brand || "Arora Opticals",
      isSellable: p.isSellable ?? "true",
      category: p.category,
      gender: p.gender,
      description: p.description || "",
      price: p.price,
      taxRate: p.taxRate ?? 18,
      discount: p.discount ?? 0,
      hashtags: p.hashtags || "",
      images: Array.isArray(p.images) ? p.images : [],
      size: Array.isArray(p.size) ? p.size : [],
      stock: Array.isArray(p.stock) ? p.stock : [],
      lensAttributes: Array.isArray(p.lensAttributes)
        ? p.lensAttributes
        : [],
      frameAttributes: Array.isArray(p.frameAttributes)
        ? p.frameAttributes
        : [],
      generalAttributes: Array.isArray(p.generalAttributes)
        ? p.generalAttributes
        : [],
      rx: p.rx,
    }));

    const inserted = await Product.insertMany(productsToInsert);
    await onProductsChanged(inserted.map((p) => p._id));

    return res.status(201).json({
      success: true,
      insertedCount: inserted.length,
    });
  } catch (error) {
    console.error("bulkAddProducts error:", error);
    return res.status(500).json({
      success: false,
      message: "Invalid Excel format",
    });
  }
};

// export const getProductTemplate = async (req, res) => {
//   try {
//     const headers = [
//       "Category",
//       "Model Name",
//       "Model Number",
//       "Color Code",
//       "Brand",
//       "RX",
//       "Gender",
//       "Description",
//       "Price",
//       "Discount",
//       "Advertising Hashtags",
//       "Lens Color",
//       "Lens Base Color",
//       "Lens Width",
//       "Lens Treatment",
//       "Frame Color",
//       "Bridge Size",
//       "Fit",
//       "Exact Size",
//       "Shape",
//       "Temple Color",
//       "Frame Material",
//       "Temple Material",
//       "Image1",
//       "Image2",
//       "Image3",
//       "Image4",
//       "Image5",
//       "Image6",
//       "Image7",
//       "Image8",
//       "Image9",
//       "Image10",
//     ];

//     const worksheet = XLSX.utils.aoa_to_sheet([headers]);
//     const workbook = XLSX.utils.book_new();
//     XLSX.utils.book_append_sheet(workbook, worksheet, "Products");

//     const buffer = XLSX.write(workbook, {
//       bookType: "xlsx",
//       type: "buffer",
//     });

//     res.setHeader(
//       "Content-Disposition",
//       'attachment; filename="product-template.xlsx"'
//     );
//     res.setHeader(
//       "Content-Type",
//       "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
//     );

//     return res.status(200).send(buffer);
//   } catch (error) {
//     console.error("getProductTemplate error:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Failed to generate Excel template",
//     });
//   }
// };