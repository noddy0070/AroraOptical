import "dotenv/config";
import { GoogleAuth } from "google-auth-library";

const auth = new GoogleAuth({
  keyFile: process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH,
  scopes: ["https://www.googleapis.com/auth/content"],
});

async function testConnection() {
  try {
    const client = await auth.getClient();

    const response = await client.request({
      url: `https://merchantapi.googleapis.com/datasources/v1/accounts/${process.env.GOOGLE_MERCHANT_ACCOUNT_ID}/dataSources`,
      method: "GET",
    });

    console.log("Merchant API connection successful!");
    console.log(JSON.stringify(response.data, null, 2));
  } catch (error) {
    console.error("Connection failed:");
    console.error("Status:", error.response?.status);
    console.error(
      "Error:",
      JSON.stringify(error.response?.data || error.message, null, 2)
    );
  }
}

testConnection();