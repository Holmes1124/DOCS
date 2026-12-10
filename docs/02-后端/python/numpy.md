# NumPy

NumPy 的核心是 `ndarray`：同一类型、固定长度的多维数组。加减乘除和数学函数作用在每个元素上，循环在底层做完。

下面按 NumPy 2 写。随机数用 `np.random.default_rng()`。

```python
import numpy as np
```

## 创建

```python
a = np.array([1, 2, 3])
b = np.array([[1, 2, 3],
              [4, 5, 6]])
print(a.shape, a.ndim, a.size, a.dtype)   # (3,) 1 3 int64
print(b.shape, b.ndim)                     # (2, 3) 2
```

`shape` 是每一维的长度。一维写成 `(3,)`，二维才是 `(2, 3)`。`ndim` 是维数，`size` 是元素个数。64 位系统上，整数列表默认得到 `int64`；Windows 上常是 `int32`。

列表里混进小数，整份数组变成浮点。要指定类型就传 `dtype`：

```python
np.array([1, 2, 3], dtype=np.float64)
```

嵌套列表每一行要一样长。长度参差会报 `ValueError`。

按形状填：

```python
np.zeros((2, 3))            # 默认 float64
np.zeros((2, 3), dtype=int)
np.ones(3)
np.full((2, 3), 7)          # 跟随 7 的类型，得到整数数组
np.eye(3)                   # 3×3 单位阵，float64
np.arange(0, 10, 2)         # [0 2 4 6 8]，不含终点 10
np.linspace(0, 1, 5)        # [0.   0.25 0.5  0.75 1. ]，两端都在
```

`zeros`、`ones`、`eye` 不写 `dtype` 就是 `float64`。`arange` 的步长是整数时，结果是整数。`linspace` 始终是浮点。

## 类型

```python
x = np.array([1, 2, 3])
y = x.astype(np.float64)
z = np.array([1.9, -2.1]).astype(np.int64)   # [1 -2]
```

`astype` 返回新数组。浮点转整数是向 0 截断，小数部分直接丢掉。

## 索引

下标从 0 开始，切片含起点、不含终点。多个维度写在同一个方括号里，用逗号隔开。

```python
b = np.array([[1, 2, 3],
              [4, 5, 6]])
b[0, 1]        # 2
b[0]           # 第一行 [1 2 3]
b[:, 1]        # 第二列 [2 5]
b[0:2, 0:2]    # [[1 2] [4 5]]
b[:, ::-1]     # 每行左右翻转
```

用整数数组取下标，叫花式索引，可以重复：

```python
a = np.array([10, 20, 30, 40])
a[[0, 2, 2]]   # [10 30 30]
```

基本切片得到的是视图，改它会改原数组。花式索引得到的是副本。见后面「视图和副本」。

## 布尔索引

条件得到同样形状的布尔数组，用它取出为 `True` 的元素：

```python
a = np.array([1, -2, 3, -4])
a[a > 0]                 # [1 3]
np.where(a > 0, a, 0)    # [1 0 3 0]，不改 a
a[a < 0] = 0             # a 变成 [1 0 3 0]
```

多个条件用 `&`、`|`、`~`，每个条件加括号。比较的优先级低于这些符号，不加括号会报错。

```python
mask = (a > 0) & (a < 10)
```

`and`、`or` 判断的是整个对象的真值，不能用来逐个元素组合条件。

## 改形状

```python
b = np.arange(6)
b.reshape(2, 3)          # [[0 1 2] [3 4 5]]
b.reshape(2, -1)         # -1 表示这一维的长度自动算
b.reshape(2, 3).ravel()  # 拉回一维
b.reshape(2, 3).T        # 转置，shape 变成 (3, 2)
```

元素总数必须对得上，`reshape(2, 4)` 会报错。`ravel` 能共享内存时返回视图。`flatten` 每次都复制一份。

给一维数组补上长度为 1 的轴，才能和二维数组对齐：

```python
a = np.array([1, 2, 3])
a[:, None].shape    # (3, 1)，列向量
a[None, :].shape    # (1, 3)，行向量
a.reshape(-1, 1)    # 同样是 (3, 1)
```

`None` 就是 `np.newaxis`。`np.squeeze` 去掉长度为 1 的维。

## 运算和广播

同形状数组按位置运算。标量作用到每一个元素。

```python
a = np.array([1, 2, 3])
a + 10       # [11 12 13]
a * a        # [1 4 9]
a ** 2
np.sqrt(a)
np.exp(a)
```

`*` 按元素相乘。矩阵乘法用 `@`：

```python
x = np.array([[1, 2], [3, 4]])
y = np.array([[5, 6], [7, 8]])
x * y        # 对应位置相乘
x @ y        # 矩阵乘，等价于 np.matmul(x, y)
```

形状不同时，从最后一维往前对齐。某一维长度是 1，或者一边少了这一维，就扩成另一边的长度：

```python
m = np.array([[1, 2, 3],
              [4, 5, 6]])    # (2, 3)
v = np.array([10, 20, 30])  # (3,) 先看成 (1, 3)，再扩成 (2, 3)
m + v
# [[11 22 33]
#  [14 25 36]]

col = np.array([[1], [2]])  # (2, 1)
col + v                     # 加成 (2, 3)
```

对不齐就抛 `ValueError`。例如 `(2, 3)` 加 `(2,)`，最后一维 3 和 2 都不为 1，扩不了。

## 沿轴统计

`axis` 是被压掉的那一维。二维里 `axis=0` 向下，对每一列出结果；`axis=1` 向右，对每一行出结果。

```python
b = np.array([[1, 2, 3],
              [4, 5, 6]])
b.sum()              # 21
b.sum(axis=0)        # [5 7 9]
b.mean(axis=1)       # [2. 5.]
b.max(axis=0)        # [4 5 6]
b.argmax(axis=1)     # [2 2]，每行最大值的下标
```

`mean` 的结果是浮点。`argmin`、`argmax` 返回的是下标。

`keepdims=True` 留下被压掉的维，长度变成 1，结果还能广播回原数组：

```python
b - b.mean(axis=1, keepdims=True)   # 每一行减去自己的均值
```

空数组上 `sum` 得到 0。`min`、`max` 没有可返回的元素，会报错。

## 拼接

```python
a = np.array([[1, 2], [3, 4]])
b = np.array([[5, 6]])
np.concatenate([a, b], axis=0)   # 竖着接，得到 (3, 2)
np.vstack([a, b])                 # 同上
np.hstack([a, a])                 # 横着接，得到 (2, 4)
np.stack([a, a], axis=0).shape    # (2, 2, 2)
```

拼接的那一维可以不同，其余维的长度必须相同。`concatenate`、`vstack`、`hstack` 不增加维数。`stack` 新开一维，所以每个数组的 `shape` 要完全一样。

## 视图和副本

切片、多数 `reshape`、转置和原数组共享内存。改视图就是改原数组。

```python
a = np.array([1, 2, 3, 4])
v = a[1:3]
v[0] = 99
print(a)            # [1 99 3 4]

c = a[1:3].copy()
c[0] = 0            # a 不变
```

布尔索引和花式索引返回副本，改副本不影响原数组。不确定时调用 `.copy()`。

`np.array(已有数组)` 会复制。`np.asarray` 发现对方已经是 `ndarray` 就原样返回。

## 随机

`default_rng` 返回一个生成器。传入种子后，同一段代码每次得到同一串数。

```python
rng = np.random.default_rng(0)
rng.random((2, 3))                          # [0, 1) 上的均匀分布
rng.normal(0, 1, size=(2, 3))               # 均值 0，标准差 1
rng.integers(0, 10, size=5)                 # [0, 10) 的整数
rng.choice([10, 20, 30], size=2, replace=False)
rng.permutation(5)                          # 0..4 的一个排列
```

`integers` 的上界默认不包含在内。`replace=False` 表示不放回，`size` 不能超过候选项个数。

`np.random.rand`、`np.random.seed` 仍能用。新代码用生成器，各用各的种子，互不干扰。

## 线性代数

```python
a = np.array([[3., 1.],
              [1., 2.]])
np.linalg.det(a)                              # 5.0
np.linalg.inv(a)
np.linalg.norm(np.array([3., 4.]))            # 5.0
eigvals, eigvecs = np.linalg.eig(a)
x = np.linalg.solve(a, np.array([9., 8.]))    # 解 a @ x = [9, 8]，x 是 [2, 3]
```

`norm` 默认是所有元素平方和的平方根。矩阵接近奇异时，`inv` 和 `solve` 抛 `LinAlgError`。解方程组用 `solve`。

## 和 Python 列表互转

```python
a = np.array([[1, 2], [3, 4]])
a.tolist()            # [[1, 2], [3, 4]]，纯 list
list(a)               # [array([1, 2]), array([3, 4])]，只拆开第一维
np.asarray([1, 2, 3])
```

要把数组交给只接受 `list` 的接口，用 `tolist()`。

## 读写

```python
np.save("a.npy", a)
b = np.load("a.npy")

np.savetxt("a.csv", a, delimiter=",", fmt="%d")
c = np.loadtxt("a.csv", delimiter=",")   # 默认读成 float64
```

`.npy` 保留 `dtype` 和 `shape`，给 NumPy 自己用。`savetxt` 写成文本。`fmt` 不写时是科学计数法。

## 排序和去重

```python
a = np.array([3, 1, 2, 1])
np.sort(a)       # [1 1 2 3]，原数组不动
np.argsort(a)    # [1 3 2 0]，排好序后各元素在原数组里的下标
a.sort()         # 原地排序
np.unique(a)     # [1 2 3]，结果已排序
```

`np.sort` 返回新数组。数组自己的 `.sort()` 改原数组，返回 `None`。

## 容易踩的地方

整数数组做 `/` 得到浮点。整除用 `//`。

```python
np.array([1, 2, 3]) / 2     # [0.5 1.  1.5]
np.array([1, 2, 3]) // 2    # [0 1 1]
```

`+=` 这类原地运算写回原数组，结果类型必须放得进原来的 `dtype`。整数数组 `+= 0.5` 会报错。先 `astype(np.float64)`，或者写成 `a = a + 0.5`，后者得到一块新的浮点数组。

比较浮点用 `np.isclose`。整个数组用 `np.allclose`。

```python
np.isclose(0.1 + 0.2, 0.3)   # True
```

`nan` 和任何值比较都是 `False`，包括和另一个 `nan`。统计时用 `np.nansum`、`np.nanmean`，它们会跳过 `nan`。
