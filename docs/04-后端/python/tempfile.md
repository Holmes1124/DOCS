# tempfile

标准库，用来建临时文件和临时目录。名字里有随机串，用完删掉。别自己在 `/tmp` 里拼一个固定文件名。

下面按 Python 3.12 写。

## NamedTemporaryFile

有路径，`with` 结束就删。要把文件交给别的程序时用这个。

```python
import tempfile

with tempfile.NamedTemporaryFile(
    mode="w+", encoding="utf-8", suffix=".txt", prefix="note_"
) as f:
    f.write("你好")
    f.seek(0)
    print(f.read())   # 你好
    print(f.name)     # /var/.../T/note_xxxx.txt
```

离开 `with` 后，`f.name` 指向的文件已经没了。

默认 `mode="w+b"`，按字节读写。写文本改成 `"w+"`，加上 `encoding`。`w+` 写完指针在末尾，再读要 `seek(0)`。

`suffix`、`prefix` 只改文件名。`dir` 指定放在哪个目录，不传就用系统临时目录。

## 关闭后还要留着

`with` 里面文件还在，可以把 `f.name` 交给子进程。出去就删。

关闭之后还要用，传 `delete=False`，用完自己删：

```python
import os

with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", delete=False) as f:
    f.write("keep")
    path = f.name

os.remove(path)
```

`delete=True` 时，`delete_on_close` 决定哪一刻删：

- `True`（默认）：`close()` 时删。
- `False`：`with` 结束时删。没用 `with`，就等到对象被回收。

进程被 `SIGKILL` 杀掉时，POSIX 上这个文件不会自动删。

## TemporaryFile

没有可以再打开的路径。只在当前进程里读写时用它。

```python
with tempfile.TemporaryFile(mode="w+", encoding="utf-8") as f:
    f.write("abc")
    f.seek(0)
    print(f.read())   # abc
```

POSIX 上创建后马上从目录里摘掉，别的进程按名字找不到。关闭时空间才释放。`.name` 不是路径。

## TemporaryDirectory

一块临时目录，里面的文件一起删。

```python
import os

with tempfile.TemporaryDirectory(prefix="job_") as d:
    path = os.path.join(d, "a.txt")
    with open(path, "w", encoding="utf-8") as f:
        f.write("x")
    print(os.listdir(d))   # ['a.txt']
```

离开 `with` 后，目录和里面的内容都没了。`delete=False` 时不删。清理时出错，`ignore_cleanup_errors=True` 会把异常吞掉，目录可能留下。

## SpooledTemporaryFile

先写在内存里。超过 `max_size` 字节，或者别人要文件描述符时，再落到磁盘。

```python
with tempfile.SpooledTemporaryFile(max_size=10, mode="w+", encoding="utf-8") as f:
    f.write("12345")         # 还在内存，f.name 是 None
    f.write("67890EXTRA")    # 超过 10 字节，转到磁盘
    f.seek(0)
    print(f.read())
```

小内容不用碰磁盘。落到磁盘之后和 `TemporaryFile` 一样，没有可以交给外部程序的路径。`f.rollover()` 可以提前转。

## mkstemp 和 mkdtemp

只创建，不删除。返回之后自己关、自己删。

```python
fd, path = tempfile.mkstemp(suffix=".dat", prefix="raw_")
os.write(fd, b"hi")
os.close(fd)
os.remove(path)

d = tempfile.mkdtemp(prefix="rawdir_")
os.rmdir(d)
```

`mkstemp` 返回文件描述符和路径。描述符要 `os.close`，不关会泄漏。`text=True` 用文本模式打开，默认是二进制。目录里还有文件时，`os.rmdir` 会失败，用 `shutil.rmtree`。

## 临时目录在哪

```python
tempfile.gettempdir()      # 实际使用的目录
tempfile.gettempprefix()   # 默认前缀，"tmp"
```

查找顺序是环境变量 `TMPDIR`、`TEMP`、`TMP`，然后是系统默认。要改当前进程的存放位置，在第一次创建临时文件之前设 `tempfile.tempdir`。
