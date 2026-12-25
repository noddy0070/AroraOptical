
import "dotenv/config";
import { GoogleAuth } from "google-auth-library";

const auth = new GoogleAuth({
  keyFile: process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH,
  scopes: ["https://www.googleapis.com/auth/content"],
});

async function registerMerchantDeveloper() {
  try {
    const client = await auth.getClient();

    const accountId = process.env.GOOGLE_MERCHANT_ACCOUNT_ID;

    const url = `https://merchantapi.googleapis.com/accounts/v1/accounts/${accountId}/developerRegistration:registerGcp`;

    const response = await client.request({
      url,
      method: "POST",
      data: {
        developerEmail: process.env.GOOGLE_MERCHANT_DEVELOPER_EMAIL,
      },
    });

    console.log("Developer registration successful!");
    console.log(JSON.stringify(response.data, null, 2));

  } catch (error) {
    console.error("Developer registration failed:");
    console.error("Status:", error.response?.status);
    console.error(
      JSON.stringify(error.response?.data || error.message, null, 2)
    );
  }
}

registerMerchantDeveloper();
