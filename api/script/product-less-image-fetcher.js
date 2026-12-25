
import dotenv from "dotenv";
import dns from "node:dns";
import mongoose from "mongoose";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Load backend environment variables
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({
  path: path.resolve(__dirname, "../.env"),
});

const dnsServers = process.env.MONGO_DNS_SERVERS
  ?.split(",")
  .map((server) => server.trim())
  .filter(Boolean);

if (dnsServers?.length) {
  dns.setServers(dnsServers);
}

// Import your existing Product model
import Product from "../models/product.model.js";

const MAX_IMAGES = 2;

const escapeCSV = (value) => {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
};

async function auditProducts() {
  try {
    const mongoUri = process.env.MONGO;
    if (!mongoUri) {
      throw new Error("Missing required MONGO environment variable.");
    }

    console.log("Connecting to MongoDB using Mongoose...");
    await mongoose.connect(mongoUri);

    console.log("Connected to MongoDB using Mongoose");

    // Fetch all products
    const products = await Product.find({}).lean();

    console.log(`Total products found: ${products.length}`);

    const results = [];

    for (const product of products) {
      const images = [
        ...new Set(
          (product.images || [])
            .map((image) =>
              typeof image === "string" ? image : image?.url
            )
            .filter(Boolean)
        ),
      ];

      if (images.length <= MAX_IMAGES) {
        const baseUrl = (
          process.env.STORE_BASE_URL || ""
        ).replace(/\/$/, "");

        results.push({
          title: [product.modelName, product.modelTitle].filter(Boolean).join(" - "),
          productId: product._id.toString(),
          productUrl: `${baseUrl}/product/${product._id}`,
          imageCount: images.length,
          modelCode: product.modelCode,
          imageUrls: images.join(" | "),
        });
      }
    }

    // Generate CSV
    const headers = [
      "Product Name",
      "Product ID",
      "Product URL",
      "Image Count",
      "Model Code",
      "Image URLs",
    ];

    const rows = results.map(product => [
      product.title,
      product.productId,
      product.productUrl,
      product.imageCount,
      product.modelCode,
      product.imageUrls,
    ]);

    const csv = [
      headers.map(escapeCSV).join(","),
      ...rows.map(row => row.map(escapeCSV).join(",")),
    ].join("\n");

    const outputPath = path.resolve(
      __dirname,
      "../output",
      "ao-products-with-2-or-fewer-images.csv"
    );

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, "\uFEFF" + csv, "utf8");

    console.log("\n========== PRODUCT IMAGE AUDIT ==========");
    console.log(`Total products: ${products.length}`);
    console.log(`Products with <= 3 images: ${results.length}`);

    results.forEach((product, index) => {
      console.log(`\n${index + 1}. ${product.title}`);
      console.log(`Images: ${product.imageCount}`);
      console.log(`URL: ${product.productUrl}`);
    });

    console.log(`\nCSV generated: ${outputPath}`);

  } catch (error) {
    console.error("Product audit failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

auditProducts();