const fs = require('fs');
const jwt = require('jsonwebtoken');
const https = require('https');

const API_BASE = 'https://api.appstoreconnect.apple.com';

function generateToken() {
  const privateKey = fs.readFileSync(process.env.ASC_PRIVATE_KEY_PATH);
  const apiKeyId = process.env.ASC_API_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;

  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: issuerId,
    exp: now + 1200, // 20 minutes
    aud: 'appstoreconnect-v1',
  };

  return jwt.sign(payload, privateKey, {
    algorithm: 'ES256',
    header: {
      alg: 'ES256',
      kid: apiKeyId,
      typ: 'JWT',
    },
  });
}

function apiRequest(method, path, body) {
  return new Promise((resolve, reject) => {
    const token = generateToken();
    const url = new URL(path, API_BASE);

    // Serialize body up-front so we can set Content-Length accurately.
    // This is required for DELETE requests with a body — without an explicit
    // Content-Length some servers (including App Store Connect) ignore the body
    // and respond with "The request entity is empty".
    const bodyStr = body != null ? JSON.stringify(body) : null;

    const options = {
      hostname: url.hostname,
      path: url.pathname + url.search,
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(bodyStr != null && { 'Content-Length': Buffer.byteLength(bodyStr) }),
      },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const json = data ? JSON.parse(data) : {};
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(json);
          } else {
            reject({
              status: res.statusCode,
              body: json,
              message: json.errors?.[0]?.detail || `API error ${res.statusCode}`,
            });
          }
        } catch {
          reject({ status: res.statusCode, message: data });
        }
      });
    });

    req.on('error', reject);
    if (bodyStr != null) req.write(bodyStr);
    req.end();
  });
}

/**
 * Create a beta tester and add to the specified beta group.
 * POST /v1/betaTesters
 */
async function createBetaTester(email, firstName, lastName) {
  const betaGroupId = process.env.ASC_BETA_GROUP_ID;

  const body = {
    data: {
      type: 'betaTesters',
      attributes: {
        email,
        firstName: firstName || undefined,
        lastName: lastName || undefined,
      },
      relationships: {
        betaGroups: {
          data: [{ type: 'betaGroups', id: betaGroupId }],
        },
      },
    },
  };

  return apiRequest('POST', '/v1/betaTesters', body);
}

/**
 * Send a TestFlight invitation to a beta tester for an app.
 * POST /v1/betaTesterInvitations
 */
async function sendInvitation(betaTesterId) {
  const appId = process.env.ASC_APP_ID;

  const body = {
    data: {
      type: 'betaTesterInvitations',
      relationships: {
        app: {
          data: { type: 'apps', id: appId },
        },
        betaTester: {
          data: { type: 'betaTesters', id: betaTesterId },
        },
      },
    },
  };

  return apiRequest('POST', '/v1/betaTesterInvitations', body);
}

/**
 * Full flow: create tester → send invitation
 */
async function inviteTester(email, firstName, lastName) {
  const testerResponse = await createBetaTester(email, firstName, lastName);
  const testerId = testerResponse.data.id;
  await sendInvitation(testerId);
  return { testerId, email };
}

/**
 * Find a beta tester by email within the configured beta group.
 * GET /v1/betaTesters?filter[email]=...&filter[betaGroups]=...
 */
async function findBetaTesterByEmail(email) {
  const betaGroupId = process.env.ASC_BETA_GROUP_ID;
  return apiRequest(
    'GET',
    `/v1/betaTesters?filter[email]=${encodeURIComponent(email)}&filter[betaGroups]=${betaGroupId}&fields[betaTesters]=email,firstName,lastName`
  );
}

/**
 * Remove a beta tester from the configured beta group.
 * DELETE /v1/betaGroups/{id}/relationships/betaTesters
 */
async function removeTesterFromGroup(testerId) {
  const betaGroupId = process.env.ASC_BETA_GROUP_ID;
  return apiRequest('DELETE', `/v1/betaGroups/${betaGroupId}/relationships/betaTesters`, {
    data: [{ type: 'betaTesters', id: testerId }],
  });
}

module.exports = {
  generateToken,
  createBetaTester,
  sendInvitation,
  inviteTester,
  findBetaTesterByEmail,
  removeTesterFromGroup,
};
