/*
server.js – Configures the Plaid client and uses Express to defines routes that call Plaid endpoints in the Sandbox environment. Utilizes the official Plaid node.js client library to make calls to the Plaid API.
*/

require('dotenv').config();
const express = require('express');
const session = require('express-session');
const {PlaidClient, PlaidEnvironment, PlaidError} = require('plaid');

const app = express();
const port = 8080;

app.use(
  // FOR DEMO PURPOSES ONLY
  // Use an actual secret key in production
  session({secret: 'bosco', saveUninitialized: true, resave: true}),
);

app.use(express.urlencoded({extended: false}));
app.use(express.json());

// Configuration for the Plaid client
const client = new PlaidClient({
  environment:
    process.env.PLAID_ENV === 'production'
      ? PlaidEnvironment.Production
      : PlaidEnvironment.Sandbox,
  clientId: process.env.PLAID_CLIENT_ID,
  secret: process.env.PLAID_SECRET,
  version: '2020-09-14',
});

//Creates a Link token and return it
app.post('/api/create_link_token', async (req, res, next) => {
  let payload = {};
  const redirectUri = process.env.PLAID_SANDBOX_REDIRECT_URI?.trim();
  //Payload if running iOS
  if (req.body.address === 'localhost') {
    payload = {
      user: {client_user_id: req.sessionID},
      client_name: 'Plaid Tiny Quickstart - React Native',
      language: 'en',
      products: ['auth'],
      country_codes: ['US'],
      ...(redirectUri ? {redirect_uri: redirectUri} : {}),
    };
  } else {
    //Payload if running Android
    payload = {
      user: {client_user_id: req.sessionID},
      client_name: 'Plaid Tiny Quickstart - React Native',
      language: 'en',
      products: ['auth'],
      country_codes: ['US'],
      android_package_name: process.env.PLAID_ANDROID_PACKAGE_NAME,
    };
  }
  const tokenResponse = await client.link.createToken(payload);
  res.json(tokenResponse);
});

// Exchanges the public token from Plaid Link for an access token
app.post('/api/exchange_public_token', async (req, res, next) => {
  const exchangeResponse = await client.item.exchangePublicToken({
    public_token: req.body.public_token,
  });

  // FOR DEMO PURPOSES ONLY
  // Store access_token in DB instead of session storage
  req.session.access_token = exchangeResponse.access_token;
  res.json(true);
});

// Fetches balance data using the Node client library for Plaid
app.post('/api/balance', async (req, res, next) => {
  const access_token = req.session.access_token;
  const balanceResponse = await client.accounts.getBalance({access_token});
  res.json({
    Balance: balanceResponse,
  });
});

function errorHandler(err, req, res, next) {
  console.error(`Received an error for ${req.method} ${req.path}`);
  if (err instanceof PlaidError && typeof err.body === "object" && err.body !== null) {
    console.error(err.body);
    res.status(500).send(err.body);
  } else {
    console.error(err);
    res.status(500).send({
      error_code: 'OTHER_ERROR',
      error_message: 'I got some other message on the server.',
    });
  }
}

app.use(errorHandler);

app.listen(port, () => {
  console.log(`Backend server is running on port ${port}...`);
});
