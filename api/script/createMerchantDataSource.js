
import "dotenv/config";
import { GoogleAuth } from "google-auth-library";

const auth = new GoogleAuth({
  keyFile: process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH,
  scopes: ["https://www.googleapis.com/auth/content"],
});

async function createDataSource() {
  try {
    const client = await auth.getClient();
    const accountId = process.env.GOOGLE_MERCHANT_ACCOUNT_ID;

    const response = await client.request({
      url: `https://merchantapi.googleapis.com/datasources/v1/accounts/${accountId}/dataSources`,
      method: "POST",
      data: {
        displayName: "ARORA OPTICALS API PRODUCTS",
        primaryProductDataSource: {
          feedLabel: "IN",
          contentLanguage: "en",
          countries: ["IN"],
        },
      },
    });

    console.log("API Data Source created successfully!");
    console.log(JSON.stringify(response.data, null, 2));

  } catch (error) {
    console.error("Data source creation failed:");
    console.error("Status:", error.response?.status);
    console.error(
      JSON.stringify(error.response?.data || error.message, null, 2)
    );
  }
}

createDataSource();