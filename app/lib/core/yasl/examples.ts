export interface YaslExample {
    id: string;
    name: string;
    description: string;
    code: string;
}

export const YASL_EXAMPLES: readonly YaslExample[] = [
    {
        id: "hello-world",
        name: "Hello World",
        description: "Print a simple greeting and basic math.",
        code: `let name = "Algo"
print("Hello,", name)
print("2 + 3 =", 2 + 3)`,
    },
    {
        id: "array-swap",
        name: "Array Swap",
        description: "Swap items in a small array to see animation steps.",
        code: `let x = [1, 2, 3]
x.swap(0, 1)
x.swap(1, 2)
x.swap(0, 1)`,
    },
    {
        id: "bubble-sort",
        name: "Bubble Sort",
        description: "Repeatedly swap neighbors that are out of order.",
        code: `let arr = [5, 2, 8, 1, 4]
let n = arr.length()
for (let i = 0; i < n; i++) {
    for (let j = 0; j < n - i - 1; j++) {
        if (arr[j] > arr[j + 1]) {
            arr.swap(j, j + 1)
        }
    }
}
print(arr)`,
    },
    {
        id: "selection-sort",
        name: "Selection Sort",
        description: "Find the smallest value in the unsorted part and swap it into place.",
        code: `let arr = [6, 3, 9, 1, 5]
let n = arr.length()
for (let i = 0; i < n - 1; i++) {
    let minIdx = i
    for (let j = i + 1; j < n; j++) {
        if (arr[j] < arr[minIdx]) {
            minIdx = j
        }
    }
    if (minIdx != i) {
        arr.swap(i, minIdx)
    }
}
print(arr)`,
    },
    {
        id: "insertion-sort",
        name: "Insertion Sort",
        description: "Walk left and swap each new value into its sorted spot.",
        code: `let arr = [7, 4, 2, 6, 1]
let n = arr.length()
for (let i = 1; i < n; i++) {
    let j = i
    while (j > 0 and arr[j - 1] > arr[j]) {
        arr.swap(j - 1, j)
        j--
    }
}
print(arr)`,
    },
    {
        id: "binary-search",
        name: "Binary Search",
        description: "Cut a sorted array in half until the target is found.",
        code: `let arr = [2, 5, 8, 12, 16, 23, 38]
let target = 16
let left = 0
let right = arr.length() - 1
let found = -1

while (left <= right) {
    let mid = floor((left + right) / 2)
    if (arr[mid] == target) {
        found = mid
        break
    } else if (arr[mid] < target) {
        left = mid + 1
    } else {
        right = mid - 1
    }
}
print("Found at index:", found)`,
    },
    {
        id: "quick-sort",
        name: "Quick Sort",
        description: "Partition around a pivot and sort both sides recursively.",
        code: `let arr = [9, 3, 7, 1, 5, 2]

fn partition(lo, hi) {
    let pivot = arr[hi]
    let i = lo
    for (let j = lo; j < hi; j++) {
        if (arr[j] < pivot) {
            arr.swap(i, j)
            i++
        }
    }
    arr.swap(i, hi)
    return i
}

fn quickSort(lo, hi) {
    if (lo < hi) {
        let p = partition(lo, hi)
        quickSort(lo, p - 1)
        quickSort(p + 1, hi)
    }
}

quickSort(0, arr.length() - 1)
print(arr)`,
    },
    {
        id: "merge-sort",
        name: "Merge Sort",
        description: "Split the array into halves and merge them back in sorted order.",
        code: `let arr = [8, 3, 5, 2, 7, 1]

fn merge(lo, mid, hi) {
    let left = arr.slice(lo, mid + 1)
    let right = arr.slice(mid + 1, hi + 1)
    let i = 0
    let j = 0
    let k = lo
    while (i < left.length() and j < right.length()) {
        if (left[i] <= right[j]) {
            arr[k] = left[i]
            i++
        } else {
            arr[k] = right[j]
            j++
        }
        k++
    }
    while (i < left.length()) {
        arr[k] = left[i]
        i++
        k++
    }
    while (j < right.length()) {
        arr[k] = right[j]
        j++
        k++
    }
}

fn mergeSort(lo, hi) {
    if (lo >= hi) return
    let mid = floor((lo + hi) / 2)
    mergeSort(lo, mid)
    mergeSort(mid + 1, hi)
    merge(lo, mid, hi)
}

mergeSort(0, arr.length() - 1)
print(arr)`,
    },
    {
        id: "bfs",
        name: "BFS (Graph)",
        description: "Visit graph nodes level by level using Graph and a queue array.",
        code: `let g = Graph("A")
g.attach("A", ["B", "C"], [4, 2])
g.attach("B", ["D"], [5])
g.attach("C", ["D", "E"], [1, 7])

let visited = []
let queue = ["A"]
visited.push("A")

while (queue.length() > 0) {
    let node = queue.remove(0)
    print("Visit:", node)
    let neighbors = g.getNeighbors(node)
    for (let i = 0; i < neighbors.length(); i++) {
        let next = neighbors[i]
        if (visited.indexOf(next) == -1) {
            g.traverse(node, next, "visit")
            visited.push(next)
            queue.push(next)
        }
    }
}`,
    },
    {
        id: "dfs",
        name: "DFS (Graph)",
        description: "Explore each branch of a directed graph as far as possible before backtracking.",
        code: `let g = Graph("A", false)
g.attach("A", ["B", "C"])
g.attach("B", ["D", "E"])
g.attach("C", ["F"])

let visited = []

fn dfs(node) {
    visited.push(node)
    print("Visit:", node)
    let neighbors = g.getNeighbors(node)
    for (let i = 0; i < neighbors.length(); i++) {
        let next = neighbors[i]
        if (visited.indexOf(next) == -1) {
            g.traverse(node, next, "dfs")
            dfs(next)
        }
    }
}

dfs("A")`,
    },
    {
        id: "tree-traversal",
        name: "Tree Traversal",
        description: "Build a tree with its root on top and walk from parent to child.",
        code: `let t = Tree("R")
t.attach("R", ["A", "B"])
t.attach("A", ["C", "D"])
t.attach("B", ["E"])

fn walk(node) {
    print("Visit:", node)
    let children = t.getChildren(node)
    for (let i = 0; i < children.length(); i++) {
        let child = children[i]
        t.traverse(node, child, "down")
        walk(child)
    }
}

walk(t.getRoot())`,
    },
];
