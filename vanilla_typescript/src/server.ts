/*
server.js – Configures the Plaid client and uses Express to defines routes that call Plaid endpoints in the Sandbox environment.
Utilizes the official Plaid node.js client library to make calls to the Plaid API.
*/
import dotenv from "dotenv";
import express, {
  ErrorRequestHandler,
  Request,
  Response,
  Application,
  NextFunction,
} from "express";
import session from "express-session";
import { Plaid, PlaidClient, PlaidEnvironment, PlaidError } from "plaid";
import path from "path";

dotenv.config();
const app: Application = express();

// Let's tell TypeScript we're adding a new property to the session
// Again, don't ever do this in production
declare module "express-session" {
  interface SessionData {
    access_token?: string;
  }
}

app.use(
  // FOR DEMO PURPOSES ONLY
  // Use an actual secret key in production
  session({
    secret: "use-a-real-secret-key",
    saveUninitialized: true,
    resave: true,
  })
);

app.use(express.urlencoded({ extended: false }));
app.use(express.json());

app.get("/", async (_: Request, res: Response) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/oauth", async (_: Request, res: Response) => {
  res.sendFile(path.join(__dirname, "oauth.html"));
});

// Configuration for the Plaid client
const client: PlaidClient = new PlaidClient({
  environment:
    process.env.PLAID_ENV === "production"
      ? PlaidEnvironment.Production
      : PlaidEnvironment.Sandbox,
  clientId: process.env.PLAID_CLIENT_ID,
  secret: process.env.PLAID_SECRET,
  version: "2020-09-14",
});
const redirectUri = process.env.PLAID_SANDBOX_REDIRECT_URI?.trim();

//Creates a Link token and return it
app.get(
  "/api/create_link_token",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const linkConfigObject: Plaid.LinkTokenCreateRequest = {
        user: { client_user_id: req.sessionID },
        client_name: "Plaid's Tiny Quickstart",
        language: "en",
        products: [Plaid.Products.Auth],
        country_codes: [Plaid.CountryCode.Us],
        ...(redirectUri ? { redirect_uri: redirectUri } : {}),
      };
      const tokenResponse = await client.link.createToken(linkConfigObject);
      res.json(tokenResponse);
    } catch (error) {
      next(error);
    }
  }
);

// Exchanges the public token from Plaid Link for an access token
app.post(
  "/api/exchange_public_token",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const exchangeResponse = await client.item.exchangePublicToken({
        public_token: req.body.public_token,
      });

      // FOR DEMO PURPOSES ONLY
      // Store access_token in DB instead of session storage
      req.session.access_token = exchangeResponse.access_token;
      res.json(true);
    } catch (error) {
      next(error);
    }
  }
);

// Fetches balance data using the Node client library for Plaid
app.get(
  "/api/data",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const access_token = req.session.access_token ?? "";
      const balanceResponse = await client.accounts.getBalance({
        access_token: access_token,
      });
      res.json({
        Balance: balanceResponse,
      });
    } catch (error) {
      next(error);
    }
  }
);

// Checks whether the user's account is connected, called
// in index.html when redirected from oauth.html
app.get(
  "/api/is_account_connected",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      return req.session.access_token
        ? res.json({ status: true })
        : res.json({ status: false });
    } catch (error) {
      next(error);
    }
  }
);

const errorHandler: ErrorRequestHandler = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  console.error(`Received an error for ${req.method} ${req.path}`);
  if (err instanceof PlaidError && typeof err.body === "object" && err.body !== null) {
    console.error(err.body);
    res.status(500).send(err.body);
  } else {
    console.error(err);
    res.status(500).send({
      error_code: "OTHER_ERROR",
      error_message: "I got some other message on the server.",
    });
  }
};

app.use(errorHandler);

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
