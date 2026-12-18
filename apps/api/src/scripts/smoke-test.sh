#!/usr/bin/env bash
set -euo pipefail

# Config (override via env vars when running)
API_BASE="${API_BASE:-https://shizuka-research-api.onrender.com}"
PROJECT_SLUG="${PROJECT_SLUG:-shizuka-lovebird}"
TEST_EMAIL="${TEST_EMAIL:-smoke-test@shizuka-research.in}"
TEST_USERNAME="${TEST_USERNAME:-smoke_lovebird}"
TEST_PASSWORD="${TEST_PASSWORD:-SmokeTest#2026}"
TOKEN="${TOKEN:-}" # Pass existing JWT to skip OTP login flow

# Minimal valid ECDH P-256 public JWK (no private 'd' field)
SAMPLE_PUB_JWK='{"kty":"EC","crv":"P-256","x":"f83OJ3D2xF1Bg8vub9tLe1gHMzV76e8Tus9uPHvRVEU","y":"x_FEzRu9m36HLN_tue659LNpXW6pCyStikYjKIWI5a0","ext":true,"key_ops":[]}'
# Invalid JWK containing private 'd' field (must be rejected with HTTP 400)
BAD_PRIV_JWK='{"kty":"EC","crv":"P-256","x":"f83OJ3D2xF1Bg8vub9tLe1gHMzV76e8Tus9uPHvRVEU","y":"x_FEzRu9m36HLN_tue659LNpXW6pCyStikYjKIWI5a0","d":"jpsQnnGQmL-YBIffH1136cspYG6-0iY7X1fCE9-E9LI"}'

pass() { printf "\033[0;32m[PASS]\033[0m %s\n" "$1"; }
fail() { printf "\033[0;31m[FAIL]\033[0m %s\n" "$1"; exit 1; }
info() { printf "\033[0;36m[INFO]\033[0m %s\n" "$1"; }

http_status() {
  local method="$1" url="$2" body="${3:-}" auth="${4:-}"
  local args=(-sS -o /tmp/smoke_body.json -w "%{http_code}" -X "$method")
  [[ -n "$auth" ]] && args+=(-H "Authorization: Bearer $auth")
  if [[ -n "$body" ]]; then
    args+=(-H "Content-Type: application/json" -d "$body")
  fi
  curl "${args[@]}" "$url"
}

assert_code() {
  local expected="$1" actual="$2" label="$3"
  if [[ "$actual" == "$expected" ]]; then
    pass "$label (HTTP $actual)"
  else
    echo "Response body:"
    cat /tmp/smoke_body.json
    echo
    fail "$label (expected HTTP $expected, got HTTP $actual)"
  fi
}

echo "=== Smoke Testing $API_BASE (project: $PROJECT_SLUG) ==="

# 1. Health check
CODE=$(http_status GET "$API_BASE/health")
assert_code "200" "$CODE" "GET /health"

# 2. Public projects registry
CODE=$(http_status GET "$API_BASE/api/projects?limit=100")
assert_code "200" "$CODE" "GET /api/projects"

CODE=$(http_status GET "$API_BASE/api/projects/$PROJECT_SLUG")
assert_code "200" "$CODE" "GET /api/projects/$PROJECT_SLUG"

CODE=$(http_status GET "$API_BASE/api/projects/non-existent-slug-999")
assert_code "404" "$CODE" "GET /api/projects/non-existent-slug-999 returns 404"

# 3. Auth guard check (unauthenticated request must fail with 401)
CODE=$(http_status GET "$API_BASE/api/projects/$PROJECT_SLUG/posts/feed")
assert_code "401" "$CODE" "Unauthenticated GET /posts/feed blocked"

# 4. Signup / Login + Resend OTP (skipped if TOKEN is already provided)
if [[ -z "$TOKEN" ]]; then
  info "No TOKEN set — attempting signup OTP dispatch for $TEST_EMAIL"
  CODE=$(http_status POST "$API_BASE/api/projects/$PROJECT_SLUG/auth/signup" \
    "{\"username\":\"$TEST_USERNAME\",\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASSWORD\",\"publicKeyJwk\":$SAMPLE_PUB_JWK}")

  if [[ "$CODE" == "201" ]]; then
    pass "POST /auth/signup dispatched OTP"
    OTP_ENDPOINT="signup/verify-otp"
  elif [[ "$CODE" == "409" ]]; then
    info "Account already exists — falling back to POST /auth/login"
    CODE=$(http_status POST "$API_BASE/api/projects/$PROJECT_SLUG/auth/login" \
      "{\"identifier\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASSWORD\"}")
    assert_code "200" "$CODE" "POST /auth/login dispatched OTP"
    OTP_ENDPOINT="login/verify-otp"
  else
    cat /tmp/smoke_body.json; echo
    fail "POST /auth/signup unexpected status HTTP $CODE"
  fi

  read -r -p "Enter 6-digit OTP received via Resend for $TEST_EMAIL: " OTP_CODE
  CODE=$(http_status POST "$API_BASE/api/projects/$PROJECT_SLUG/auth/$OTP_ENDPOINT" \
    "{\"email\":\"$TEST_EMAIL\",\"code\":\"$OTP_CODE\",\"publicKeyJwk\":$SAMPLE_PUB_JWK}")
  assert_code "200" "$CODE" "POST /auth/$OTP_ENDPOINT"

  if command -v jq >/dev/null 2>&1; then
    TOKEN=$(jq -r '.token // empty' /tmp/smoke_body.json)
  else
    TOKEN=$(node -e "console.log(JSON.parse(require('fs').readFileSync('/tmp/smoke_body.json','utf8')).token || '')")
  fi
  [[ -n "$TOKEN" ]] || fail "Failed to extract JWT token from verify-otp response"
  pass "JWT token captured for $PROJECT_SLUG"
fi

# 5. Auth /me & Profile /me
CODE=$(http_status GET "$API_BASE/api/projects/$PROJECT_SLUG/auth/me" "" "$TOKEN")
assert_code "200" "$CODE" "GET /auth/me"

CODE=$(http_status GET "$API_BASE/api/projects/$PROJECT_SLUG/profile/me" "" "$TOKEN")
assert_code "200" "$CODE" "GET /profile/me"

# 6. Public key sync security check (rejects private 'd', accepts public-only JWK)
CODE=$(http_status PATCH "$API_BASE/api/projects/$PROJECT_SLUG/users/public-key" \
  "{\"publicKeyJwk\":$BAD_PRIV_JWK}" "$TOKEN")
assert_code "400" "$CODE" "PATCH /users/public-key rejects private 'd' field"

CODE=$(http_status PATCH "$API_BASE/api/projects/$PROJECT_SLUG/users/public-key" \
  "{\"publicKeyJwk\":$SAMPLE_PUB_JWK}" "$TOKEN")
assert_code "200" "$CODE" "PATCH /users/public-key accepts valid public JWK"

# 7. Follows & Privacy toggle
CODE=$(http_status PATCH "$API_BASE/api/projects/$PROJECT_SLUG/follows/privacy" \
  '{"isPrivate":true}' "$TOKEN")
assert_code "200" "$CODE" "PATCH /follows/privacy -> true"

CODE=$(http_status GET "$API_BASE/api/projects/$PROJECT_SLUG/follows/requests/incoming" "" "$TOKEN")
assert_code "200" "$CODE" "GET /follows/requests/incoming"

# 8. Posts feed & create post
CODE=$(http_status GET "$API_BASE/api/projects/$PROJECT_SLUG/posts/feed?limit=10" "" "$TOKEN")
assert_code "200" "$CODE" "GET /posts/feed"

CODE=$(http_status POST "$API_BASE/api/projects/$PROJECT_SLUG/posts" \
  '{"caption":"Smoke test post","mediaUrls":["https://res.cloudinary.com/demo/image/upload/sample.jpg"],"visibility":"private"}' "$TOKEN")
assert_code "201" "$CODE" "POST /posts (private)"

# 9. Cloudinary signed upload signature
CODE=$(http_status POST "$API_BASE/api/projects/$PROJECT_SLUG/uploads/cloudinary-signature" '{}' "$TOKEN")
assert_code "200" "$CODE" "POST /uploads/cloudinary-signature"

rm -f /tmp/smoke_body.json
echo "=== All smoke tests passed for $PROJECT_SLUG ==="
