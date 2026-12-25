
import "dotenv/config";
import { GoogleAuth } from "google-auth-library";

const auth = new GoogleAuth({
  keyFile: process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH,
  scopes: [
    "https://www.googleapis.com/auth/content"
  ]
});

async function generateToken() {
  try {
    const client = await auth.getClient();
    const result = await client.getAccessToken();

    if (!result.token) {
      throw new Error("Access token was not generated");
    }

    console.log("Authentication successful!");
    console.log("Access token:");
    console.log(result.token);

  } catch (error) {
    console.error("Authentication failed:", error.message);
  }
}

generateToken();
