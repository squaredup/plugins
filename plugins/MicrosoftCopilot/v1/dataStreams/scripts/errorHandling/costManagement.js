// Cost Management answers a missing role with 401 or 403 (RBACAccessDenied, AuthorizationFailed),
// worded for Azure engineers. Name the role the app needs at the configured kind of scope instead.
// Anything else, including throttling, passes Azure's own message through.
const scope = "{{dataSource.costScope}}".trim();
const apiError = (data && data.error) || {};
const lower = scope.toLowerCase();

const role = lower.includes("/invoicesections/")
    ? "the Invoice section reader role on the invoice section"
    : lower.includes("/billingprofiles/")
      ? "the Billing profile reader role on the billing profile"
      : lower.includes("/departments/") || lower.includes("/enrollmentaccounts/")
        ? "the EnrollmentReader role on the enrollment"
        : lower.includes("/billingaccounts/")
          ? "the Billing account reader role (Microsoft Customer Agreement) or EnrollmentReader role (Enterprise Agreement) on the billing account"
          : lower.includes("/managementgroups/")
            ? "the Cost Management Reader role on the management group"
            : "the Cost Management Reader role on the subscription or resource group";

result = !scope
    ? "Set a Cost Management scope in the data source configuration to use this data stream."
    : response.status === 401 || response.status === 403
      ? `The app can't read costs at ${scope}. Assign it ${role}, then allow a few minutes for the role to take effect (setup step 5).`
      : apiError.message || "Request failed with HTTP " + response.status;
