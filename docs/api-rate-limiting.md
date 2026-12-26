# API rate limiting

All Route Handlers under `app/api` use the shared MongoDB guard, except
`app/api/auth/login/route.ts`, which retains its separate login limiter.
Every non-login request consumes one general counter for its trusted client IP
at 300 requests per rolling minute. A request with a verified session also
consumes one user counter at 120 requests per rolling minute. The user key is
derived only from the verified JWT payload. An invalid or absent session still
consumes the general IP counter.

The guard reads Netlify's `x-nf-client-connection-ip` only in the Netlify
runtime. Outside production it accepts one strict `x-forwarded-for` IP value;
production outside Netlify fails closed because there is no configured trusted
IP source. Multiple values, padded values, and invalid IP addresses fail
closed. The proxy performs origin checks and session routing; rate limiting
runs in the Route Handler, where Netlify supplies its verified client IP.

The store uses collection `prms_api_rate_limit_state` and TTL index
`prms_api_rate_limit_state_expires_at` on `expiresAt`. Counter identifiers are
SHA-256 hashed before persistence. The index automatically removes expired
counter documents. MongoDB 4.2 or later is required because the atomic
`findOneAndUpdate` uses an update pipeline.

Each non-login API request adds one atomic MongoDB counter write for its IP.
Authenticated requests add a second write for the verified user ID.

The API application user needs, on the application database:

- `find` and `insert` access for the counter collection.
- `update` access for atomic upserts and counter updates.
- `createIndex` permission for the TTL index.
- Collection creation permission if the collection does not already exist.

MongoDB's built-in `readWrite` role on the application database grants these
permissions. The login limiter uses a separate collection and retains its own
existing needs.

If MongoDB cannot enforce a limit, the API returns HTTP 503 with a generic
message and logs `[api-rate-limit] MongoDB store unavailable`. It does not
allow unmetered requests.

## Deployment preview check

1. Confirm the preview has the intended `MONGODB_URI`, `JWT_SECRET`,
   `APP_ORIGIN`, and Netlify runtime variables. Ensure the MongoDB app user
   has the permissions listed above.
2. Make a normal public API request and a protected API request. Confirm both
   succeed and that documents appear in `prms_api_rate_limit_state` with
   hashed `_id` values and `expiresAt` timestamps.
3. Repeat a protected request with a valid session. Confirm it also updates a
   second counter for the verified user ID (the raw ID must not appear in the
   stored key).
4. Send a request with an invalid or missing session to a protected endpoint;
   confirm the IP bucket is still enforced. Use a forged `x-forwarded-for`
   header alongside Netlify's trusted header and confirm the trusted Netlify
   IP remains the counted address.
5. Temporarily exercise the thresholds in an isolated preview: 301 requests
   from one IP should yield HTTP 429, and 121 authenticated requests by one
   verified user should yield HTTP 429. Do not run this load check against
   production.
6. In an isolated preview environment, make the rate-limit collection
   unavailable and confirm requests fail with HTTP 503 and the generic
   server log line. Restore access after the check.
