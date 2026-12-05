Monitor your Microsoft Copilot estate in SquaredUp: [Microsoft 365 Copilot](https://learn.microsoft.com/en-us/copilot/microsoft-365/) adoption and licence use, Copilot Credit balances, usage and spending policies from [Microsoft 365 Copilot cost management](https://learn.microsoft.com/en-us/copilot/implement/usage-based-billing-copilot-credits-monitor-spending), Copilot spend and budgets from [Azure Cost Management](https://learn.microsoft.com/en-us/azure/cost-management-billing/), the agents in the [Microsoft Agent 365](https://learn.microsoft.com/en-us/microsoft-agent-365/overview) registry, the AI apps people sign in to with their work account and what they're allowed to do, and the carbon emissions of Copilot use. Data comes from [Microsoft Graph](https://learn.microsoft.com/en-us/graph/overview), the [Power Platform API](https://learn.microsoft.com/en-us/power-platform/admin/programmability-overview) and the [Cost Management API](https://learn.microsoft.com/en-us/rest/api/cost-management/), all through one Microsoft Entra app registration.

> ⚠️ Copilot Credit consumption **per agent or per environment** isn't available to an app registration, only to a signed-in administrator, so this plugin reports Copilot Credits for the whole tenant and by service, user and group. Per-agent breakdowns remain in the [Power Platform admin center](https://admin.powerplatform.microsoft.com).

## Setup

You need a Microsoft Entra **app registration** with a client secret, Microsoft Graph application permissions, and optionally registration as a Power Platform management app and Cost Management access. The plugin only ever reads data, and every Graph permission and Azure role below is read-only, but the Power Platform registration is not: see step 4.

### 1. Register the app

1. In the [Microsoft Entra admin center](https://entra.microsoft.com), go to **Identity → Applications → App registrations** and click **New registration**. Give it a name such as `SquaredUp Copilot` and click **Register**.
2. From the **Overview** page, copy the **Directory (tenant) ID** and **Application (client) ID** into the matching fields.
3. Go to **Certificates & secrets → Client secrets → New client secret**. Copy the secret **Value** into the **Client secret** field.

### 2. Grant Microsoft Graph permissions

In the app registration, go to **API permissions → Add a permission → Microsoft Graph → Application permissions**, add the permissions below, then click **Grant admin consent** for your organization. The first three are required; add the others for the data streams that need them.

| Permission | Required | What it's used for |
| ---------- | -------- | ------------------ |
| **Reports.Read.All** | Yes | Copilot usage reports (Copilot Adoption, Copilot Adoption Trend, Copilot User Activity, Copilot Daily User Activity), Copilot Emissions, and the application sign-in summary behind AI App Sign-ins and AI App Permissions. |
| **User.Read.All** | Yes | Importing Copilot Users (with department, job title and account state, which Copilot User Activity reads from them), and naming users who granted AI apps access. |
| **LicenseAssignment.Read.All** | Yes | Copilot Licences, and the licence check on save. |
| **AuditLog.Read.All** | No | Copilot User Sign-ins, each user's last sign-in, read live, which the Possible Leavers tile uses. |
| **Directory.Read.All** | No | Add with AuditLog.Read.All for Copilot User Sign-ins: Microsoft uses it to check the tenant's Entra ID licence, and without it sign-in queries can fail intermittently ([Microsoft guide](https://learn.microsoft.com/en-us/troubleshoot/entra/entra-id/users-groups-entra-apis/b2c-or-tenant-premium-license-sign-in-activities)). |
| **Application.Read.All** | No | AI App Permissions: each AI app's publisher and the application permissions it holds. |
| **DelegatedPermissionGrant.Read.All** | No | AI App Permissions: the delegated permissions granted to each AI app, for all users or by individual users. |
| **CopilotPackages.Read.All** | No | Agents and Agent Usage, from the Microsoft Agent 365 registry, and importing Agents. |
| **CopilotCostManagement.Read.All** | No | Copilot Credits: the balance, funding by month, usage by service, user and group, spending policies (with their services, groups and email alerts), and each user's credit balance and sessions, and importing Spending Policies. The Copilot Credit Balance and Funding streams need this permission itself; the others also accept the narrower CopilotCostManagement-Reports, -UserData, -Policy and -Assignment read permissions. |

Some data also depends on tenant licences rather than permissions:

- **Last sign-in, AI App Sign-ins and AI App Permissions** need a Microsoft Entra ID P1 or P2 licence in the tenant.
- **Agents and Agent Usage** need [Microsoft Agent 365](https://learn.microsoft.com/en-us/microsoft-agent-365/overview), licensed for at least one user, which turns on the agent registry for the tenant. Without it, Agents shows no data and a warning, and nothing else is affected.

### 3. Show user names in usage reports (optional)

Microsoft 365 hides user names in usage reports by default. The plugin works with names hidden, but the **Copilot User Activity** data stream then shows anonymous IDs instead of names, and its rows can't be matched to imported Copilot Users, so the per-user filter and the **Copilot User** dashboard show no activity, department and sign-in details can't be shown, and the seat tiles on **Adoption & Seats** (Seats to Reclaim, Seats by Status, Seats to Review and Adoption by Department) show no seats, because they only count users matched to a current licence.

This is a tenant-wide setting: showing names applies to **all** Microsoft 365 usage reports, not only Copilot's. Check your organization's privacy policy before you change it. To show names:

1. In the [Microsoft 365 admin center](https://admin.microsoft.com), go to **Settings → Org settings → Services → Reports**.
2. Clear **Display concealed user, group, and site names in all reports** and click **Save**.

### 4. Register the app with Power Platform (optional)

Environments, their credit allocations and Agent Sessions come from Power Platform, which only accepts apps a Power Platform administrator has registered ([Microsoft guide](https://learn.microsoft.com/en-us/power-platform/admin/powerplatform-api-create-service-principal)). Signed in as a **Power Platform administrator** or **Global administrator**, run one of these once, replacing `TENANT_ID` with the **Directory (tenant) ID** and `CLIENT_ID` with the **Application (client) ID**.

> ⚠️ A registered management app is treated by Power Platform like a user with the **Power Platform Administrator** role, and Microsoft doesn't allow its access to be narrowed. The plugin only calls read-only Power Platform APIs, but anyone holding the app's client secret has administrator-level access to Power Platform, so protect the secret accordingly. Skip this step if you don't need environments, environment credit allocations or Agent Sessions; the rest of the plugin, Copilot Credits included, works without it.

With the [Azure CLI](https://learn.microsoft.com/en-us/cli/azure/install-azure-cli) on any operating system:

```bash
az login --tenant "TENANT_ID" --allow-no-subscriptions
az rest --method put --resource https://service.powerapps.com/ --url "https://api.bap.microsoft.com/providers/Microsoft.BusinessAppPlatform/adminApplications/CLIENT_ID?api-version=2020-10-01"
```

Or with Windows PowerShell. If you've never signed in to the [Power Platform admin center](https://admin.powerplatform.microsoft.com), sign in once first, or the cmdlets fail with an authorization error ([Microsoft guide](https://learn.microsoft.com/en-us/power-platform/admin/powershell-getting-started)):

```powershell
Install-Module -Name Microsoft.PowerApps.Administration.PowerShell
Add-PowerAppsAccount
New-PowerAppManagementApp -ApplicationId CLIENT_ID
```

### 5. Give the app access to Cost Management (optional)

To see Copilot spend and budgets, choose the scope your Copilot Studio billing policy and Azure AI resources are billed to, give the app read access there, and enter the scope in the **Cost Management scope** field. The role depends on the kind of scope ([Microsoft guide](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/assign-access-acm-data)):

- **Subscription or resource group**: assign the **Cost Management Reader** role. Open the scope in the [Azure portal](https://portal.azure.com), go to **Access control (IAM) → Add role assignment**, and pick the app.
- **Microsoft Customer Agreement billing account**: assign the **Billing account reader** role, in **Cost Management + Billing → Billing scopes →** the billing account **→ Access control (IAM)**.
- **Microsoft Customer Agreement billing profile**: assign the **Billing profile reader** role, in the billing profile's **Access control (IAM)**.
- **Enterprise Agreement billing account**: assign the app the **EnrollmentReader** role ([Microsoft guide](https://learn.microsoft.com/en-us/azure/cost-management-billing/manage/assign-roles-azure-service-principals)).

Copilot Studio pay-as-you-go charges land on the subscription that holds the billing policy's **Power Platform account** resource (`Microsoft.PowerPlatform/accounts`). Azure OpenAI and Azure AI Foundry charges land on the subscriptions that hold those resources. To cover several subscriptions at once, use a billing account or billing profile scope.

The **Cost Budgets** data stream lists the [budgets](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/tutorial-acm-create-budgets) set at the same scope. To track Copilot Studio pay-as-you-go spend against a limit, create a monthly budget filtered to the Power Platform account resource rather than its resource group, so charges for other resources in the group aren't counted. If the billing policy also covers other Power Platform products, add a meter filter for the Copilot Studio meters too.

### 6. Add the app to each environment (optional)

The **Agent Sessions** data stream reads Copilot Studio conversation transcripts from each environment's Dataverse, which only lets an app read data once it's an **application user** in that environment ([Microsoft guide](https://learn.microsoft.com/en-us/power-platform/admin/manage-application-users)). It also needs the environments from step 4.

The built-in **Bot Transcript Viewer** role only reads transcripts of agents that are shared with the user ([Microsoft guide](https://learn.microsoft.com/en-us/microsoft-copilot-studio/admin-share-bots)), so it shows the app nothing. Give the app a custom role that reads every transcript in the environment instead. Repeat for each environment whose agents you want to see:

1. In the [Power Platform admin center](https://admin.powerplatform.microsoft.com), go to **Manage → Environments** and open the environment.
2. Go to **Settings → Users + permissions → Security roles** and click **New role**. Name it, for example, **SquaredUp Transcript Reader**, pick the environment's root **Business unit**, and save it.
3. In the role's table list, find **Conversation Transcript** and set its **Read** privilege to **Organization**. Save the role.
4. Go to **Settings → Users + permissions → Application users**. An app can only be one application user per environment, so if the app registration is already listed, select it, click **Edit security roles**, add the role from step 2 and skip the next two steps. Otherwise, click **New app user**.
5. Click **Add an app**, choose the app registration, pick the root **Business unit**, and add the role from step 2.
6. Click **Create**.

Transcripts are only saved when the environment allows it, under **Settings → Product → Features → Copilot Studio agents** ([Microsoft guide](https://learn.microsoft.com/en-us/microsoft-copilot-studio/admin-transcript-controls)).

Environments without the application user return an access error on **Agent Sessions**, and nothing else is affected.

## Configuration fields

| Field | What it is | Where to find it | Required |
| ----- | ---------- | ---------------- | -------- |
| **Directory (tenant) ID** | The Microsoft Entra tenant the app is registered in. | App registration → **Overview**. | Yes |
| **Application (client) ID** | Identifies the app registration. | App registration → **Overview**. | Yes |
| **Client secret** | Authenticates the app. | App registration → **Certificates & secrets**. | Yes |
| **Cost Management scope** | The Azure scope to read Copilot spend and budgets from, and to import subscriptions and resource groups with Copilot or AI spend from, such as `/subscriptions/<subscription ID>` or `/providers/Microsoft.Billing/billingAccounts/<billing account ID>`. Leave blank to skip spend, budgets and the subscription and resource group import. | Azure portal → the subscription or billing account → **Properties**. | No |

On save, the plugin checks that it can read licences, Microsoft 365 Copilot usage reports, the Copilot Credit balance and Power Platform environments. A failed licence check is reported as an error, because it usually means the credentials or Graph permissions are wrong. The data source can still be added, but fix the error first. The other three checks only warn, and name the step to revisit.

## What this plugin monitors

- **Licence use**: Copilot seats purchased, assigned and available, so unused seats stand out.
- **Adoption**: enabled and active users per Microsoft 365 app (Teams, Outlook, Word, Excel, PowerPoint, Copilot Chat and more), daily trends, and prompts submitted.
- **Per-user activity**: when each licensed user last used Copilot and in which apps, with users who haven't used it for over 7 or 28 days flagged.
- **Seats to reclaim**: each licensed user's department and account state, with a seat status (Active, Low use, Idle, Never used, Account disabled, or Unknown for users who can't be matched to an imported Copilot User), adoption by department, and users who haven't signed in for 30 days.
- **Copilot Credits**: credits used this month against the prepaid pool and on pay-as-you-go, credits each month by how they were funded (prepaid, pay-as-you-go, overage or non-billable), and credits each day by Copilot service, person and group.
- **Spending policies**: each Copilot Credit spending policy's monthly and per-user limits, who it applies to, the services it governs, its billing and its email alerts, and each person's remaining credits and access per service.
- **Spend**: daily Azure costs for Copilot Studio, Copilot Chat pay-as-you-go and Azure AI services, by service, meter, resource group or resource, for the whole scope or for chosen subscriptions and resource groups, and spend against Cost Management budgets with a forecast for the period.
- **AI app sign-ins**: which AI apps people sign in to with their work account, such as Copilot, ChatGPT Enterprise or Claude's Microsoft 365 connectors.
- **AI app permissions**: what those AI apps have been allowed to access, granted for everyone or by individual users, such as an MCP connector consented to read mail and files.
- **Agents**: the Microsoft Agent 365 registry: agents by platform, type and publisher, new agents each week, agents that are blocked or have no active owner, and per-agent active users and sessions.
- **Agent sessions**: Copilot Studio sessions in each environment, from its conversation transcripts, with the agent, outcome (resolved, escalated, abandoned or unengaged), turns and duration.
- **Daily activity**: each user's Copilot use and prompts per day over the last week.
- **Emissions**: monthly carbon emissions from Copilot use, by datacenter region and emissions scope.

## Dashboards

The plugin adds four dashboards, each for a different audience, so a dashboard only depends on the setup steps its own data needs:

| Dashboard | Shows | Needs |
| --------- | ----- | ----- |
| **Adoption & Seats** | Seats in use, active users and prompts, adoption by app and department, seat status, seats to reclaim and possible leavers. | The required Graph permissions. **Possible Leavers** also needs AuditLog.Read.All and Directory.Read.All. |
| **Cost & Capacity** | This month's Copilot Credit balance, use, pay-as-you-go and overage at a glance, then credits by service, funding, person and group, spending policies, environment allocations, Copilot and AI spend, budgets and Copilot emissions. | CopilotCostManagement.Read.All for credits and spending policies, Power Platform registration (step 4) for environment allocations, and a Cost Management scope (step 5) for spend and budgets. |
| **AI Governance** | Which AI apps people sign in to, and what those apps have been allowed to access. | Application.Read.All and DelegatedPermissionGrant.Read.All for permissions, and Microsoft Entra ID P1 or P2. |
| **Agents** | The Microsoft Agent 365 registry: agents by platform, new agents, and agents that are blocked or have no owner. | CopilotPackages.Read.All and Microsoft Agent 365. |

Each **Copilot User**, **Environment**, **Agent**, **Spending Policy**, **Subscription** and **Resource Group** also has its own perspective dashboard. The **Subscription** and **Resource Group** perspectives show their Copilot and AI spend this year, by resource group and by resource. The **Environment** perspective shows the environment's Copilot Studio sessions by outcome once step 6 is done for it. The **Copilot User** perspective includes the person's Copilot Credit balance, credits per day and recent billable sessions.

## Data streams

- **Copilot Licences**: purchased, assigned and available seats for each licence that includes Microsoft 365 Copilot (account-wide).
- **Copilot Adoption**: enabled users, active users and active rate per app over a 7, 28, 90 or 180-day period, with prompt totals (account-wide).
- **Copilot Adoption Trend**: daily enabled and active users per app over the chosen period (account-wide).
- **Copilot User Activity**: last activity per app, days since last use, prompts and active days for each licensed user, with department, job title, account state and seat status (account-wide, or filtered to selected users).
- **Copilot User Sign-ins**: each Copilot-licensed user's account state and last successful Microsoft Entra sign-in, read live (account-wide). Failed sign-in attempts don't count, so a leaver's account can't look active because someone tried to sign in to it.
- **Copilot Daily User Activity**: whether each licensed user was active, their prompts and the apps they used, per day over the last 7 days of reporting (account-wide, or filtered to selected users).
- **Copilot Credit Balance**: Copilot Credits purchased, used and remaining this month for each billing method, with a balance state (account-wide).
- **Copilot Credit Funding**: Copilot Credits used each month, by how they were funded: prepaid, pay-as-you-go, overage above the prepaid pool (not billed) or non-billable (account-wide).
- **Copilot Credit Usage by Service**: Copilot Credits used each completed UTC day by each Copilot service, such as Cowork or Work IQ (account-wide).
- **Copilot Credit Usage by User**: Copilot Credits and billable sessions per person per completed UTC day, by Microsoft Entra object ID, linked to Copilot Users (account-wide, or filtered to selected users).
- **Copilot Credit Usage by Group**: Copilot Credits and billable sessions attributed to each group per completed UTC day, by group ID (account-wide).
- **Copilot Spending Policies**: each spending policy's monthly and per-user limits, who it applies to, billing methods, Azure billing resource and status (account-wide, or filtered to selected policies).
- **Spending Policy Services**: the Copilot services each spending policy governs, and whether each is enabled (account-wide, or filtered to selected policies).
- **Spending Policy Groups**: the groups each group-scoped spending policy applies to (account-wide, or filtered to selected policies).
- **Spending Policy Alerts**: whether email alerts are on for a spending policy, their thresholds and recipients (per spending policy).
- **Copilot User Credit Balance**: a person's credits used and remaining this month for each service, whether they can still use it and why, and the policy that applies (per user).
- **Copilot User Credit Usage by Service**: a person's credits by service over the last day at most (per user).
- **Copilot User Credit Sessions**: a person's billable sessions and the credits each used over the last day at most (per user).
- **Environment Credit Allocations**: capacity allocated to each environment, by currency (per environment).
- **Copilot Spend**: daily cost from Azure Cost Management, grouped by service, meter category, meter, resource group, resource or resource type, for Copilot and AI services or all services (account-wide, or filtered to selected subscriptions and resource groups). Usage quantity is only given when grouped by meter, because other groupings mix units. Grouped by resource above a single subscription, each resource is labelled with its subscription name.
- **Cost Budgets**: each Cost Management budget at the configured scope, with its amount, spend so far this period, forecast at period end and filters (account-wide).
- **AI App Sign-ins**: successful and failed Microsoft Entra sign-ins per application over 7 or 30 days, with each AI app's vendor, for AI apps only or all apps (account-wide).
- **AI App Permissions**: one row per permission grant held by an AI app used in the last 30 days: delegated grants for all users or one user (named), and application permissions, with the API they're granted on and whether they go beyond basic sign-in (account-wide).
- **Agents**: each agent in the Microsoft Agent 365 registry with its type, platform, publisher, availability, whether it's blocked, created and updated dates, and its owners (Microsoft Entra object IDs, linked to Copilot Users), with agents that have no owner flagged (account-wide, or filtered to selected agents).
- **Agent Usage**: active users, sessions, run time and exceptions over the last 30 days, last use, and sharing for an agent (per agent).
- **Agent Sessions**: Copilot Studio sessions from conversation transcripts, with the agent, outcome and reason, session type, turns, start, end, duration and channel, leaving out test-pane chats unless asked (per environment).
- **Copilot Emissions**: monthly scope 1, scope 2 and scope 3 emissions from Microsoft 365 Copilot use, by datacenter region (account-wide).

## What gets indexed

| Object type | API source | Represents |
| ----------- | ---------- | ---------- |
| **Copilot User** | Microsoft Graph `GET /v1.0/users`, in two steps: users with a Microsoft 365 Copilot service plan that is enabled or in its grace period, then everyone else | A user in the directory, identified by user principal name, with their Microsoft Entra object ID, mail, department, job title, account state and whether they're licensed for Microsoft 365 Copilot. Everyone is imported, because anyone can use Copilot Chat and Copilot Credits without a licence. |
| **Environment** | Power Platform admin API `GET /providers/Microsoft.BusinessAppPlatform/scopes/admin/environments` | A Power Platform environment, where Copilot Studio agents are built and credits are allocated. |
| **Agent** | Microsoft Graph `GET /v1.0/copilot/admin/catalog/packages` (needs Microsoft Agent 365) | An agent in the Agent 365 registry, such as a Copilot Studio or Agent Builder agent, or one from Microsoft or a publisher. |
| **Spending Policy** | Microsoft Graph `GET /beta/copilot/costManagement/spendingPolicies` (needs CopilotCostManagement.Read.All) | A Copilot Credit spending policy set in the Microsoft 365 admin center, with its limits, audience and billing methods. |
| **Subscription** | Cost Management `POST {scope}/providers/Microsoft.CostManagement/query` (needs a Cost Management scope, step 5) | An Azure subscription with Copilot or AI spend in the last 12 months, with its subscription ID and Azure resource ID. |
| **Resource Group** | Cost Management, a second query grouped by resource group | An Azure resource group with Copilot or AI spend in the last 12 months, with its subscription ID and Azure resource ID. Cost Management reports resource group names in lowercase, so they're imported that way. |

Each **Agent** is related to the **Copilot Users** who own it (*is owned by*), matched on Microsoft Entra object ID. Each **Resource Group** is related to its **Subscription** (*is in*).

Only subscriptions and resource groups with Copilot or AI spend are imported, using the same services as the Copilot and AI services filter on Copilot Spend. One that has had no such spend in the last 12 months, the longest period Cost Management allows in one query, drops out at the next import. Each keeps its lowercased Azure resource ID (`armId`), the same value the Azure plugin uses to identify subscriptions and resource groups.

## Known limitations

- **Usage reports lag by about two days**, and use Microsoft's fixed 7, 28, 90 and 180-day periods, chosen with each data stream's **Period** setting rather than the dashboard timeframe.
- **Users who recently lost their licence still appear** in Copilot User Activity: Microsoft's report covers anyone licensed in the last 180 days. They're imported as Copilot Users without a licence, and the out-of-the-box seat tiles only count people imported with a Copilot licence.
- **Last sign-in needs AuditLog.Read.All and Microsoft Entra ID P1 or P2**: without them, Copilot User Sign-ins and the Possible Leavers tile show an error, and nothing else is affected.
- **Department, job title and account state are as recent as the last import**: Copilot User Activity reads them from the imported Copilot Users, so its seat status flags a disabled account once the next import has run.
- **Copilot Chat use by unlicensed users isn't reported**: Microsoft Graph only covers users with a Microsoft 365 Copilot licence.
- **Copilot Credit data comes from a Microsoft Graph beta API**, which Microsoft may change. Its credits are a pool shared with Copilot Studio: credits allocated to Power Platform environments reduce what's available here, but Copilot Studio consumption against those allocations, and per-agent limits, are only in the Power Platform admin center.
- **Daily credit usage covers completed UTC days only**, one request per day. Long timeframes on busy tenants can time out before every day is read; cache the data stream (**Settings → Cache**) to report on 30 days or a whole month.
- **Credit usage identifies people and groups by ID**: the out-of-the-box tiles name people from the imported Copilot Users, and groups when a spending policy applies to them. Someone added to the directory since the last import, or a group with no spending policy, is shown by ID.
- **Credit requests aren't available**: Microsoft only lets a signed-in administrator read people's requests for more credits, not an app registration.
- **Agent Sessions covers what Dataverse keeps**: transcripts are kept for 30 days by default, and aren't written for Dataverse for Teams or developer environments, or for Microsoft 365 Copilot agents ([Microsoft guide](https://learn.microsoft.com/en-us/microsoft-copilot-studio/analytics-sessions-transcripts)). Satisfaction scores aren't included.
- **Some environments have no credit allocations**: developer and legacy environments can't hold allocations, so they don't appear in Environment Credit Allocations.
- **Cost Management throttles requests across the whole tenant**, and its data refreshes about every four hours. Several spend tiles refreshing at once may briefly show "Too many requests".
- **Cost Management doesn't support every scope**: management groups return no data for Microsoft Customer Agreement subscriptions, and Azure Sponsorship subscriptions report no costs. Use a subscription, billing account or billing profile scope.
- **Large spend queries can exceed the response size limit**: grouping all services by resource over a whole quarter may fail. Narrow the timeframe or keep the default Copilot and AI services filter.
- **The Copilot and AI services filter includes everything billed to a Power Platform account**: if a billing policy also covers Power Apps or other Power Platform pay-as-you-go products, their charges appear in Copilot Spend too. Group by **Meter** to tell them apart.
- **AI App Sign-ins only sees apps that sign in with Microsoft Entra**: AI tools used with personal accounts never appear. AI apps are recognised by name, so one with an unrelated name is missed; set **Apps** to **All apps** to check the full list.
- **Daily user activity only goes back about a week**: Microsoft keeps per-user daily detail for roughly 7 days, so the stream always covers the last 7 days of reporting rather than the dashboard timeframe.
- **AI App Permissions only covers AI apps used in the last 30 days**: it starts from the apps people signed in to, so an AI app that's been granted access but not used recently isn't listed. "Access beyond sign-in" means any permission other than basic sign-in (`openid`, `profile`, `email`, `offline_access`, `User.Read`), on Microsoft Graph or whichever API the grant is on.
- **Agents are untested against a live Agent 365 registry**: the data streams follow Microsoft's documented API, but haven't yet been run in a tenant with Agent 365. Microsoft doesn't say whether the registry lists every agent or only those owned by licensed users. The registry lists agents only, not plugins, MCP servers or Power Platform connectors, and doesn't report credit consumption.
- **Budget forecasts are estimates**: Azure returns a forecast for some budgets only. Otherwise the forecast is a straight line from the spend so far in the current period, and budgets that reset on a billing period have no forecast.
- **Copilot Emissions uses an undocumented Microsoft Graph beta report**: it may change without notice. Microsoft's Emissions Impact Dashboard reports the same scopes in metric tons of CO2e.
