// Lesson 16: production identity and access
const SPEC = 'Nothing here was recorded. The steps follow the 2026-07-28 authorization specification and its extensions, checked 2027-01-02.';

export default {
  title: 'Production identity and access',
  track: 'Production',
  acts: [
    {
      type: 'order', title: 'From the first 401 to a token', section: '16.1', concepts: ['prodauth', 'auth'], from: SPEC,
      prompt: 'A client meets a protected MCP server for the first time. Put the steps in order.',
      items: [
        { text: 'Call the server with no token and receive 401 with WWW-Authenticate' },
        { text: 'Read the Protected Resource Metadata and learn the authorization server' },
        { text: 'Read the authorization server\'s metadata (RFC 8414 or OpenID Connect Discovery)' },
        { text: 'Identify the client with its Client ID Metadata Document URL' },
        { text: 'Run the authorization code flow with PKCE, sending resource in both requests' },
        { text: 'Check the iss parameter of the response, then call with Authorization: Bearer' },
      ],
    },
    {
      type: 'choice', title: 'A 403 with a scope', section: '16.1', concepts: ['prodauth'], from: SPEC,
      story: 'The client holds a token with scope files:read. Calling write_file returns 403 with WWW-Authenticate naming scope="files:write".',
      prompt: 'What should the client do?',
      options: [
        { text: 'Step up: ask for a new token with files:read and files:write, then retry', right: true, why: 'Clients request the union of the scopes they hold and the scope now needed.' },
        { text: 'Ask for files:write only', why: 'The new token would lose the read access the client already relies on.' },
        { text: 'Ask for every scope in scopes_supported up front next time', why: 'Start minimal; broad tokens are worse when stolen.' },
        { text: 'Retry the same request with the same token', why: 'A 403 will not change on retry.' },
      ],
    },
    {
      type: 'order', title: 'Enterprise-Managed Authorization', section: '16.2', concepts: ['ema', 'prodauth'], from: SPEC,
      prompt: 'An employee opens Claude at work and uses the company\'s Linear server. Put the EMA steps in order.',
      items: [
        { text: 'The employee signs in through the company IdP; the client keeps the ID token' },
        { text: 'The client asks the IdP for an ID-JAG with RFC 8693 token exchange, audience the MCP authorization server' },
        { text: 'The IdP checks policy (group, role, conditions) and issues the ID-JAG' },
        { text: 'The client presents the ID-JAG to the MCP authorization server with the jwt-bearer grant' },
        { text: 'The client calls the MCP server with the access token it received' },
      ],
    },
    {
      type: 'choice', title: 'Revoked at the IdP', section: '16.2', concepts: ['ema'], from: SPEC,
      story: 'Security removes a contractor from the "finance-tools" group at 10:00. Their MCP access token for the ledger server was issued at 09:50 and lives for 60 minutes.',
      prompt: 'What is true at 10:20? Pick two.',
      options: [
        { text: 'The existing access token still works until it expires or is revoked', right: true, why: 'Revoking at the IdP stops new ID-JAGs, not tokens already issued.' },
        { text: 'Shorter access-token lifetimes would have shrunk this window', right: true, why: 'The lifetime is the longest a removed person keeps access.' },
        { text: 'The ledger server rejects the token because the IdP changed the group', why: 'The server sees only its own token, not the IdP\'s group list.' },
        { text: 'The contractor can get a fresh ID-JAG with their still-valid ID token', why: 'The IdP applies policy at each exchange and refuses.' },
      ],
    },
    {
      type: 'code', title: 'A client credentials token request', section: '16.3', concepts: ['m2m', 'nomodel'], from: SPEC,
      task: 'Write tokenRequest. A nightly job authenticates with a signed JWT assertion, the recommended method of the OAuth Client Credentials extension. It receives { assertion, resource } and returns the form fields of the token request as an object: grant_type, client_assertion_type, client_assertion and resource.',
      name: 'tokenRequest',
      start: `function tokenRequest({ assertion, resource }) {
  return { grant_type: 'authorization_code', client_secret: assertion };
}
`,
      solution: `function tokenRequest({ assertion, resource }) {
  return {
    grant_type: 'client_credentials',
    client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
    client_assertion: assertion,
    resource,
  };
}
`,
      tests: [
        { label: 'The reconciliation job', input: { assertion: 'eyJ.recon.sig', resource: 'https://ledger.internal/mcp' },
          want: { grant_type: 'client_credentials', client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer', client_assertion: 'eyJ.recon.sig', resource: 'https://ledger.internal/mcp' } },
        { label: 'A CI deploy step', input: { assertion: 'eyJ.ci.sig', resource: 'https://deploy.internal/mcp' },
          want: { grant_type: 'client_credentials', client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer', client_assertion: 'eyJ.ci.sig', resource: 'https://deploy.internal/mcp' } },
      ],
    },
    {
      type: 'assign', title: 'Review the posture', section: '16.4', concepts: ['leastpriv', 'scope'],
      prompt: 'A security review of an agent platform found these. What is the fix for each?',
      cats: ['Remove or narrow the tool', 'Give each caller its own credential', 'Move the secret out of config', 'Nothing: it is fine'],
      items: [
        { text: 'The research subagent can call delete_record', cat: 'Remove or narrow the tool', why: 'Its job never needs it (lesson 9.3).' },
        { text: 'Every employee\'s calls use one shared service account token', cat: 'Give each caller its own credential', why: 'No per-person limits or audit; use per-user tokens.' },
        { text: 'The MCP server forwards the client\'s token to the CRM API', cat: 'Give each caller its own credential', why: 'Token passthrough: the server must get its own token for the CRM.' },
        { text: '.mcp.json in git contains "Authorization": "Bearer sk-live-..."', cat: 'Move the secret out of config', why: 'Use ${VAR} expansion and a secrets manager.' },
        { text: 'A reporting agent has read-only tools on one database', cat: 'Nothing: it is fine', why: 'Its job, nothing more.' },
        { text: 'An agent has a shell with the cloud admin CLI to read one bucket', cat: 'Remove or narrow the tool', why: 'Replace with a read tool scoped to that bucket.' },
      ],
    },
    {
      type: 'choice', title: 'The proxy that remembers consent', section: '16.4', concepts: ['leastpriv', 'prodauth'], from: SPEC,
      story: 'Your MCP proxy talks to a third-party API with one static client id. After the first person consents, the third party sets a consent cookie and later authorization requests skip the consent screen.',
      prompt: 'What attack does this allow, and what is the defence?',
      options: [
        { text: 'Confused deputy: another client can ride the saved consent; require consent per client in the proxy and match redirect_uri exactly', right: true, why: 'The security best practices name this and require per-client consent.' },
        { text: 'Token passthrough; validate the audience', why: 'Audience checks matter, but this is about consent reused across clients.' },
        { text: 'SSRF; block private IP ranges', why: 'Different attack: the server fetching attacker-chosen URLs.' },
        { text: 'None: the person already consented', why: 'They consented for one client, not for every client of the proxy.' },
      ],
    },
  ],
};
