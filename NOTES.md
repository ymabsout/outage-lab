# Notes

- **Why a loop device.** kind nodes share the disk of the Docker host, so no node can fill up alone. A 6 GB ext4 file mounted inside one node gives the kubelet a real filesystem to measure.
- **Why the kubelet settings change.** kind turns disk eviction off. The lab puts back the Kubernetes defaults on that node: 10% free for the node, 15% for images, image clean-up from 85% used.
- **One value is shorter than the default.** `evictionPressureTransitionPeriod` is 30 s instead of 5 min, so the end of the outage fits in a few minutes.
- **The storage pod is never evicted.** It has the `system-node-critical` priority, as storage systems usually do. Its data is on the node, so evicting it would free nothing.
- **The disruption budget does not help.** `web` has a PodDisruptionBudget. The kubelet ignores it when a node is short of disk.
- **The order of evictions varies** between runs, and so does the number. The tests check that both apps are hit, not how many pods.
- **Simplified:** `storage` is one pod with one large file, standing in for a replicated storage system.
