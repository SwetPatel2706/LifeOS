#!/bin/sh
# Every browser test, in four parts side by side. Each has its own ports, database and cache.
cd "$(dirname "$0")/.." || exit 1
part() {
  port=$1 size=$2
  shift 2
  E2E_WEB_PORT=$port npx playwright test --project "$size" --output "test-results/$port" "$@"
}
part 5183 phone calendar today reminders & a=$!
part 5184 laptop calendar today reminders & b=$!
part 5185 phone tasks assistant polish demo & c=$!
part 5186 laptop tasks assistant polish demo & d=$!
failed=0
for pid in $a $b $c $d; do wait "$pid" || failed=1; done
exit $failed
