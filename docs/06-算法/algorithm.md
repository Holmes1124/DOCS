# 数据结构及算法

参考：https://juejin.cn/post/7094056264283471908
算法是解决问题的步骤，数据结构是把数据组织起来的方式。分析复杂度，是看**输入规模变大时，耗时和额外内存怎么涨**。

大 O 表示增长趋势，关心最坏情况下的量级。系数、常数、低阶项都可以丢掉：

- `3n + 10` → `O(n)`
- `n² + n` → `O(n²)`
- 两段代码先后执行，取更大的那个
- 循环套循环，次数相乘

## 如何分析时间复杂度?

看一段代码里，最耗时的那一步，跟着输入规模 `n` 执行了多少次。

### O(1)

耗时和 `n` 无关。无论数组多长，取下标、改一个变量，次数都差不多。

```js
function first(arr) {
  return arr[0]; // 一次访问
}
```

`Map.get`、`push`、交换两个变量，也是常数时间。

### O(n)

跟着 `n` 走一遍。数组越长，循环次数越多。

```js
function sum(arr) {
  let total = 0;
  for (let i = 0; i < arr.length; i++) {
    total += arr[i]; // 循环 n 次
  }
  return total;
}
```

`includes`、`indexOf`、`filter`、线性查找都是 `O(n)`。

### O(log n)

每次把问题规模砍掉一半。`n` 翻倍，只多做一步。常见于二分查找。

```js
function binarySearch(arr, target) {
  let left = 0;
  let right = arr.length - 1;

  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    if (arr[mid] === target) return mid;
    if (arr[mid] < target)
      left = mid + 1; // 丢掉左半边
    else right = mid - 1; // 丢掉右半边
  }

  return -1;
}
```

长度 1000 大约查 10 次，长度 100 万大约查 20 次。前提是数组已经有序。

### O(n log n)

做 `n` 次，每次再花 `log n`。常见于比较排序。

```js
const arr = [3, 1, 2];
arr.sort((a, b) => a - b); // V8 里平均按 O(n log n) 看
```

归并排序：每一层都要扫完整数组（`n`），一共 `log n` 层，总时间 `O(n log n)`。

### O(n²)

两层循环，外层走一遍，内层再走一遍。`n` 翻倍，耗时大约变成 4 倍。

```js
function hasDuplicate(arr) {
  for (let i = 0; i < arr.length; i++) {
    for (let j = i + 1; j < arr.length; j++) {
      if (arr[i] === arr[j]) return true;
    }
  }
  return false;
}
```

冒泡排序、两两比较，都是这个量级。同样判断是否有重复，用 `Set` 可以做到 `O(n)`：

```js
function hasDuplicateFast(arr) {
  const seen = new Set();
  for (const item of arr) {
    if (seen.has(item)) return true;
    seen.add(item);
  }
  return false;
}
```

增长快慢：

`O(1) < O(log n) < O(n) < O(n log n) < O(n²)`

| 复杂度       | 直观理解           | 典型场景       |
| ------------ | ------------------ | -------------- |
| `O(1)`       | 一步搞定           | 按下标取值     |
| `O(log n)`   | 每次砍一半         | 二分查找       |
| `O(n)`       | 扫一遍             | 线性查找、求和 |
| `O(n log n)` | 扫一遍，每次再砍半 | 高效排序       |
| `O(n²)`      | 两两都要看         | 双重循环       |

## 如何分析空间复杂度

看算法**额外占用**的内存，随 `n` 怎么涨。输入本身一般不算进去，算的是新数组、哈希表、递归栈这些开销。

### O(1)

只用几个变量，不随 `n` 变大。

```js
function max(arr) {
  let m = arr[0];
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] > m) m = arr[i];
  }
  return m; // 额外只用了 m、i
}
```

### O(n)

新建一份和输入差不多大的数据。

```js
function copyAndDouble(arr) {
  return arr.map((n) => n * 2); // 新数组长度是 n
}
```

递归也占空间。每次调用都会压一层栈，最深调用多少层，空间就是多少。

```js
function factorial(n) {
  if (n <= 1) return 1;
  return n * factorial(n - 1); // 最深 n 层，空间 O(n)
}
```

斐波那契如果每次拆成两个递归、又不缓存，时间是指数级；空间仍看最深那一层，是 `O(n)`。

时间和空间经常要互换：多开一个 `Set`，能把查找从 `O(n)` 降到 `O(1)`，空间从 `O(1)` 升到 `O(n)`。

## 数据结构

选数据结构，先问两件事：数据怎么存，增删改查各花多少时间。

### 数组

连续存放。按下标取值很快，中间插入、删除要挪动后面的元素。

```js
const list = ["a", "b", "c"];

list[1]; // "b"          读：O(1)
list.push("d"); //       尾部加：O(1)
list.pop(); //           尾部删：O(1)
list.unshift("x"); //    头部加：O(n)，后面元素整体后移
list.shift(); //         头部删：O(n)
list.splice(1, 0, "y"); // 中间插入：O(n)
```

JS 数组还可以当栈（`push` / `pop`）用。当队列时，头部出队用 `shift` 会变成 `O(n)`，数据量大时改用下面的队列结构。

### 链表

每个节点存「值 + 下一个节点的地址」。插入、删除只要改指针，不用整体挪动；按位置找第 k 个，要从头走，是 `O(n)`。

```js
class Node {
  constructor(value) {
    this.value = value;
    this.next = null;
  }
}

class LinkedList {
  constructor() {
    this.head = null;
  }

  // 头部插入：O(1)
  prepend(value) {
    const node = new Node(value);
    node.next = this.head;
    this.head = node;
  }

  // 按值查找：O(n)
  find(value) {
    let cur = this.head;
    while (cur) {
      if (cur.value === value) return cur;
      cur = cur.next;
    }
    return null;
  }
}
```

数组适合随机访问，链表适合频繁在已知位置插入、删除。

### 栈

后进先出。最后放进去的，最先拿出来。函数调用、括号匹配、撤销操作都是栈。

```js
const stack = [];

stack.push(1); // 入栈
stack.push(2);
stack.pop(); // 2，出栈
stack[stack.length - 1]; // 1，看栈顶
```

用栈检查括号是否配对：

```js
function isValid(s) {
  const stack = [];
  const pair = { ")": "(", "]": "[", "}": "{" };

  for (const ch of s) {
    if (ch === "(" || ch === "[" || ch === "{") {
      stack.push(ch);
    } else if (stack.pop() !== pair[ch]) {
      return false;
    }
  }

  return stack.length === 0;
}
```

入栈、出栈都是 `O(1)`。

### 队列

先进先出。先来的先处理。任务排队、广度优先遍历都用队列。

```js
class Queue {
  constructor() {
    this.items = [];
    this.head = 0; // 用下标记队头，避免 shift 造成 O(n)
  }

  enqueue(value) {
    this.items.push(value); // 队尾入队，O(1)
  }

  dequeue() {
    if (this.head >= this.items.length) return undefined;
    const value = this.items[this.head];
    this.head++;
    return value; // 队头出队，O(1)
  }

  get size() {
    return this.items.length - this.head;
  }
}
```

### 哈希表

用键直接定位值。JS 里对应 `Object`、`Map`、`Set`。

```js
const user = new Map();
user.set("id", 1); // 写：平均 O(1)
user.get("id"); // 1，读：平均 O(1)
user.has("id"); // true
user.delete("id");

const seen = new Set([1, 2, 3]);
seen.has(2); // true，判断存在：平均 O(1)
```

哈希表不保证顺序（`Map` 会记住插入顺序）。适合做缓存、去重、计数。冲突很多时会退化，日常按平均 `O(1)` 理解即可。

### 树

节点有父子关系。最常见的是二叉树：每个节点最多两个孩子。

```js
class TreeNode {
  constructor(value) {
    this.value = value;
    this.left = null;
    this.right = null;
  }
}

// 深度优先：先根，再左，再右
function preorder(node, result = []) {
  if (!node) return result;
  result.push(node.value);
  preorder(node.left, result);
  preorder(node.right, result);
  return result;
}

// 广度优先：一层一层走，借助队列
function levelOrder(root) {
  if (!root) return [];
  const result = [];
  const queue = [root];

  while (queue.length) {
    const node = queue.shift();
    result.push(node.value);
    if (node.left) queue.push(node.left);
    if (node.right) queue.push(node.right);
  }

  return result;
}
```

二叉搜索树规定：左子树都比根小，右子树都比根大。树平衡时，查找、插入、删除是 `O(log n)`；退化成一条链时，会变成 `O(n)`。

### 堆

一种特殊的完全二叉树。小顶堆里，每个节点都不大于它的孩子，堆顶就是最小值。用来做优先队列：每次取出当前最小（或最大）的那个。

```js
// 用数组存堆：下标 i 的左孩子是 2i+1，右孩子是 2i+2
class MinHeap {
  constructor() {
    this.data = [];
  }

  push(value) {
    this.data.push(value);
    this.bubbleUp(this.data.length - 1);
  }

  pop() {
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length) {
      this.data[0] = last;
      this.bubbleDown(0);
    }
    return top;
  }

  bubbleUp(i) {
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (this.data[parent] <= this.data[i]) break;
      [this.data[parent], this.data[i]] = [this.data[i], this.data[parent]];
      i = parent;
    }
  }

  bubbleDown(i) {
    const n = this.data.length;
    while (true) {
      let smallest = i;
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      if (left < n && this.data[left] < this.data[smallest]) smallest = left;
      if (right < n && this.data[right] < this.data[smallest]) smallest = right;
      if (smallest === i) break;
      [this.data[i], this.data[smallest]] = [this.data[smallest], this.data[i]];
      i = smallest;
    }
  }
}
```

`push`、`pop` 都是 `O(log n)`，看堆顶是 `O(1)`。求「第 k 大」「合并多个有序链表」常用堆。

### 图

点和边组成。可以有方向，也可以无方向。社交关系、路线、依赖关系都能画成图。

```js
// 邻接表：每个点记录自己连到哪些点
const graph = {
  A: ["B", "C"],
  B: ["D"],
  C: ["D"],
  D: [],
};

function bfs(graph, start) {
  const visited = new Set([start]);
  const queue = [start];
  const order = [];

  while (queue.length) {
    const node = queue.shift();
    order.push(node);
    for (const next of graph[node]) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return order; // ["A", "B", "C", "D"]
}

function dfs(graph, node, visited = new Set(), order = []) {
  visited.add(node);
  order.push(node);
  for (const next of graph[node]) {
    if (!visited.has(next)) dfs(graph, next, visited, order);
  }
  return order;
}
```

`visited` 用来避免走回头路、陷入环。BFS 用队列，适合找最短路径（无权图）；DFS 用递归或栈，适合走到底、检测环。

### 怎么选

| 结构   | 擅长                 | 弱项                     |
| ------ | -------------------- | ------------------------ |
| 数组   | 按下标随机访问       | 中间插入、删除           |
| 链表   | 已知位置上插入、删除 | 按下标查找               |
| 栈     | 后进先出、回溯       | 只能动一端               |
| 队列   | 先进先出、按层处理   | 只能两端进出             |
| 哈希表 | 按键快速查找、去重   | 不擅长范围查询、有序遍历 |
| 树     | 分层、有序、表达层级 | 实现和平衡维护更复杂     |
| 堆     | 反复取最大 / 最小    | 不适合任意查找           |
| 图     | 关系、路径、依赖     | 遍历时要处理环和访问标记 |

## 算法

算法是在数据结构上动手的策略：怎么找、怎么排、怎么把大问题拆小。选策略前先看题目要什么——最快找到、最少步数、所有方案，还是最优值。

### 排序

把一组数据按大小排好。排好之后，二分查找、去重、找第 k 大都能更快。

| 算法      | 平均时间     | 额外空间   | 思路                         |
| --------- | ------------ | ---------- | ---------------------------- |
| 冒泡排序  | `O(n²)`      | `O(1)`     | 相邻比较，大的往后冒         |
| 选择排序  | `O(n²)`      | `O(1)`     | 每轮选出最小的放到前面       |
| 插入排序  | `O(n²)`      | `O(1)`     | 把新元素插进已经排好的前缀   |
| 归并排序  | `O(n log n)` | `O(n)`     | 先拆成两半，再合并两个有序段 |
| 快速排序  | `O(n log n)` | `O(log n)` | 选基准，小的放左、大的放右   |
| JS `sort` | `O(n log n)` | 实现相关   | 引擎自己选算法               |

```js
// 归并：分治，稳定，适合链表和需要稳定排序的场景
function mergeSort(arr) {
  if (arr.length <= 1) return arr;
  const mid = Math.floor(arr.length / 2);
  const left = mergeSort(arr.slice(0, mid));
  const right = mergeSort(arr.slice(mid));
  return merge(left, right);
}

function merge(left, right) {
  const result = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] <= right[j]) result.push(left[i++]);
    else result.push(right[j++]);
  }
  return result.concat(left.slice(i), right.slice(j));
}

// 快排：原地分区
function quickSort(arr, left = 0, right = arr.length - 1) {
  if (left >= right) return arr;
  const pivot = partition(arr, left, right);
  quickSort(arr, left, pivot - 1);
  quickSort(arr, pivot + 1, right);
  return arr;
}

function partition(arr, left, right) {
  const pivot = arr[right];
  let i = left;
  for (let j = left; j < right; j++) {
    if (arr[j] < pivot) {
      [arr[i], arr[j]] = [arr[j], arr[i]];
      i++;
    }
  }
  [arr[i], arr[right]] = [arr[right], arr[i]];
  return i;
}
```

日常用 `arr.sort((a, b) => a - b)`。数字排序要写比较函数，默认按字符串排，`[10, 2, 1]` 会变成 `[1, 10, 2]`。

### 二分查找

数组有序时，每次丢掉一半，时间 `O(log n)`。循环不变量是：答案一定还在 `[left, right]` 里。

```js
function binarySearch(arr, target) {
  let left = 0;
  let right = arr.length - 1;

  while (left <= right) {
    const mid = Math.floor(left + (right - left) / 2);
    if (arr[mid] === target) return mid;
    if (arr[mid] < target) left = mid + 1;
    else right = mid - 1;
  }

  return -1;
}

// 找第一个大于等于 target 的位置（下界）
function lowerBound(arr, target) {
  let left = 0;
  let right = arr.length;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (arr[mid] < target) left = mid + 1;
    else right = mid;
  }
  return left;
}
```

有序、单调，就可以想二分：最小速度、最少容量、第一个满足条件的值。

### 双指针

两个下标一起走，把本来要双重循环的事变成扫一遍。常见三种：

- 左右夹逼：有序数组两数之和
- 快慢指针：链表找中点、判断环
- 同向指针：去掉重复、原地覆盖

```js
// 有序数组，找两数之和等于 target
function twoSum(arr, target) {
  let left = 0;
  let right = arr.length - 1;
  while (left < right) {
    const sum = arr[left] + arr[right];
    if (sum === target) return [left, right];
    if (sum < target) left++;
    else right--;
  }
  return [];
}

// 快慢指针：链表是否有环
function hasCycle(head) {
  let slow = head;
  let fast = head;
  while (fast && fast.next) {
    slow = slow.next;
    fast = fast.next.next;
    if (slow === fast) return true;
  }
  return false;
}
```

### 滑动窗口

处理连续子数组 / 子串。窗口右端扩张，条件不满足时左端收缩，每个元素大约进出窗口一次，时间 `O(n)`。

```js
// 和大于等于 target 的最短子数组长度
function minSubArrayLen(target, nums) {
  let left = 0;
  let sum = 0;
  let minLen = Infinity;

  for (let right = 0; right < nums.length; right++) {
    sum += nums[right];
    while (sum >= target) {
      minLen = Math.min(minLen, right - left + 1);
      sum -= nums[left];
      left++;
    }
  }

  return minLen === Infinity ? 0 : minLen;
}

// 无重复字符的最长子串
function lengthOfLongestSubstring(s) {
  const seen = new Map();
  let left = 0;
  let maxLen = 0;

  for (let right = 0; right < s.length; right++) {
    const ch = s[right];
    if (seen.has(ch) && seen.get(ch) >= left) {
      left = seen.get(ch) + 1;
    }
    seen.set(ch, right);
    maxLen = Math.max(maxLen, right - left + 1);
  }

  return maxLen;
}
```

题目里出现「连续」「最长 / 最短子串」，优先想滑动窗口。

### 递归与分治

递归：函数调用自己，先写清楚结束条件，再把问题缩小一号。

分治：把大问题拆成同类小问题，各自求解，再合并。归并排序、二分、快排都是分治。

```js
function factorial(n) {
  if (n <= 1) return 1; // 结束条件
  return n * factorial(n - 1); // 规模变成 n-1
}

// 分治：求数组最大值
function maxInRange(arr, left, right) {
  if (left === right) return arr[left];
  const mid = Math.floor((left + right) / 2);
  return Math.max(maxInRange(arr, left, mid), maxInRange(arr, mid + 1, right));
}
```

递归深度等于调用栈深度，过深会栈溢出。能改成循环就改成循环。

### 回溯

回溯就是「一个一个试，试完退回来，再试别的」。像走迷宫：选一条路往前走，走到头了就退回上一个路口，换另一条路，直到所有路都走过。

比如要列出 `[1, 2, 3]` 的所有排列，就是依次填 3 个空位，每个空位从还没用过的数字里挑一个：

```text
开始 []
├─ 选 1 → [1]
│   ├─ 选 2 → [1,2] → 选 3 → [1,2,3] ✅ 记下来
│   └─ 选 3 → [1,3] → 选 2 → [1,3,2] ✅ 记下来
├─ 选 2 → [2] → ... 得到 [2,1,3]、[2,3,1]
└─ 选 3 → [3] → ... 得到 [3,1,2]、[3,2,1]
```

记下 `[1,2,3]` 后，先把 `3` 拿掉，再把 `2` 拿掉，回到 `[1]`，这时才能改选 `3`。这个「拿掉」就是撤销，也就是「回溯」。

所以代码里每次尝试都是固定的三步：

1. **做选择**：把数字放进当前结果，标记为已用。
2. **递归**：继续填下一个空位。
3. **撤销选择**：把数字拿出来，取消标记，好让下一轮换别的数字。

题目要求「列出所有方案」时（排列、组合、棋盘上摆棋子），常用回溯。

```js
function permute(nums) {
  const result = [];
  const path = [];
  const used = Array(nums.length).fill(false);

  function backtrack() {
    if (path.length === nums.length) {
      result.push([...path]);
      return;
    }
    for (let i = 0; i < nums.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      path.push(nums[i]);
      backtrack();
      path.pop(); // 撤销
      used[i] = false;
    }
  }

  backtrack();
  return result;
}
```

回溯要把各种可能都试一遍，数据稍大就会很慢（指数级甚至阶乘级）。优化办法叫「剪枝」：走到一半发现这条路肯定不行，就别往下试了，直接退回。

### 搜索：BFS 和 DFS

图和树的遍历已经写过。当作算法策略时：

- **BFS**：一层一层扩，队列实现。无权图最短路径、最少步数。
- **DFS**：一条路走到底，递归或栈。连通块、路径是否存在、拓扑前的环检测。

```js
// 网格里从 (0,0) 到右下角的最短步数，1 可走，0 障碍
function shortestPath(grid) {
  const rows = grid.length;
  const cols = grid[0].length;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const queue = [[0, 0, 0]];
  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  visited[0][0] = true;

  while (queue.length) {
    const [r, c, dist] = queue.shift();
    if (r === rows - 1 && c === cols - 1) return dist;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (
        nr >= 0 &&
        nr < rows &&
        nc >= 0 &&
        nc < cols &&
        grid[nr][nc] === 1 &&
        !visited[nr][nc]
      ) {
        visited[nr][nc] = true;
        queue.push([nr, nc, dist + 1]);
      }
    }
  }

  return -1;
}
```

最少步数用 BFS。只要任意一条路、或者要穷尽所有路，用 DFS。

### 贪心算法

每一步只拿眼前最好的选择，希望拼出全局最优。实现简单，但只有问题满足「局部最优能推出全局最优」时才对。

适合贪心的信号：

- 可以按某个规则排序后再扫一遍
- 每次只关心当前区间、当前最远能到哪
- 硬币面额是倍数关系时，找零可以每次拿最大面额

经典例子：跳跃游戏。每次跳最远能覆盖到的位置。

```js
function canJump(nums) {
  let farthest = 0;
  for (let i = 0; i < nums.length; i++) {
    if (i > farthest) return false; // 到不了 i
    farthest = Math.max(farthest, i + nums[i]);
  }
  return true;
}
```

区间问题也常用贪心。按结束时间排序，能接就接，活动安排数量最大：

```js
function maxMeetings(intervals) {
  intervals.sort((a, b) => a[1] - b[1]); // 结束早的优先
  let count = 0;
  let end = -Infinity;

  for (const [start, finish] of intervals) {
    if (start >= end) {
      count++;
      end = finish;
    }
  }

  return count;
}
```

反例：硬币 `[1, 3, 4]`，凑 6。贪心先拿 4，剩下 1+1，共 3 枚；最优是 3+3，共 2 枚。这种情况要用动态规划。

判断能不能贪心：先写暴力或 DP 对照小数据，再看贪心是否总对。

### 动态规划

把大问题拆成重叠的子问题，子问题的答案存起来，避免重复算。适合「求最优值 / 方案数」，而且当前选择会影响后面。

做题顺序：

1. 定义状态：`dp[i]` 表示什么
2. 写转移：`dp[i]` 怎么从更小的状态推出来
3. 定初始值
4. 定遍历顺序，保证用到的状态已经算过

爬楼梯：每次 1 阶或 2 阶，到第 `n` 阶有几种走法。最后一步要么从 `n-1` 迈 1 阶，要么从 `n-2` 迈 2 阶。

```js
function climbStairs(n) {
  if (n <= 2) return n;
  const dp = Array(n + 1).fill(0);
  dp[1] = 1;
  dp[2] = 2;
  for (let i = 3; i <= n; i++) {
    dp[i] = dp[i - 1] + dp[i - 2];
  }
  return dp[n];
}

// 只依赖前两项，可以压成两个变量，空间 O(1)
function climbStairsFast(n) {
  if (n <= 2) return n;
  let a = 1;
  let b = 2;
  for (let i = 3; i <= n; i++) {
    const c = a + b;
    a = b;
    b = c;
  }
  return b;
}
```

零钱兑换：凑成 `amount` 的最少硬币数。`dp[x]` 表示凑成金额 `x` 的最少枚数。

```js
function coinChange(coins, amount) {
  const dp = Array(amount + 1).fill(Infinity);
  dp[0] = 0;

  for (let x = 1; x <= amount; x++) {
    for (const coin of coins) {
      if (x >= coin) {
        dp[x] = Math.min(dp[x], dp[x - coin] + 1);
      }
    }
  }

  return dp[amount] === Infinity ? -1 : dp[amount];
}
```

0-1 背包：每件物品只能拿一次。`dp[j]` 表示容量为 `j` 时的最大价值。内层容量倒序，避免同一件被用两次。

```js
function knapsack(weights, values, capacity) {
  const dp = Array(capacity + 1).fill(0);

  for (let i = 0; i < weights.length; i++) {
    for (let j = capacity; j >= weights[i]; j--) {
      dp[j] = Math.max(dp[j], dp[j - weights[i]] + values[i]);
    }
  }

  return dp[capacity];
}
```

和贪心的差别：DP 会保留多个候选子问题的答案再比较；贪心每步只留一个选择。子问题互相重叠、又要最优，用 DP。

### 哈希

用 `Map` / `Set` 换时间。一次遍历，边走边记。

```js
function twoSumUnsorted(nums, target) {
  const index = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (index.has(need)) return [index.get(need), i];
    index.set(nums[i], i);
  }
  return [];
}
```

查找从 `O(n)` 变成平均 `O(1)`，多花 `O(n)` 空间。

### 前缀和

先算出从开头累加到每个位置的和，之后任意区间 `[i, j]` 的和就是 `prefix[j] - prefix[i - 1]`，查询变成 `O(1)`。

```js
function prefixSum(nums) {
  const prefix = [0];
  for (const n of nums) {
    prefix.push(prefix[prefix.length - 1] + n);
  }
  return prefix;
}

function rangeSum(prefix, i, j) {
  return prefix[j + 1] - prefix[i];
}
```

二维、差分数组是同一思路的扩展。频繁问区间和，先建前缀和。

### 怎么选

| 题面特征                     | 优先考虑 |
| ---------------------------- | -------- |
| 有序、找某个值或边界         | 二分查找 |
| 连续子数组 / 子串            | 滑动窗口 |
| 两头逼近、链表环、原地去重   | 双指针   |
| 所有方案、排列组合           | 回溯     |
| 最少步数、按层扩散           | BFS      |
| 走到底、连通、是否存在路径   | DFS      |
| 每步局部最优且能证明全局最优 | 贪心     |
| 最优值、方案数、子问题重叠   | 动态规划 |
| 快速查找、去重、计数         | 哈希     |
| 多次问区间和                 | 前缀和   |
