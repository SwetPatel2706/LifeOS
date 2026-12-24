#!/bin/sh
# Every browser test, in four parts side by side. Each has its own ports, database and cache.
cd "$(dirname "$0")/.." || exit 1
part() {
  E2E_WEB_PORT=$1 npx playwright test --project "$2" --output "test-results/$1" "$3" "$4"
}
part 5183 phone calendar today & a=$!
part 5184 laptop calendar today & b=$!
part 5185 phone tasks assistant & c=$!
part 5186 laptop tasks assistant & d=$!
failed=0
for pid in $a $b $c $d; do wait "$pid" || failed=1; done
exit $failed
