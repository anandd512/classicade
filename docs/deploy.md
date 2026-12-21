# Deploying Classicade to Azure

Classicade runs as one Node 24 process on an **Azure Web App**, set up like CardArena. That process serves the app, the API and the duel WebSockets. Data lives in **Cosmos DB (serverless)**, and sign-in emails go out through **Azure Communication Services Email**.

| Piece | Azure service | Code |
|---|---|---|
| App, API, duel sockets | App Service (Linux, Node 24) | `server/index.ts` |
| Accounts, codes, daily results, standings | Cosmos DB serverless, database `classicade` | `server/store.ts` |
| Sign-in code emails | Communication Services Email, Azure Managed Domain | `server/auth/email.ts` |
| Microsoft sign-in | Entra app registration (any org + personal accounts) | `server/auth/oauth.ts` |

**Playing requires an account.** Until steps 3 and 4 are done, visitors can browse but **nobody can play**: the server serves puzzles only to signed-in players. Finish at least email sign-in (steps 3–4) before sharing the link.

All commands use Azure CLI 2.50 or later, run from the repo root.

## 1. Create the web app

The cheapest option is to put it on CardArena's existing App Service plan.

```bash
RG=$(az webapp show --name cardarena --query resourceGroup -o tsv)
PLAN=$(az webapp show --name cardarena --query appServicePlanId -o tsv)
LOC=$(az webapp show --name cardarena --query location -o tsv)

az webapp create --name classicade --resource-group "$RG" --plan "$PLAN" --runtime "NODE:24-lts"
az webapp config set --name classicade --resource-group "$RG" \
  --web-sockets-enabled true --always-on true --startup-file "npm start"
az webapp config appsettings set --name classicade --resource-group "$RG" --settings \
  SCM_DO_BUILD_DURING_DEPLOYMENT=false
```

- **WebSockets must be on**, or duels fall back to slower long-polling.
- **Always On** keeps duel rooms alive between visits. It needs a Basic tier or higher.

If the name `classicade` is taken globally, pick another and change `app-name` in `.github/workflows/deploy.yml`.

## 2. Deploy from GitHub

1. Push the repo to GitHub. The workflow deploys on every push to `main`.
2. In the Azure portal, open the web app, then **Deployment Center**, then choose **GitHub Actions** with **User-assigned identity** to create the OIDC credential. Alternatively, create a federated credential yourself.
3. Add these repository secrets, used by `azure/login`:
   - `AZURE_CLIENT_ID`
   - `AZURE_TENANT_ID`
   - `AZURE_SUBSCRIPTION_ID`

   If the portal generates its own workflow file, delete it and keep `deploy.yml`, which also runs the tests.

The workflow runs `npm ci`, the tests and `npm run build`. It then prunes dev dependencies and zip-deploys `dist/`, `build/` and `node_modules/`. `npm start` runs `node build/server.mjs`.

## 3. Provision storage and email

```bash
PREFIX=classicade<yourinitials>   # lowercase letters and digits; the Cosmos name is globally unique
az deployment group create --resource-group "$RG" --name classicade-data \
  --template-file infra/main.bicep --parameters namePrefix=$PREFIX location="$LOC"
```

Pass `location` explicitly. The resource group's region can differ from the app's, and busy regions sometimes have no Cosmos capacity. The managed email domain finishes provisioning a few minutes after the deployment.

## 4. Point the web app at them

```bash
az extension add --name communication --yes   # first time only

COSMOS=$(az cosmosdb keys list --name $PREFIX-cosmos --resource-group "$RG" \
  --type connection-strings --query "connectionStrings[0].connectionString" -o tsv)
ACS=$(az communication list-key --name $PREFIX-acs --resource-group "$RG" --query primaryConnectionString -o tsv)
SENDER=$(az deployment group show --resource-group "$RG" --name classicade-data \
  --query properties.outputs.senderAddress.value -o tsv)
HOST=$(az webapp show --name classicade --resource-group "$RG" --query defaultHostName -o tsv)

az webapp config appsettings set --name classicade --resource-group "$RG" --settings \
  COSMOS_CONNECTION_STRING="$COSMOS" \
  ACS_CONNECTION_STRING="$ACS" \
  ACS_SENDER_ADDRESS="$SENDER" \
  AUTH_SIGNING_KEY="$(openssl rand -base64 32)" \
  PUBLIC_BASE_URL="https://$HOST"
```

Email sign-in now works.

- **Keep `AUTH_SIGNING_KEY` stable.** It signs sessions and daily start tokens, so changing it signs everyone out.
- **Every settings change restarts the app.** That ends any duels in progress.

## 5. Microsoft sign-in

You can reuse CardArena's app registration by adding Classicade's redirect URI to it. A separate registration keeps the consent screen branded "Classicade".

1. Open the [Entra admin center](https://entra.microsoft.com/), then **App registrations → New registration**. Use a tenant you control, not an employer's.
   - **Supported account types:** *Accounts in any organizational directory and personal Microsoft accounts*.
   - **Redirect URI:** platform **Web**, `https://<HOST>/api/auth/oauth/microsoft/callback`. For local testing, also add `http://localhost:3000/api/auth/oauth/microsoft/callback`.
2. Under **Certificates & secrets → New client secret**, copy the secret's value and note its expiry.
3. Under **Token configuration → Add optional claim → ID**, tick `email` and `xms_edov`.
   - Without `xms_edov`, work accounts still sign in, but they are never linked to an existing account by email.
4. Store the credentials on the web app:

   ```bash
   az webapp config appsettings set --name classicade --resource-group "$RG" --settings \
     MICROSOFT_CLIENT_ID="<application id>" MICROSOFT_CLIENT_SECRET="<secret value>"
   ```

## 6. Check it

- `https://<HOST>/healthz` should return `{"ok":true}`.
- `https://<HOST>/api/auth/config` should show `"email": true` and `"microsoft": true`.
- Open the site and sign in. Then solve a daily and confirm it appears under **Leaderboards**.

## How fairness works

- **The daily day is global.** It rolls over at midnight India time (IST), so everyone plays the same set.
- **Opening today's daily asks the server for a signed start token.** A submission is ranked only if the board is correct and the claimed time is no longer than the time the server measured since the token was issued.
- **Hints add 30 seconds each to the ranking time.**
- **Past days in the calendar are practice.** They are never submitted, ranked or counted toward streaks.
- **Every ranked solve carries a move trace.** Too few inputs for the puzzle, or a sustained pace beyond human typing, and the solve is kept but never ranked.
- **Duels are timed entirely by the server.** It schedules the start and checks every finishing board.

## Settings reference

| Setting | Needed for | Notes |
|---|---|---|
| `AUTH_SIGNING_KEY` | any sign-in | 32+ random bytes, base64 |
| `COSMOS_CONNECTION_STRING` | any sign-in, leaderboards | |
| `COSMOS_DATABASE` | | defaults to `classicade` |
| `ACS_CONNECTION_STRING`, `ACS_SENDER_ADDRESS` | email codes | |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` | Microsoft | |
| `PUBLIC_BASE_URL` | Microsoft, search previews | origin for the OAuth redirect, canonical URLs and the sitemap; set it when adding a custom domain |
| `APPLICATIONINSIGHTS_CONNECTION_STRING` | optional | forwards product events, client errors and server exceptions to Application Insights |
| `ADMIN_EMAILS` | optional | comma-separated emails that may read `/api/admin/metrics` (daily event counts) |
| `VITE_CONTACT_EMAIL` | before launch | build-time: the support address shown in the footer, privacy policy and terms |
| `VITE_OPERATOR_NAME` | before launch | build-time: who runs the service, as named in the legal pages |

Azure Managed Domain email has low, fixed sending limits. CardArena's guide covers moving to a custom email domain.
