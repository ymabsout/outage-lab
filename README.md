# outage-lab

Reproduce a real kind of Kubernetes outage on your laptop, see why it happens, and prove the fix.

Most Kubernetes demos show a cluster that works. This one breaks on purpose. It is for anyone who runs clusters, or is learning to, and wants to have seen the failure once before it happens at 3 a.m.

## The outage: one disk for two jobs

A node keeps its storage data and its container images on the same disk. For months nothing happens. Then somebody changes one line, `python:3.13-alpine` to `python:3.13`, and the new image fills the disk.

Kubernetes protects the node by evicting pods. In the recorded run it evicts every replica of `invoices`, **an app that nobody updated**.

The update gets the blame. The cause is the disk layout: once storage has a disk of its own, the same update goes through and no pod is evicted.

## Run it

You need Docker with about 15 GB free, [kind](https://kind.sigs.k8s.io), kubectl and jq. Tested with kind 0.31 (Kubernetes 1.35).

```sh
./lab.sh up        # three nodes, one of them with a small 6 GB disk
./lab.sh release   # update the app: the outage
./lab.sh fix       # give storage its own disk
./lab.sh release   # the same update: nothing breaks
./lab.sh down      # delete everything
```

`./lab.sh status` shows the pods and disks at any time. `./test.sh` runs the whole story and fails if either half stops being true.

## What happens, second by second

From the run saved in `recordings/`:

| Time | Shared disk |
| --- | --- |
| 0 s | 29% free. The update starts and the node pulls the big image. |
| 45 s | The disk is past the limit. The node reports `DiskPressure`. |
| 56 s | First eviction: a `web` pod. |
| 62 to 72 s | All four `invoices` pods are evicted, one after the other. |
| about 3 min | Nothing uses the big image on this node any more, so the kubelet deletes it. |
| 219 s | `DiskPressure` is gone. The node looks healthy, and the cause is still there. |

With a separate disk, the same update leaves the disk at least 64% free and no pod is evicted.

## How to recognise it on a real cluster

1. Many pods are `Evicted` at once, from apps that have nothing in common except the node.
2. `kubectl describe node <node>` shows `DiskPressure`, or recent events about it.
3. `df -h` on the node: are `/var/lib/containerd`, `/var/lib/kubelet` and your storage path on the same filesystem?

If the answer to 3 is yes, rolling back the update only buys time. The next big image does the same thing.

## How the code works

| File | Role |
| --- | --- |
| `lab.sh` | The five commands above. `release` also records the cluster about once a second. |
| `cluster.yaml` | The kind cluster: a control plane and two workers. |
| `nodes/shared-disk.sh` | Builds a real 6 GB ext4 disk inside one node and moves images, pods and storage onto it. |
| `nodes/separate-disk.sh` | The fix: a second disk, with the storage data moved to it. |
| `manifests/` | `storage` fills 3.6 GB, `web` is the app being updated, `invoices` is the bystander. |
| `test.sh` | Checks both runs from their recordings. |
| `recordings/` | One JSON line per sample: free space, pressure, and the state of every pod. |

The `site/` folder is a web page that shows the same story in 3D, next to the lines of code that cause it. `node site/build.mjs` builds it into `site/dist`, and `node site/serve.mjs` serves it on http://localhost:4198.

More detail on the choices is in [NOTES.md](NOTES.md).

## Safety

The lab never uses your current kubectl context. It writes its own `.kubeconfig` in this folder and names its own context in every command, so it cannot touch another cluster.
