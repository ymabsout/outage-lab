export const scenes = [
  {
    id: "disk",
    title: "One disk does two jobs",
    text: "Inside one of those servers, storage data and container images share the same 6 GB disk. It has worked for months.",
    alt: "A glass disk filled with grey blocks for images and blue blocks for storage, with a little room left",
    why: "The lab builds that disk for real: a file, formatted and mounted inside one node. The images, the pods and the storage all move onto it.",
    code: { file: "nodes/shared-disk.sh", parts: [["mount -o loop", 1], ["for dir in", 4]], mark: ["for dir in"] },
  },
  {
    id: "change",
    title: "Then someone changes one line",
    text: "The app called web gets a new image. The two containers here are drawn to scale.",
    alt: "A huge orange shipping container marked 1,136 MB has landed next to a small white one marked 71 MB",
    why: "Seven letters disappear, <code>-alpine</code>, and the image is 16 times bigger. Nothing in the update warns you.",
    code: { file: "lab.sh", parts: [["SMALL_IMAGE=", 2], ['  k -n shop set image deploy/web "web=$BIG_IMAGE"', 1]], mark: ["BIG_IMAGE=python"] },
  },
  {
    id: "limit",
    title: "The disk crosses the line",
    text: "The new image pours in. Past 85% full, Kubernetes calls it DiskPressure and starts to protect the server.",
    alt: "Orange blocks have filled the disk past a white line marked 85% full",
    why: "These two limits are the Kubernetes defaults: 10% of the disk free for the node, 15% free for images.",
    code: { file: "nodes/shared-disk.sh", parts: [['  -e "s/nodefs', 2]], mark: ["imagefs.available: 15%"] },
  },
  {
    id: "evict",
    title: "The wrong app gets thrown out",
    text: "web loses one pod. invoices loses all four, and nobody had touched it.",
    alt: "Green modules marked invoices fly out of the open server",
    why: "Here they restart on the healthy server. On a cluster with no spare room, that app is down. The lab records every pod, second by second.",
    code: { file: "lab.sh", parts: [['if .status.reason == "Evicted"', 3]], mark: ["Evicted"] },
  },
  {
    id: "heal",
    title: "All green. Nothing fixed.",
    text: "Three minutes later the unused image is deleted and the alarm stops. The server is almost empty, and the next big image will do it again.",
    alt: "The server seen from above: a green light, and nine of ten slots empty",
    why: "Kubernetes cleans up and waits for the disk to stay calm. The default wait is 5 minutes. The lab uses 30 seconds so you can watch it.",
    code: { file: "nodes/shared-disk.sh", parts: [['  -e "s/evictionPressure', 1]], mark: ["evictionPressureTransitionPeriod"] },
  },
  {
    id: "fix",
    title: "Give storage its own disk",
    text: "The data moves to a second disk, mounted in the same place. The apps don’t change at all.",
    alt: "Blue blocks arc from the first glass disk to a second one behind it",
    why: "Copy the data, unmount, mount the new disk at the same path. Three lines, with the storage stopped while they run.",
    code: { file: "nodes/separate-disk.sh", parts: [["cp -a", 3]], mark: ["mount --bind"] },
  },
  {
    id: "again",
    title: "Same update. Nobody notices.",
    text: "The big image arrives again. The disk never drops below 64% free, and no pod is evicted.",
    alt: "The server with two disks, the orange image taking little room, and every module in place",
    why: "A test runs both halves of the story, and fails if either one stops being true.",
    code: { file: "test.sh", parts: [['check "separate disk: no DiskPressure"', 2]], mark: ["nothing is evicted"] },
  },
];

export const files = [
  { file: "lab.sh", does: "The commands you type, and the recorder.", notes: [
    "<code>k()</code> names the lab’s own cluster in every call, so your current kubectl context is never used.",
    "<code>release()</code> changes the image, then takes a sample about once a second until the cluster has been calm for 20 samples.",
    "<code>sample()</code> reads the disk with <code>df</code>, the pods with <code>kubectl</code>, and writes one JSON line.",
    "<code>fix()</code> stops the storage before its data moves, then puts both apps back where they started, so the second run is a fair one.",
  ] },
  { file: "nodes/shared-disk.sh", does: "Gives one node a small disk, shared by everything.", notes: [
    "kind nodes share your computer’s disk, so none of them can fill up alone. A 6 GB ext4 file, mounted inside the node, gives Kubernetes a real disk to measure.",
    "kind also turns disk eviction off. This script puts the Kubernetes defaults back.",
  ] },
  { file: "nodes/separate-disk.sh", does: "The fix: a second disk for the storage data." },
  { file: "manifests/apps.yaml", does: "web, the app being updated, and invoices, the bystander.", notes: [
    "<code>web</code> has a PodDisruptionBudget. It doesn’t help: Kubernetes ignores it when a node runs out of disk.",
  ] },
  { file: "manifests/storage.yaml", does: "A pod that fills 3.6 GB, standing in for a storage system.", notes: [
    "Its priority is <code>system-node-critical</code>, so it is not evicted.",
  ] },
  { file: "test.sh", does: "Runs the whole story and fails if either half stops being true." },
  { file: "cluster.yaml", does: "Three nodes: one that manages, two that work." },
];
