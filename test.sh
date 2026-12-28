#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"

check() {
  if jq -se "$2" "$3" >/dev/null; then echo "ok    $1"; else echo "FAIL  $1"; exit 1; fi
}

evicted='[.[].pods[] | select(.state == "evicted")]'
start='[.[0].pods[] | select(.app == "invoices" and .small and .state == "ready")] | length == 4'

./lab.sh up
./lab.sh release
check "shared disk: every invoices pod starts on the small node" "$start" recordings/shared.jsonl
check "shared disk: the node reports DiskPressure" 'any(.[]; .pressure)' recordings/shared.jsonl
check "shared disk: pods of the updated app are evicted" "$evicted | any(.[]; .app == \"web\")" recordings/shared.jsonl
check "shared disk: pods of an app nobody touched are evicted" "$evicted | any(.[]; .app == \"invoices\")" recordings/shared.jsonl

./lab.sh fix
./lab.sh release
check "separate disk: every invoices pod starts on the small node" "$start" recordings/separate.jsonl
check "separate disk: the big image reaches the small node" 'any(.[-1].pods[]; .small and .image == "python:3.13" and .state == "ready")' recordings/separate.jsonl
check "separate disk: no DiskPressure" 'all(.[]; .pressure | not)' recordings/separate.jsonl
check "separate disk: nothing is evicted" "$evicted | length == 0" recordings/separate.jsonl
check "separate disk: every pod is ready at the end" 'all(.[-1].pods[]; .state == "ready")' recordings/separate.jsonl
