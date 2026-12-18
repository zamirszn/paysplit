#!/usr/bin/env bash
# Fails if likely secrets are present in tracked/staged files, .env.example, or
# git history. Use as pre-commit + CI step.
#
# Design notes:
# - Matching is case-insensitive so BETTER_AUTH_SECRET / HEPAlD_SECRET_KEY-style
#   uppercase env assignments are caught.
# - Output intentionally never prints the matching line/value; it only reports
#   the rule, file and line (or commit) so CI logs cannot leak a secret.
# - Known test/docs placeholders are filtered explicitly below. If git history
#   contains a legitimate old placeholder that trips a rule, add a narrowly
#   scoped allowlist entry with a comment explaining why (never paste the value).
set -euo pipefail
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"

PERL_SCAN=$(cat <<'PERL'
use strict;
use warnings;

my $mode = $ENV{SCAN_MODE} || "files";
my $bad = 0;

# Placeholder/test values that are safe to commit. Keep this list explicit and
# documented: matching is intentionally conservative about real randomness.
sub is_placeholder {
  my ($v) = @_;
  return 1 if !defined $v || $v eq "";
  $v =~ s/^["']|["']$//g;
  return 1 if $v eq "";
  my $lv = lc $v;
  return 1 if $lv =~ /^(?:true|false|null|undefined|none|nil|n\/a|string|number|boolean|object|array|paysplit)$/;
  return 1 if $lv =~ /^(?:x+\*?|\*+|\.+|_+|-+|\?+|0+)$/;
  return 1 if $v =~ /^([A-Za-z0-9+\/])\1{7,}={0,2}$/; # repeated placeholder like AAAAA...=
  return 1 if $lv =~ /(?:change[-_]?me|changeme|placeholder|example|sample|dummy|fake|redacted|replace[-_]?me|your[-_]|todo|fixme|not[-_]?used|local[-_]?dev)/;
  # Classic test constants used by this repo's own suites.
  return 1 if $lv =~ /^(?:adminpass\d*|passw0rd.*|hunter2|password|passwd|secret)$/i;
  # "test" only when it is a standalone token, e.g. test-cron-secret, whsec_test_example.
  return 1 if $lv =~ /(?:^|[^a-z0-9])test(?:[^a-z0-9]|$)/;
  return 1 if $v =~ /^\$/ || $v =~ /^[<\[{]/ || $v =~ /\.\.\.|\x{2026}|\xE2\x80\xA6/;
  return 1 if $v =~ /^\$\{.*\}$/;
  return 1 if $v =~ /^\{\{.*\}\}$/;
  return 1 if $v =~ /^\$\(.*\)$/;
  return 0;
}

# Provider/public test fixtures such as `whsec_test_example` are placeholders,
# but real HePaid test keys (`hp_test_sk_<random>`) intentionally contain "test".
sub is_placeholder_key {
  my ($v) = @_;
  return 1 if !defined $v || $v eq "";
  my $lv = lc $v;
  return 1 if $lv =~ /(?:example|placeholder|dummy|fake|sample|redacted|change[-_]?me|not[-_]?used)/;
  return 1 if $v =~ /\.\.\./ || $v =~ /\x{2026}/ || $v =~ /\xE2\x80\xA6/;
  return 1 if $v =~ /^[<\[{]/;
  return 0;
}

# Strip a value token down for comparisons (no value is ever printed).
sub clean_value {
  my ($v) = @_;
  return "" if !defined $v;
  $v =~ s/^["']//;
  $v =~ s/["',;].*$//;
  $v =~ s/[ \t\r\n]+$//;
  return $v;
}

sub local_dev_db {
  my ($user, $pass, $host) = @_;
  return 0 if !defined $host;
  $host = lc $host;
  return 0 unless $host eq "localhost" || $host eq "127.0.0.1" || $host eq "db" || $host eq "::1";
  return 0 if !defined $pass || $pass eq "";
  return 1 if $user eq $pass && $pass =~ /^(?:paysplit|build|postgres|dev|local)$/;
  return 1 if $pass =~ /^(?:paysplit|build|postgres|dev|local|password|pass)$/i;
  return 0;
}

sub check_line {
  my ($line) = @_;
  my @hits;
  my %seen;

  # 1. Provider key prefixes and well-known token formats.
  while ($line =~ /(?i)(?<![A-Za-z0-9_])(hp_(?:test|live)_sk_[A-Za-z0-9_-]{12,}|whsec_[A-Za-z0-9_-]{12,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})/g) {
    my $tok = $1;
    next if is_placeholder_key($tok);
    push @hits, "PROVIDER_KEY" unless $seen{PROVIDER_KEY}++;
    last;
  }

  if ($line =~ /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/i) {
    push @hits, "PRIVATE_KEY" unless $seen{PRIVATE_KEY}++;
  }

  # 2. Connection strings with inline credentials. Local dev defaults used by
  # docker-compose/CI are allowed; remote or non-default credentials are not.
  while ($line =~ /(?i)\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/([^\s:@\/]+):([^\s@\/]+)@([^\s\/:?]+)/g) {
    my ($user, $pass, $host) = ($1, $2, $3);
    next if $user =~ /\$/ || $pass =~ /\$/ || $pass =~ /\{|\}/;
    next if is_placeholder($pass);
    next if local_dev_db($user, $pass, $host);
    push @hits, "CONNECTION_STRING" unless $seen{CONNECTION_STRING}++;
    last;
  }

  # 3. Known app env secret names: any non-blank, non-placeholder value catches
  # short but real CRON_SECRET/SMTP_PASSWORD style values.
  while ($line =~ /(?i)(?<![A-Za-z0-9_\$\{])((?:BETTER_AUTH_SECRET|HEPAID_SECRET_KEY|DOJAH_SECRET_KEY|HEPAID_WEBHOOK_SECRET|DOJAH_WEBHOOK_SECRET|SMTP_PASSWORD|CRON_SECRET|ENCRYPTION_KEY|HMAC_KEY|ADMIN_INITIAL_PASSWORD|DEMO_PASSWORD))["']?[ \t]*[:=][ \t]*["']?([^\s"'#,;]+)/g) {
    my ($key, $val) = ($1, $2);
    next if is_placeholder($val);
    next if $val =~ /^(?:process\.env|import\.meta\.env)\./;
    next if $val =~ /^z\./ || $val =~ /[()\[\]]/;
    # Bare variable/schema references: all-caps names (CRON_SECRET, SECRET) and
    # camelCase config helpers used in env.ts (optionalCredential, base64Key32).
    next if $val =~ /^[A-Z_]+$/ || $val =~ /^[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*$/;
    push @hits, "ENV_SECRET_ASSIGN" unless $seen{ENV_SECRET_ASSIGN}++;
    last;
  }

  # 4. Uppercase SECRET/TOKEN/PASSWORD/KEY assignments with a non-blank value
  # (case-insensitive matching is handled by the known env names above and the
  # lower/mixed-case rule below). Obvious test constants/placeholders are
  # filtered by is_placeholder; keep allowlists narrowly scoped and documented.
  while ($line =~ /(?<![A-Za-z0-9_\$\{])([A-Z][A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSWD)[A-Z0-9_]*|[A-Z][A-Z0-9_]*KEY)["']?[ \t]*[:=][ \t]*["']?([^\s"'#,;]+)/g) {
    my ($key, $val) = ($1, $2);
    next if is_placeholder($val);
    next if $val =~ /^(?:process\.env|import\.meta\.env)\./;
    next if $val =~ /^z\./ || $val =~ /[()\[\]]/;
    next if $val =~ /^[A-Z_]+$/ || $val =~ /^[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*$/;
    # Short whsec_* strings are test placeholders; real signing secrets are
    # >=12 chars after the prefix and are caught by PROVIDER_KEY above.
    next if $val =~ /^whsec_.{0,11}$/i;
    push @hits, "UPPER_SECRET_ASSIGN" unless $seen{UPPER_SECRET_ASSIGN}++;
    last;
  }

  # 5. Legacy broad pattern (kept for lower/mixed-case assignments) requiring a
  # long value (>=32 chars), case-insensitive.
  while ($line =~ /(?i)(?<![A-Za-z0-9_\$\{])([A-Za-z0-9_.-]*(?:secret|password|passwd|api[_-]?key|token|private[_-]?key)[A-Za-z0-9_.-]*)["']?[ \t]*[:=][ \t]*["']?([^\s"'#,;]+)/g) {
    my ($key, $val) = ($1, $2);
    next if is_placeholder($val);
    next if length($val) < 32;
    next if $val =~ /^(?:process\.env|import\.meta\.env)\./;
    next if $val =~ /^z\./ || $val =~ /[()\[\]]/;
    next if $val =~ /^[A-Za-z_][A-Za-z0-9_]*$/ && length($val) < 40;
    push @hits, "LONG_SECRET_ASSIGN" unless $seen{LONG_SECRET_ASSIGN}++;
    last;
  }

  return @hits;
}

if ($mode eq "files") {
  while (my $file = <STDIN>) {
    chomp $file;
    next if $file eq "" || !-f $file;
    next if -B $file;
    open my $fh, "<:raw", $file or next;
    my $line_no = 0;
    while (my $line = <$fh>) {
      $line_no++;
      $line =~ s/\r?\n$//;
      my @hits = check_line($line);
      next unless @hits;
      for my $rule (@hits) {
        print "POSSIBLE SECRET [$rule] in $file:$line_no (value not shown)\n";
      }
      $bad = 1;
    }
    close $fh;
  }
} elsif ($mode eq "history") {
  my $commit = "unknown";
  my $file = "";
  my %reported;
  while (my $line = <STDIN>) {
    $line =~ s/\r?\n$//;
    if ($line =~ /^commit ([0-9a-f]{40})/) {
      $commit = substr($1, 0, 12);
      $file = "";
      next;
    }
    if ($line =~ /^diff --git a\/(.+) b\/(.+)$/) {
      $file = $2;
      next;
    }
    if ($line =~ /^\+\+\+ b\/(.+)$/) {
      $file = $1;
      next;
    }
    if ($line =~ /^--- a\/(.+)$/) {
      $file = $1 if $file eq "";
      next;
    }
    next if $line =~ /^(?:---|\+\+\+) /;
    next unless $line =~ /^[+-]/;
    my $body = substr($line, 1);
    my @hits = check_line($body);
    next unless @hits;
    for my $rule (@hits) {
      my $key = "$commit\t$file\t$rule";
      next if $reported{$key}++;
      print "POSSIBLE SECRET in git history: $commit $file [$rule] (value not shown)\n";
      $bad = 1;
    }
  }
}

exit($bad ? 1 : 0);
PERL
)

# Tracked + staged regular files. Lockfiles and this script are excluded; the
# script contains the detection regexes themselves.
all_candidates=$( (git diff --cached --name-only --diff-filter=ACM 2>/dev/null; git ls-files 2>/dev/null) | sort -u )
files=$(printf '%s\n' "$all_candidates" | grep -vE '^(pnpm-lock\.yaml|package-lock\.json|scripts/check-secrets\.sh)$' | grep -v '^$' || true)

bad=0

# Never allow a real .env file to be tracked/staged. .env.example is the template.
if printf '%s\n' "$all_candidates" | grep -E '(^|/)\.env($|\.)' | grep -vE '(^|/)\.env\.example$' >/dev/null 2>&1; then
  echo "ERROR: an .env file is tracked or staged (only .env.example may be committed)"
  bad=1
fi

# Placeholder heuristics shared with the Perl scanner (kept in bash for .env.example
# so we can report the key name without ever printing its value).
is_example_placeholder() {
  local v="${1:?}"
  v="${v#\"}"; v="${v%\"}"; v="${v#\'}"; v="${v%\'}"
  local lv="${v,,}"
  case "$lv" in
    ""|true|false|null|undefined|none|nil|n/a|string|number|boolean|object|array) return 0 ;;
    change-me*|changeme*|placeholder*|example*|sample*|dummy*|fake*|redacted*|your-*|replace-me*|todo*|fixme*|not-used*|local-dev*) return 0 ;;
    test-*|*-test|*_test_*|test_*|*_test) return 0 ;;
  esac
  [[ "$v" == \<*\> || "$v" == \$\{* || "$v" == *...* || "$v" == \{*\} ]] && return 0
  return 1
}

is_local_dev_db_url() {
  local value="${1:?}"
  local re='^postgres(ql)?://([A-Za-z0-9_]+):([A-Za-z0-9_]+)@(localhost|127\.0\.0\.1|db)(:[0-9]+)?(/[A-Za-z0-9_?=&.-]*)?$'
  [[ "$value" =~ $re ]] || return 1
  local user="${BASH_REMATCH[2]}" pass="${BASH_REMATCH[3]}"
  case "${pass,,}" in
    paysplit|build|postgres|dev|local|password|pass) return 0 ;;
  esac
  [[ "$user" == "$pass" ]] && return 0
  return 1
}

# .env.example must contain only blanks or obvious example placeholders for
# secret-looking keys, and no real provider keys (the generic scan below also
# runs over it).
if [ -f .env.example ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    [[ "$line" =~ ^[[:space:]]*# ]] && continue
    [[ "$line" =~ ^[[:space:]]*$ ]] && continue
    [[ "$line" == *"="* ]] || continue
    key="${line%%=*}"
    key="${key//[[:space:]]/}"
    value="${line#*=}"
    value="$(printf '%s' "$value" | sed -E 's/[[:space:]]+#.*$//' | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//')"
    [[ -z "$value" ]] && continue
    upper_key="${key^^}"
    if [[ "$upper_key" =~ (SECRET|TOKEN|PASSWORD|PASSWD|API_KEY|ACCESS_KEY|CREDENTIAL|DSN|_KEY)$ || "$upper_key" == "DATABASE_URL" || "$upper_key" == "DATABASE_URL_UNPOOLED" || "$upper_key" == "SENTRY_DSN" ]]; then
      if is_example_placeholder "$value"; then
        continue
      fi
      if [[ "$upper_key" == DATABASE_URL* ]] && is_local_dev_db_url "$value"; then
        continue
      fi
      echo "POSSIBLE SECRET in .env.example: $key has a non-blank/non-example value (value not shown)"
      bad=1
    fi
  done < .env.example
fi

if [ -n "$files" ]; then
  if ! printf '%s\n' "$files" | SCAN_MODE=files perl -e "$PERL_SCAN"; then
    bad=1
  fi
else
  echo "check-secrets: no files to scan"
fi

# Git history: scan added and removed lines in all commits, summarised and
# deduplicated by (commit, file, rule). No secret values are printed.
if git rev-parse --verify HEAD >/dev/null 2>&1; then
  if ! git log -p --all --no-color --no-ext-diff --format='commit %H' -- . \
      ':(exclude)pnpm-lock.yaml' ':(exclude)scripts/check-secrets.sh' \
      | SCAN_MODE=history perl -e "$PERL_SCAN"; then
    bad=1
  fi
fi

[ $bad -eq 0 ] && echo "check-secrets: clean" || { echo "check-secrets: FAILED"; exit 1; }
