#!/bin/bash
set -euo pipefail

mountpoint -q /disks/shared && exit 0

systemctl stop kubelet
crictl ps -q | xargs -r crictl --timeout 30s stop -t 1 >/dev/null
crictl pods -q | xargs -r crictl --timeout 30s stopp >/dev/null
systemctl stop containerd

mkdir -p /disks/shared /var/lib/storage
truncate -s "$DISK_SIZE" /var/shared.img
mkfs.ext4 -q -m 0 /var/shared.img
mount -o loop /var/shared.img /disks/shared

for dir in containerd kubelet storage; do
  cp -a "/var/lib/$dir" /disks/shared/
  mount --bind "/disks/shared/$dir" "/var/lib/$dir"
done

sed -i \
  -e "s/nodefs.available: .*/nodefs.available: 10%/" \
  -e "s/imagefs.available: .*/imagefs.available: 15%/" \
  -e "s/imageGCHighThresholdPercent: .*/imageGCHighThresholdPercent: 85\nimageGCLowThresholdPercent: 80/" \
  -e "s/evictionPressureTransitionPeriod: .*/evictionPressureTransitionPeriod: 30s/" \
  /var/lib/kubelet/config.yaml

systemctl start containerd kubelet
