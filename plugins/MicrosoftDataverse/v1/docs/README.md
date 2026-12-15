Query [Microsoft Dataverse](https://learn.microsoft.com/en-us/power-apps/maker/data-platform/data-platform-intro) in every Power Platform environment from SquaredUp: any table, failed system jobs, plug-in errors and cloud flow runs. Environments are discovered automatically through the [Power Platform admin API](https://learn.microsoft.com/en-us/power-platform/admin/programmability-overview), and data comes from each environment's [Dataverse Web API](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/overview), all through one Microsoft Entra app registration.

## Setup

You need a Microsoft Entra **app registration** with a client secret, registered as a Power Platform management app so it can list environments, and added as an application user in each environment whose data you want to read.

### 1. Register the app

1. In the [Microsoft Entra admin center](https://entra.microsoft.com), go to **Identity → Applications → App registrations** and click **New registration**. Give it a name such as `SquaredUp Dataverse` and click **Register**.
2. From the **Overview** page, copy the **Directory (tenant) ID** and **Application (client) ID** into the matching fields.
3. Go to **Certificates & secrets → Client secrets → New client secret**. Copy the secret **Value** into the **Client secret** field.

No Microsoft Graph or Dataverse API permissions are needed: access comes from the next two steps.

### 2. Register the app with Power Platform

Listing environments uses the Power Platform admin API, which only accepts apps a Power Platform administrator has registered ([Microsoft guide](https://learn.microsoft.com/en-us/power-platform/admin/powerplatform-api-create-service-principal)). Signed in as a **Power Platform administrator** or **Global administrator**, run one of these once, replacing `TENANT_ID` with the **Directory (tenant) ID** and `CLIENT_ID` with the **Application (client) ID**.

> ⚠️ A registered management app is treated by Power Platform like a user with the **Power Platform Administrator** role, and Microsoft doesn't allow its access to be narrowed. The plugin only calls read-only APIs, but anyone holding the app's client secret has administrator-level access to Power Platform, so protect the secret accordingly.

With the [Azure CLI](https://learn.microsoft.com/en-us/cli/azure/install-azure-cli) on any operating system:

```bash
az login --tenant "TENANT_ID" --allow-no-subscriptions
az rest --method put --resource https://service.powerapps.com/ --url "https://api.bap.microsoft.com/providers/Microsoft.BusinessAppPlatform/adminApplications/CLIENT_ID?api-version=2020-10-01"
```

Or with Windows PowerShell. If you've never signed in to the [Power Platform admin center](https://admin.powerplatform.microsoft.com), sign in once first, or the cmdlets fail with an authorization error:

```powershell
Install-Module -Name Microsoft.PowerApps.Administration.PowerShell
Add-PowerAppsAccount
New-PowerAppManagementApp -ApplicationId CLIENT_ID
```

### 3. Add the app to each environment

Dataverse only lets an app read data once it's an **application user** in that environment ([Microsoft guide](https://learn.microsoft.com/en-us/power-platform/admin/manage-application-users)). Repeat for each environment you want to query:

1. In the [Power Platform admin center](https://admin.powerplatform.microsoft.com), go to **Manage → Environments** and open the environment.
2. Go to **Settings → Users + permissions → Application users** and click **New app user**.
3. Click **Add an app**, choose the app registration, pick the environment's root **Business unit**, and add a **Security role** that can read the tables you want, at organization level. A custom role with **Read** on **System Job**, **Plug-in Trace Log**, **Flow Run** and any other tables you'll query keeps access to the minimum.
4. Click **Create**.

Environments without the application user are still imported, but their data streams return an access error that names the environment.

## Configuration fields

| Field | What it is | Where to find it | Required |
| ----- | ---------- | ---------------- | -------- |
| **Directory (tenant) ID** | The Microsoft Entra tenant the app is registered in. | App registration → **Overview**. | Yes |
| **Application (client) ID** | Identifies the app registration. | App registration → **Overview**. | Yes |
| **Client secret** | Authenticates the app. | App registration → **Certificates & secrets**. | Yes |

On save, the plugin checks that it can list Power Platform environments. A failure usually means the credentials are wrong or the app isn't registered as a Power Platform management app (step 2).

## What this plugin monitors

- **Any Dataverse data**: rows from any table, such as Dynamics 365 cases and opportunities or your own Power Apps tables, filtered with OData or aggregated with FetchXML, in one environment or across several.
- **Background processing**: system jobs such as workflows, bulk deletes and imports, with failed jobs and their error messages.
- **Plug-in errors**: exceptions and slow runs of plug-ins and custom workflow activities, from plug-in trace logging.
- **Cloud flows**: Power Automate flow runs stored in Dataverse, with failures and their errors.
- **Environments**: every Power Platform environment, with its type, region, Dataverse URL and Dataverse version.

The plugin adds an **Overview** dashboard across all environments, and an **Environment** perspective for each environment.

## Data streams

Every data stream runs once for each environment it's scoped to, against that environment's Dataverse, and each row names its environment.

- **Table Query**: rows from any table by its entity set name, with optional columns, OData filter, sort order, row limit, and a date column to apply the tile's timeframe to. Choice columns and lookups also return their labels, as a `<column>_label` column.
- **FetchXML Query**: rows or aggregates from a FetchXML query. Write `@timeframeStart` and `@timeframeEnd` as condition values to apply the tile's timeframe.
- **Tables**: each environment's tables, with the entity set name to use in **Table Query** and **FetchXML Query**.
- **Environment Details**: each environment's Dataverse organization name, version, state, unique name, geo and organization ID.
- **System Jobs**: system jobs created in the timeframe, with type, status, message, start, completion and duration, filtered by status (failed jobs by default).
- **Plug-in Trace Logs**: plug-in and custom workflow activity runs recorded by trace logging, with the exception, duration and depth (runs that threw an exception by default).
- **Flow Runs**: cloud flow runs started in the timeframe, with status, duration and error, optionally filtered by status.

## What gets indexed

| Object type | API source | Represents |
| ----------- | ---------- | ---------- |
| **Environment** | Power Platform admin API `GET /providers/Microsoft.BusinessAppPlatform/scopes/admin/environments` | A Power Platform environment, identified by its environment ID, with its type, geography, Azure region, default flag, status, Dataverse URL and creation time. |

Environment objects are defined exactly as the **Microsoft Copilot** plugin defines them: the same type, ID, name and properties.

## Known limitations

- **Environments without Dataverse are imported but have no data.** Data streams only offer environments that have a Dataverse URL.
- **Each environment needs the application user.** Listing environments needs only the management app registration, but reading an environment's data needs the app added as an application user there with a role that can read the tables involved. Without it, that environment's rows return an access error.
- **One request per environment.** Tiles scoped to many environments send one request to each, so keep cross-environment tiles to a short timeframe and a narrow filter.
- **Large results are capped.** A tile's result is limited to about 6MB. Use filters, columns, a row limit or a FetchXML aggregate rather than reading whole tables, especially **System Jobs** with every status selected.
- **FetchXML Query returns one page**, up to 5,000 rows. Use an aggregate, or **Table Query**, which pages, for more.
- **Plug-in trace logs need trace logging turned on** with the environment's **Enable logging to plug-in trace log** system setting ([Microsoft guide](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/logging-tracing)), and Dataverse deletes them after a short time by default.
- **Flow runs only cover solution-aware cloud flows**, and Dataverse keeps them for 28 days by default ([Microsoft guide](https://learn.microsoft.com/en-us/power-automate/dataverse/cloud-flow-run-metadata)).
- **Public cloud only.** Dataverse hosts in sovereign clouds (US Government, China) aren't supported.
