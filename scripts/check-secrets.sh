#!/usr/bin/env bash
# Fails if likely secrets are present in tracked/staged files. Use as pre-commit + CI step.
set -euo pipefail
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
files=$( (git diff --cached --name-only --diff-filter=ACM 2>/dev/null; git ls-files 2>/dev/null) | sort -u | grep -vE '^(pnpm-lock\.yaml|package-lock\.json|\.env\.example|scripts/check-secrets\.sh)$' || true)
[ -z "$files" ] && { echo "check-secrets: no files to scan"; exit 0; }
pat='(hp_(test|live)_sk_[A-Za-z0-9]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16}|(secret|password|passwd|api[_-]?key|token)[[:space:]]*[:=][[:space:]]*["'\'']?[A-Za-z0-9+/=_-]{32,})'
bad=0
while IFS= read -r f; do
  [ -f "$f" ] || continue
  if grep -InEH "$pat" "$f" >/tmp/secret_hits 2>/dev/null; then echo "POSSIBLE SECRET in $f:"; sed 's/\(.\{0,60\}\).*/\1.../' /tmp/secret_hits; bad=1; fi
done <<< "$files"
if git ls-files --error-unmatch .env .env.local >/dev/null 2>&1; then echo "ERROR: .env file is tracked"; bad=1; fi
[ $bad -eq 0 ] && echo "check-secrets: clean" || { echo "check-secrets: FAILED"; exit 1; }
