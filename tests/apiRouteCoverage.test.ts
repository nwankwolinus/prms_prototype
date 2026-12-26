import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";

const apiRoot = join(process.cwd(), "app", "api");
const mutationMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const loginRoute = "app/api/auth/login/route.ts";
const logoutRoute = "app/api/auth/logout/route.ts";

function routeFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) return routeFiles(fullPath);
    return entry.isFile() && entry.name === "route.ts" ? [fullPath] : [];
  });
}

function assertRouteCoverage(file: string, source: string): void {
  const exemptions = new Set([loginRoute, logoutRoute]);
    assert.doesNotMatch(source, /^(?:<<<<<<<|=======|>>>>>>>)/m, `${file} still has conflict markers`);
    assert.doesNotMatch(source, /^\s*export\s+(?:async\s+)?function\s+(?:GET|POST|PUT|PATCH|DELETE)\b/m, `${file} must export wrapped handlers`);
    const exports = [...source.matchAll(/^export const (GET|POST|PUT|PATCH|DELETE)\s*=\s*([\s\S]*?);/gm)];
    assert.ok(exports.length > 0, `${file} exports no supported HTTP handlers`);

    if (file === logoutRoute) {
      assert.doesNotMatch(source, /with(?:Protected|Public)ApiRateLimit\s*\(/, "logout must be unwrapped");
      assert.doesNotMatch(source, /(?:from\s*|import\s*\(\s*)["'][^"']*\/(?:apiRateLimit|mongoRateLimitStore)["']/, "logout must not import the rate-limit store");
    }

    for (const [, method, expression] of exports) {
      if (!exemptions.has(file)) {
        const generalGuardCount = [...expression.matchAll(/\bwith(?:Protected|Public)ApiRateLimit\s*\(/g)].length;
        assert.equal(generalGuardCount, 1, `${file} ${method} must have exactly one general rate-limit guard`);
      }
      if (!exemptions.has(file) && mutationMethods.has(method)) {
        assert.match(expression, /withDemoWriterPermit\s*\(/, `${file} ${method} must be inside a writer permit`);
        assert.match(expression, /^with(?:Protected|Public)ApiRateLimit\s*\(\s*withDemoWriterPermit\s*\(/, `${file} ${method} must put the rate-limit guard outside the writer permit`);
      }
    }
}

test("every API route has exactly one general guard, and every mutation has a writer permit", () => {
  const files = routeFiles(apiRoot).map((file) => relative(process.cwd(), file).replaceAll("\\", "/"));
  assert.ok(files.length > 0, "API route enumeration found no routes");
  for (const file of files) assertRouteCoverage(file, readFileSync(join(process.cwd(), file), "utf8"));
});

test("coverage parser rejects a route without a general guard", () => {
  assert.throws(
    () => assertRouteCoverage("app/api/patients/route.ts", "export const GET = handler;"),
    /exactly one general rate-limit guard/
  );
});

test("coverage parser rejects a mutation without a writer permit", () => {
  assert.throws(
    () => assertRouteCoverage("app/api/patients/route.ts", "export const POST = withProtectedApiRateLimit(handler);"),
    /must be inside a writer permit/
  );
});

test("coverage parser rejects a limiter import in logout", () => {
  const source = 'import { withPublicApiRateLimit } from "@/lib/apiRateLimit";\nexport const POST = handler;';
  assert.throws(() => assertRouteCoverage(logoutRoute, source), /logout must not import/);
});
