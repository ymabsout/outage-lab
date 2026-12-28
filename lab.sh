#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"

CLUSTER=outage-lab
NODE=$CLUSTER-worker2
DISK_SIZE=6G
SMALL_IMAGE=python:3.13-alpine
BIG_IMAGE=python:3.13
MAX_SECONDS=${MAX_SECONDS:-360}
CALM_SECONDS=${CALM_SECONDS:-20}

export KUBECONFIG=$PWD/.kubeconfig

k() { kubectl --kubeconfig "$KUBECONFIG" --context "kind-$CLUSTER" "$@"; }

on_node() { docker exec -i -e "DISK_SIZE=$DISK_SIZE" "$NODE" bash -s < "nodes/$1"; }

need() {
  for tool in docker kind kubectl jq; do
    command -v "$tool" >/dev/null || { echo "Missing: $tool" >&2; exit 1; }
  done
}

ready() {
  k -n storage rollout status deploy/storage --timeout=120s
  k -n shop rollout status deploy/web --timeout=120s
  k -n billing rollout status deploy/invoices --timeout=120s
}

layout() {
  if docker exec "$NODE" mountpoint -q /disks/storage; then echo separate; else echo shared; fi
}

up() {
  need
  kind get clusters 2>/dev/null | grep -qx "$CLUSTER" ||
    kind create cluster --config cluster.yaml --kubeconfig "$KUBECONFIG" --wait 90s
  on_node shared-disk.sh
  k wait node --all --for=condition=Ready --timeout=60s
  k apply -f manifests/storage.yaml
  k -n storage rollout status deploy/storage --timeout=120s
  k apply -f manifests/apps.yaml
  ready
}

sample() {
  local disk
  disk=$(docker exec "$NODE" sh -c 'df -m /disks/shared | tail -1; du -sm /var/lib/storage; df -m /var/lib/storage | tail -1')
  k get nodes,pods -A -o json | jq -c --argjson t "$1" --arg disk "$disk" --arg node "$NODE" '
    ($disk | split("\n") | map([splits("\\s+")])) as $d |
    {
      t: $t,
      disk: {total: ($d[0][1] | tonumber), free: ($d[0][3] | tonumber)},
      storage: {used: ($d[1][0] | tonumber), total: ($d[2][1] | tonumber), free: ($d[2][3] | tonumber)},
      pressure: (.items | any(.kind == "Node" and .metadata.name == $node and
        any(.status.conditions[]; .type == "DiskPressure" and .status == "True"))),
      pods: [.items[] | select(.kind == "Pod" and (.metadata.namespace | IN("shop", "billing", "storage"))) | {
        id: .metadata.name,
        app: .metadata.labels.app,
        image: .spec.containers[0].image,
        small: (.spec.nodeName == $node),
        state: (
          if .status.reason == "Evicted" then "evicted"
          elif .status.phase == "Failed" then "failed"
          elif .metadata.deletionTimestamp then "stopping"
          elif any(.status.conditions[]?; .type == "Ready" and .status == "True") then "ready"
          else "starting" end)
      }]
    }'
}

rolled_out() {
  k -n shop get deploy web -o json | jq -e '
    .status.observedGeneration == .metadata.generation and
    .status.updatedReplicas == .spec.replicas and
    .status.readyReplicas == .spec.replicas and
    .status.replicas == .spec.replicas' >/dev/null
}

release() {
  local file line start now calm=0
  file=recordings/$(layout).jsonl
  mkdir -p recordings
  sample 0 > "$file"
  start=$SECONDS
  k -n shop set image deploy/web "web=$BIG_IMAGE"
  while now=$((SECONDS - start)); [ "$now" -lt "$MAX_SECONDS" ] && [ "$calm" -lt "$CALM_SECONDS" ]; do
    line=$(sample "$now")
    echo "$line" >> "$file"
    echo "$line" | jq -r '"\(.t)s  free \(100 * .disk.free / .disk.total | floor)%  pressure \(.pressure)  evicted \([.pods[] | select(.state == "evicted")] | length)  web ready \([.pods[] | select(.app == "web" and .state == "ready")] | length)"'
    if rolled_out && [ "$(echo "$line" | jq .pressure)" = false ]; then calm=$((calm + 1)); else calm=0; fi
    sleep 1
  done
  echo "Saved $file"
}

fix() {
  k -n shop set image deploy/web "web=$SMALL_IMAGE"
  k -n storage scale deploy/storage --replicas=0
  k -n storage wait pod -l app=storage --for=delete --timeout=60s
  on_node separate-disk.sh
  k wait node "$NODE" --for=condition=DiskPressure=False --timeout=120s
  k -n storage scale deploy/storage --replicas=1
  k -n billing rollout restart deploy/invoices
  ready
  k delete pods -A --field-selector=status.phase=Failed
  docker exec "$NODE" crictl rmi --prune >/dev/null
}

status() {
  k get nodes -o custom-columns='NODE:.metadata.name,DISK_PRESSURE:.status.conditions[?(@.type=="DiskPressure")].status'
  k get pods -A -o wide | grep -E '^(NAMESPACE|shop|billing|storage)'
  docker exec "$NODE" df -h /disks/shared /var/lib/storage
}

down() { kind delete cluster --name "$CLUSTER" --kubeconfig "$KUBECONFIG"; }

case "${1:-}" in
  up | release | fix | status | down) "$1" ;;
  *) echo "Usage: ./lab.sh up | release | fix | status | down" >&2; exit 1 ;;
esac
