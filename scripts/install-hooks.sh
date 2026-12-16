#!/usr/bin/env bash
set -e
mkdir -p .git/hooks
printf '#!/usr/bin/env bash\nscripts/check-secrets.sh\n' > .git/hooks/pre-commit
chmod +x .git/hooks/pre-commit
echo "pre-commit secret scan installed"
