#!/bin/bash
set -euo pipefail

mountpoint -q /disks/storage && exit 0

mkdir -p /disks/storage
truncate -s "$DISK_SIZE" /var/storage.img
mkfs.ext4 -q -m 0 /var/storage.img
mount -o loop /var/storage.img /disks/storage

cp -a /disks/shared/storage/. /disks/storage/
umount /var/lib/storage
mount --bind /disks/storage /var/lib/storage
rm -rf /disks/shared/storage/*
