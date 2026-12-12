import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();

test("SEC-01: Address Update Endpoint does not grant auto-approval or mutate head_user_id", () => {
  const routePath = path.join(rootDir, "app/api/portal/update-address/route.ts");
  const content = fs.readFileSync(routePath, "utf-8");

  // Verify that households.head_user_id is NEVER updated by the endpoint
  assert.ok(
    !content.includes("head_user_id: userId"),
    "FAIL: Endpoint must not assign head_user_id to userId",
  );

  // Verify that household_members is NEVER inserted by the endpoint
  assert.ok(
    !content.includes("from(\"household_members\").insert"),
    "FAIL: Endpoint must not insert into household_members",
  );

  // Verify that resident_registration_requests status is pending_review
  assert.ok(
    content.includes("status: \"pending_review\""),
    "FAIL: Endpoint must set status to pending_review",
  );

  // Verify that status: 'approved' is NEVER directly set in the endpoint
  assert.ok(
    !content.includes("status: \"approved\""),
    "FAIL: Endpoint must not set status to approved",
  );

  // Verify that auth bearer token check is enforced server-side
  assert.ok(
    content.includes("Bearer "),
    "FAIL: Endpoint must require Bearer authorization header",
  );
  assert.ok(
    content.includes("getUser(token)"),
    "FAIL: Endpoint must verify bearer token with Supabase Auth getUser",
  );
});

test("SEC-01: EditAddressModal does not perform client-side metadata tampering", () => {
  const modalPath = path.join(rootDir, "app/portal/components/edit-address-modal.tsx");
  const content = fs.readFileSync(modalPath, "utf-8");

  // Verify that localStorage is not used to bypass admin review
  assert.ok(
    !content.includes("localStorage.setItem(\"cgv_portal_cluster\""),
    "FAIL: Modal must not overwrite cgv_portal_cluster in localStorage",
  );
  assert.ok(
    !content.includes("localStorage.setItem(`cgv_resident_address_"),
    "FAIL: Modal must not overwrite cgv_resident_address in localStorage",
  );

  // Verify that client updateUser is not called to tamper with auth metadata
  assert.ok(
    !content.includes("supabase.auth.updateUser"),
    "FAIL: Modal must not tamper with auth metadata via client updateUser",
  );

  // Verify user is informed about pending review
  assert.ok(
    content.includes("verifikasi pengurus RT"),
    "FAIL: Modal must inform user about RT admin verification requirement",
  );
});

test("SEC-04: SecurityAuthGate fails closed without active session", () => {
  const gatePath = path.join(rootDir, "app/security/security-auth-gate.tsx");
  const content = fs.readFileSync(gatePath, "utf-8");

  // Verify that missing session redirects or fails closed, NEVER sets authorized
  const failOpenPattern1 = /if\s*\([^)]*!sessionData\?\.session\?\.user[^)]*\)\s*\{\s*setState\("authorized"\)/;
  assert.ok(
    !failOpenPattern1.test(content),
    "FAIL: SecurityAuthGate must not set authorized when user session is missing",
  );

  // Verify that sessionErr fails closed
  const failOpenPattern2 = /if\s*\(sessionErr[^)]*\)\s*\{\s*setState\("authorized"\)/;
  assert.ok(
    !failOpenPattern2.test(content),
    "FAIL: SecurityAuthGate must not set authorized on sessionErr",
  );

  // Verify that missing supabase client fails closed
  assert.ok(
    content.includes("setState(\"denied\")"),
    "FAIL: SecurityAuthGate must set state to denied on failure",
  );

  // Verify that unauthorized roles are denied
  assert.ok(
    content.includes("allowedSecurityRoles"),
    "FAIL: SecurityAuthGate must validate allowed security roles",
  );

  // Verify development bypass is strictly isolated to development environment
  assert.ok(
    content.includes("process.env.NODE_ENV === \"development\""),
    "FAIL: Any dev bypass must be strictly guarded by NODE_ENV === 'development'",
  );
  assert.ok(
    content.includes("NEXT_PUBLIC_ALLOW_LOCAL_SECURITY_BYPASS"),
    "FAIL: Dev bypass must require explicit opt-in environment variable",
  );
});

test("SEC-04: Admin Login redirection prevents open redirects", () => {
  const loginPath = path.join(rootDir, "app/admin/login/admin-login-client.tsx");
  const content = fs.readFileSync(loginPath, "utf-8");

  // Verify getSafeRedirectUrl exists and prevents open redirects
  assert.ok(
    content.includes("next.startsWith(\"/\") && !next.startsWith(\"//\")"),
    "FAIL: getSafeRedirectUrl must validate relative paths and disallow protocol-relative URLs",
  );
});

test("SEC-02: Shared default password cgv10warga is eradicated from active code and exports", () => {
  const wargaAdminPath = path.join(rootDir, "app/admin/warga/warga-admin-client.tsx");
  const wargaAdminContent = fs.readFileSync(wargaAdminPath, "utf-8");

  assert.ok(
    !wargaAdminContent.includes("cgv10warga"),
    "FAIL: warga-admin-client.tsx must not contain hardcoded cgv10warga",
  );
  assert.ok(
    !wargaAdminContent.includes("\"Password Sementara\""),
    "FAIL: warga-admin-client.tsx CSV export must not export temporary passwords",
  );

  const syncScriptPath = path.join(rootDir, "scripts/sync-resident-passwords.mjs");
  const syncScriptContent = fs.readFileSync(syncScriptPath, "utf-8");
  assert.ok(
    !syncScriptContent.includes("password: \"cgv10warga\""),
    "FAIL: sync-resident-passwords.mjs must not assign password cgv10warga",
  );

  const nativeSyncScriptPath = path.join(rootDir, "scripts/sync-resident-passwords-native.mjs");
  const nativeSyncScriptContent = fs.readFileSync(nativeSyncScriptPath, "utf-8");
  assert.ok(
    !nativeSyncScriptContent.includes("password: \"cgv10warga\""),
    "FAIL: sync-resident-passwords-native.mjs must not assign password cgv10warga",
  );
});

test("Database: Defense-in-depth security migration file is prepared", () => {
  const migPath = path.join(rootDir, "supabase/migrations/202610220001_security_remediation_constraints.sql");
  assert.ok(fs.existsSync(migPath), "FAIL: Migration 202610220001_security_remediation_constraints.sql must exist");

  const migContent = fs.readFileSync(migPath, "utf-8");
  assert.ok(
    migContent.includes("check_registration_approval_integrity"),
    "FAIL: Migration must define approval integrity trigger",
  );
  assert.ok(
    migContent.includes("check_household_head_integrity"),
    "FAIL: Migration must define household head integrity trigger",
  );
});
